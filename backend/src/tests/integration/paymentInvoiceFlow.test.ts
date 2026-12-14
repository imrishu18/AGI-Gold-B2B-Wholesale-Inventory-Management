let mockOrderSequence = 0;
jest.mock("../../utils/orderId", () => ({
  generateOrderId: jest.fn(async () => `TEST_AUTO_ORDER_PI_${Date.now()}_${++mockOrderSequence}`),
}));

import request from "supertest";

import { app } from "../../app";
import { ORDER_STATUSES } from "../../constants/orderStatus";
import { PAYMENT_STATUSES } from "../../constants/paymentStatus";
import { CartModel } from "../../models/Cart.model";
import { CategoryModel } from "../../models/Category.model";
import { NotificationModel } from "../../models/Notification.model";
import { OrderModel } from "../../models/Order.model";
import { ProductModel } from "../../models/Product.model";
import { deleteFile, uploadSingleFile } from "../../services/cloudinary.service";
import {
  createTestAdminAuth,
  createTestSalesperson,
  loginTestSalesperson,
  signupTestCustomer,
} from "../helpers/authHelper";
import { createCleanupRegistry, type TestCleanupRegistry } from "../helpers/cleanup";
import { testPrefix } from "../helpers/testData";

const bearerFrom = (token: string) => ({ Authorization: `Bearer ${token}` });

const expectEnvelope = (body: unknown, success: boolean): void => {
  expect(body).toEqual(expect.objectContaining({
    success,
    message: expect.any(String),
    ...(success ? { data: expect.any(Object) } : { errors: expect.any(Array) }),
  }));
  expect(JSON.stringify(body)).not.toMatch(/password|tokenHash|otpHash|refreshToken|resetToken|MONGO_URI|CLOUDINARY_API_SECRET|RESEND_API_KEY/i);
};

const oneByOnePng = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=",
  "base64",
);
const tinyPdf = Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n");

const createFixture = async (cleanup: TestCleanupRegistry) => {
  const marker = testPrefix();
  const customer = await signupTestCustomer(cleanup);
  customer.customer.category = "B";
  await customer.customer.save();
  const other = await signupTestCustomer(cleanup);
  const salesperson = await createTestSalesperson(cleanup, "active");
  const salespersonLogin = await loginTestSalesperson(salesperson).expect(200);
  const adminAuth = await createTestAdminAuth(cleanup);

  cleanup.trackRelated(NotificationModel, { userId: customer.customer._id }, marker);
  cleanup.trackRelated(NotificationModel, { userId: other.customer._id }, marker);
  cleanup.trackRelated(OrderModel, { customerId: customer.customer._id, orderId: { $regex: "^TEST_AUTO_ORDER_PI_" } }, marker);
  cleanup.trackRelated(OrderModel, { customerId: other.customer._id, orderId: { $regex: "^TEST_AUTO_ORDER_PI_" } }, marker);
  cleanup.trackRelated(CartModel, { userId: customer.customer._id }, customer.marker);
  cleanup.trackRelated(CartModel, { userId: other.customer._id }, other.marker);
  cleanup.trackRelated(CartModel, { userId: salesperson.salesperson._id }, salesperson.marker);

  const category = await CategoryModel.create({ name: marker, image: { url: "mock", publicId: marker } });
  cleanup.track(CategoryModel, category.toObject(), marker);
  const product = await ProductModel.create({
    name: `${marker}_PRODUCT`,
    categoryId: category._id,
    images: [{ url: "mock", publicId: `${marker}_PRODUCT` }],
    quantity: 20,
    pricingMode: "direct",
    priceA: 10,
    priceB: 20,
    priceC: 30,
  });
  cleanup.track(ProductModel, product.toObject(), marker);

  const customerAuth = bearerFrom(customer.response.body.data.tokens.accessToken as string);
  const otherAuth = bearerFrom(other.response.body.data.tokens.accessToken as string);
  const salespersonAuth = bearerFrom(salespersonLogin.body.data.tokens.accessToken as string);

  await request(app).post("/api/v1/cart/items").set(customerAuth)
    .send({ productId: product.id, quantity: 2 }).expect(200);
  const placed = await request(app).post("/api/v1/orders").set(customerAuth).expect(201);
  const orderCode = placed.body.data.order.orderId as string;

  return {
    marker,
    customer,
    other,
    salesperson,
    adminAuth,
    customerAuth,
    otherAuth,
    salespersonAuth,
    product,
    orderCode,
  };
};

describe("payment status and invoice upload flow", () => {
  beforeEach(() => {
    jest.mocked(uploadSingleFile).mockClear();
    jest.mocked(deleteFile).mockClear();
  });

  it("updates payment statuses with access control, notifications and no stock/order mutation", async () => {
    const cleanup = createCleanupRegistry();
    try {
      const f = await createFixture(cleanup);
      const initial = await OrderModel.findOne({ orderId: f.orderCode }).lean();
      expect(initial).toMatchObject({ paymentStatus: PAYMENT_STATUSES.PENDING, orderStatus: ORDER_STATUSES.PENDING, totalQuantity: 2, totalAmount: 40, stockReduced: false });
      expect((await ProductModel.findById(f.product.id))?.quantity).toBe(20);

      expectEnvelope((await request(app).put(`/api/v1/orders/${f.orderCode}/payment`).send({ paymentStatus: PAYMENT_STATUSES.PAID }).expect(401)).body, false);
      expectEnvelope((await request(app).put(`/api/v1/orders/${f.orderCode}/payment`)
        .set("Authorization", "Bearer TEST_AUTO_invalid_token").send({ paymentStatus: PAYMENT_STATUSES.PAID }).expect(401)).body, false);
      expectEnvelope((await request(app).put(`/api/v1/orders/${f.orderCode}/payment`).set(f.customerAuth)
        .send({ paymentStatus: PAYMENT_STATUSES.PAID }).expect(403)).body, false);
      expectEnvelope((await request(app).put(`/api/v1/orders/${f.orderCode}/payment`).set(f.salespersonAuth)
        .send({ paymentStatus: PAYMENT_STATUSES.PAID }).expect(403)).body, false);
      expectEnvelope((await request(app).put("/api/v1/orders/not-valid/payment").set(f.adminAuth)
        .send({ paymentStatus: PAYMENT_STATUSES.PAID }).expect(404)).body, false);
      expectEnvelope((await request(app).put("/api/v1/orders/TEST_AUTO_ORDER_PI_MISSING/payment").set(f.adminAuth)
        .send({ paymentStatus: PAYMENT_STATUSES.PAID }).expect(404)).body, false);
      expectEnvelope((await request(app).put(`/api/v1/orders/${f.orderCode}/payment`).set(f.adminAuth)
        .send({ paymentStatus: "overpaid" }).expect(400)).body, false);
      expectEnvelope((await request(app).put(`/api/v1/orders/${f.orderCode}/payment`).set(f.adminAuth)
        .send({}).expect(400)).body, false);

      const paid = await request(app).put(`/api/v1/orders/${f.orderCode}/payment`).set(f.adminAuth)
        .send({ paymentStatus: PAYMENT_STATUSES.PAID }).expect(200);
      expectEnvelope(paid.body, true);
      expect(paid.body.data.order).toMatchObject({ paymentStatus: PAYMENT_STATUSES.PAID, orderStatus: ORDER_STATUSES.PENDING, totalQuantity: 2, totalAmount: 40, stockReduced: false });
      expect(paid.body.data.order.products[0]).toMatchObject({ quantity: 2, subtotal: 40 });
      expect((await ProductModel.findById(f.product.id))?.quantity).toBe(20);

      const partial = await request(app).put(`/api/v1/orders/${f.orderCode}/payment`).set(f.adminAuth)
        .send({ paymentStatus: PAYMENT_STATUSES.PARTIALLY_PAID }).expect(200);
      expect(partial.body.data.order.paymentStatus).toBe(PAYMENT_STATUSES.PARTIALLY_PAID);
      const paidAgain = await request(app).put(`/api/v1/orders/${f.orderCode}/payment`).set(f.adminAuth)
        .send({ paymentStatus: PAYMENT_STATUSES.PAID }).expect(200);
      expect(paidAgain.body.data.order.paymentStatus).toBe(PAYMENT_STATUSES.PAID);
      const pendingAgain = await request(app).put(`/api/v1/orders/${f.orderCode}/payment`).set(f.adminAuth)
        .send({ paymentStatus: PAYMENT_STATUSES.PENDING }).expect(200);
      expect(pendingAgain.body.data.order.paymentStatus).toBe(PAYMENT_STATUSES.PENDING);

      const adminDetail = await request(app).get(`/api/v1/orders/${f.orderCode}`).set(f.adminAuth).expect(200);
      expect(adminDetail.body.data.order.paymentStatus).toBe(PAYMENT_STATUSES.PENDING);
      const customerDetail = await request(app).get(`/api/v1/orders/${f.orderCode}`).set(f.customerAuth).expect(200);
      expect(customerDetail.body.data.order.paymentStatus).toBe(PAYMENT_STATUSES.PENDING);
      await request(app).get(`/api/v1/orders/${f.orderCode}`).set(f.otherAuth).expect(404);

      const notification = await NotificationModel.findOne({ userId: f.customer.customer._id, orderCode: f.orderCode, type: "payment_status" }).lean();
      expect(notification).toEqual(expect.objectContaining({ orderCode: f.orderCode, title: expect.any(String), message: expect.stringContaining(f.orderCode), isRead: false }));
      const ownNotifications = await request(app).get("/api/v1/notifications?type=payment_status").set(f.customerAuth).expect(200);
      expectEnvelope(ownNotifications.body, true);
      expect(ownNotifications.body.data.notifications.some((item: { orderCode?: string }) => item.orderCode === f.orderCode)).toBe(true);
      const otherNotifications = await request(app).get("/api/v1/notifications?type=payment_status").set(f.otherAuth).expect(200);
      expect(otherNotifications.body.data.notifications.some((item: { orderCode?: string }) => item.orderCode === f.orderCode)).toBe(false);
    } finally {
      await cleanup.cleanup();
    }
  }, 60000);

  it("uploads and re-uploads invoice with mocked Cloudinary, access control, validation and stable order state", async () => {
    const cleanup = createCleanupRegistry();
    try {
      const f = await createFixture(cleanup);
      await request(app).put(`/api/v1/orders/${f.orderCode}/status`).set(f.adminAuth)
        .send({ orderStatus: ORDER_STATUSES.CONFIRMED }).expect(200);
      expect((await ProductModel.findById(f.product.id))?.quantity).toBe(18);

      expectEnvelope((await request(app).post(`/api/v1/orders/${f.orderCode}/invoice`).expect(401)).body, false);
      expectEnvelope((await request(app).post(`/api/v1/orders/${f.orderCode}/invoice`)
        .set("Authorization", "Bearer TEST_AUTO_invalid_token").attach("file", tinyPdf, { filename: "invoice.pdf", contentType: "application/pdf" }).expect(401)).body, false);
      expectEnvelope((await request(app).post(`/api/v1/orders/${f.orderCode}/invoice`).set(f.customerAuth)
        .attach("file", tinyPdf, { filename: "invoice.pdf", contentType: "application/pdf" }).expect(403)).body, false);
      expectEnvelope((await request(app).post(`/api/v1/orders/${f.orderCode}/invoice`).set(f.salespersonAuth)
        .attach("file", tinyPdf, { filename: "invoice.pdf", contentType: "application/pdf" }).expect(403)).body, false);
      expectEnvelope((await request(app).post("/api/v1/orders/TEST_AUTO_ORDER_PI_MISSING/invoice").set(f.adminAuth)
        .attach("file", tinyPdf, { filename: "invoice.pdf", contentType: "application/pdf" }).expect(404)).body, false);
      expectEnvelope((await request(app).post(`/api/v1/orders/${f.orderCode}/invoice`).set(f.adminAuth).expect(400)).body, false);
      expectEnvelope((await request(app).post(`/api/v1/orders/${f.orderCode}/invoice`).set(f.adminAuth)
        .attach("file", Buffer.from("bad"), { filename: "invoice.txt", contentType: "text/plain" }).expect(400)).body, false);
      expectEnvelope((await request(app).post(`/api/v1/orders/${f.orderCode}/invoice`).set(f.adminAuth)
        .attach("file", Buffer.alloc(5 * 1024 * 1024 + 1), { filename: "large.pdf", contentType: "application/pdf" }).expect(413)).body, false);

      const uploaded = await request(app).post(`/api/v1/orders/${f.orderCode}/invoice`).set(f.adminAuth)
        .attach("file", tinyPdf, { filename: "invoice.pdf", contentType: "application/pdf" }).expect(200);
      expectEnvelope(uploaded.body, true);
      expect(jest.mocked(uploadSingleFile)).toHaveBeenCalledTimes(1);
      expect(uploaded.body.data.order.invoice).toEqual(expect.objectContaining({
        url: "https://mock.cloudinary.test/file.jpg",
        publicId: expect.stringMatching(/^TEST_AUTO_mock_/),
        originalName: "invoice.pdf",
        fileType: "application/pdf",
        size: tinyPdf.length,
      }));
      expect(JSON.stringify(uploaded.body)).not.toMatch(/api_secret|CLOUDINARY_API_SECRET|RESEND_API_KEY|MONGO_URI/i);
      const firstPublicId = uploaded.body.data.order.invoice.publicId as string;
      expect(uploaded.body.data.order).toMatchObject({ paymentStatus: PAYMENT_STATUSES.PENDING, orderStatus: ORDER_STATUSES.CONFIRMED, totalQuantity: 2, totalAmount: 40 });
      expect((await ProductModel.findById(f.product.id))?.quantity).toBe(18);

      const adminDetail = await request(app).get(`/api/v1/orders/${f.orderCode}`).set(f.adminAuth).expect(200);
      expect(adminDetail.body.data.order.invoice.publicId).toBe(firstPublicId);
      const customerDetail = await request(app).get(`/api/v1/orders/${f.orderCode}`).set(f.customerAuth).expect(200);
      expect(customerDetail.body.data.order.invoice.publicId).toBe(firstPublicId);
      await request(app).get(`/api/v1/orders/${f.orderCode}`).set(f.otherAuth).expect(404);

      const reuploaded = await request(app).post(`/api/v1/orders/${f.orderCode}/invoice`).set(f.adminAuth)
        .attach("file", oneByOnePng, { filename: "invoice.png", contentType: "image/png" }).expect(200);
      expectEnvelope(reuploaded.body, true);
      expect(jest.mocked(uploadSingleFile)).toHaveBeenCalledTimes(2);
      expect(jest.mocked(deleteFile)).toHaveBeenCalledWith(firstPublicId);
      expect(reuploaded.body.data.order.invoice).toEqual(expect.objectContaining({
        url: "https://mock.cloudinary.test/file.jpg",
        publicId: expect.stringMatching(/^TEST_AUTO_mock_/),
        originalName: "invoice.png",
        fileType: "image/png",
        size: oneByOnePng.length,
      }));
      expect(reuploaded.body.data.order.invoice.publicId).not.toBe(firstPublicId);
      expect((await ProductModel.findById(f.product.id))?.quantity).toBe(18);

      const invoiceNotifications = await NotificationModel.find({ userId: f.customer.customer._id, orderCode: f.orderCode, type: "invoice" }).lean();
      expect(invoiceNotifications).toHaveLength(2);
      for (const notification of invoiceNotifications) {
        expect(notification).toEqual(expect.objectContaining({ title: expect.any(String), message: expect.stringContaining(f.orderCode), isRead: false }));
      }
    } finally {
      await cleanup.cleanup();
    }
  }, 70000);

  it("accepts jpg and jpeg invoice uploads with mocked Cloudinary only", async () => {
    const cleanup = createCleanupRegistry();
    try {
      const f = await createFixture(cleanup);

      const jpgUpload = await request(app).post(`/api/v1/orders/${f.orderCode}/invoice`).set(f.adminAuth)
        .attach("file", oneByOnePng, { filename: "invoice.jpg", contentType: "image/jpg" }).expect(200);
      expectEnvelope(jpgUpload.body, true);
      expect(jpgUpload.body.data.order.invoice).toEqual(expect.objectContaining({
        originalName: "invoice.jpg",
        fileType: "image/jpg",
        size: oneByOnePng.length,
      }));
      const jpgPublicId = jpgUpload.body.data.order.invoice.publicId as string;

      const jpegUpload = await request(app).post(`/api/v1/orders/${f.orderCode}/invoice`).set(f.adminAuth)
        .attach("file", oneByOnePng, { filename: "invoice.jpeg", contentType: "image/jpeg" }).expect(200);
      expectEnvelope(jpegUpload.body, true);
      expect(jest.mocked(uploadSingleFile)).toHaveBeenCalledTimes(2);
      expect(jest.mocked(deleteFile)).toHaveBeenCalledWith(jpgPublicId);
      expect(jpegUpload.body.data.order.invoice).toEqual(expect.objectContaining({
        originalName: "invoice.jpeg",
        fileType: "image/jpeg",
        size: oneByOnePng.length,
      }));
      expect((await ProductModel.findById(f.product.id))?.quantity).toBe(20);
    } finally {
      await cleanup.cleanup();
    }
  }, 60000);
  it("keeps payment and invoice behavior consistent after confirmation and cancellation", async () => {
    const cleanup = createCleanupRegistry();
    try {
      const f = await createFixture(cleanup);
      await request(app).put(`/api/v1/orders/${f.orderCode}/status`).set(f.adminAuth)
        .send({ orderStatus: ORDER_STATUSES.CONFIRMED }).expect(200);
      expect((await ProductModel.findById(f.product.id))?.quantity).toBe(18);
      await request(app).put(`/api/v1/orders/${f.orderCode}/payment`).set(f.adminAuth)
        .send({ paymentStatus: PAYMENT_STATUSES.PARTIALLY_PAID }).expect(200);
      await request(app).post(`/api/v1/orders/${f.orderCode}/invoice`).set(f.adminAuth)
        .attach("file", tinyPdf, { filename: "confirmed.pdf", contentType: "application/pdf" }).expect(200);
      expect((await ProductModel.findById(f.product.id))?.quantity).toBe(18);

      await request(app).put(`/api/v1/orders/${f.orderCode}/status`).set(f.adminAuth)
        .send({ orderStatus: ORDER_STATUSES.CANCELLED }).expect(200);
      expect((await ProductModel.findById(f.product.id))?.quantity).toBe(20);
      const paidAfterCancel = await request(app).put(`/api/v1/orders/${f.orderCode}/payment`).set(f.adminAuth)
        .send({ paymentStatus: PAYMENT_STATUSES.PAID }).expect(200);
      expect(paidAfterCancel.body.data.order).toMatchObject({ orderStatus: ORDER_STATUSES.CANCELLED, paymentStatus: PAYMENT_STATUSES.PAID, totalQuantity: 2, totalAmount: 40, stockReduced: false });
      const invoiceAfterCancel = await request(app).post(`/api/v1/orders/${f.orderCode}/invoice`).set(f.adminAuth)
        .attach("file", oneByOnePng, { filename: "cancelled.png", contentType: "image/png" }).expect(200);
      expect(invoiceAfterCancel.body.data.order).toMatchObject({ orderStatus: ORDER_STATUSES.CANCELLED, paymentStatus: PAYMENT_STATUSES.PAID, totalQuantity: 2, totalAmount: 40, stockReduced: false });
      expect((await ProductModel.findById(f.product.id))?.quantity).toBe(20);

      const notifications = await request(app).get("/api/v1/notifications?limit=20").set(f.customerAuth).expect(200);
      const orderNotifications = notifications.body.data.notifications.filter((item: { orderCode?: string }) => item.orderCode === f.orderCode);
      expect(orderNotifications.map((item: { type: string }) => item.type)).toEqual(expect.arrayContaining(["order_status", "order_cancelled", "payment_status", "invoice"]));
      await request(app).get(`/api/v1/orders/${f.orderCode}`).set(f.otherAuth).expect(404);
    } finally {
      await cleanup.cleanup();
    }
  }, 70000);
});
