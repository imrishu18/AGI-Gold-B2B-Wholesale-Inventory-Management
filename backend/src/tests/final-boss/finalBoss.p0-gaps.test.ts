let mockOrderSequence = 0;
jest.mock("../../utils/orderId", () => ({
  generateOrderId: jest.fn(async () => `TEST_AUTO_FINAL_P0_ORDER_${Date.now()}_${++mockOrderSequence}`),
}));

import request from "supertest";

import { app } from "../../app";
import { BannerModel } from "../../models/Banner.model";
import { CartModel } from "../../models/Cart.model";
import { CategoryModel } from "../../models/Category.model";
import { CounterModel } from "../../models/Counter.model";
import { CustomerModel } from "../../models/Customer.model";
import { NotificationModel } from "../../models/Notification.model";
import { OrderModel } from "../../models/Order.model";
import { PasswordOTPModel } from "../../models/PasswordOTP.model";
import { ProductModel } from "../../models/Product.model";
import { RefreshTokenModel } from "../../models/RefreshToken.model";
import { SalespersonModel } from "../../models/Salesperson.model";
import { hashOtp } from "../../utils/hash";
import {
  bearer,
  createTestAdminAuth,
  createTestSalesperson,
  loginTestSalesperson,
  signupTestCustomer,
} from "../helpers/authHelper";
import { createCleanupRegistry, type TestCleanupRegistry } from "../helpers/cleanup";
import { testPrefix } from "../helpers/testData";

const tinyPng = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=",
  "base64",
);
const tinyPdf = Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n");

type Fixture = Awaited<ReturnType<typeof createFixture>>;

const expectNoForbiddenKeys = (body: unknown, allowTokenKeys = false): void => {
  const forbidden = allowTokenKeys
    ? ["password", "passwordHash", "tokenHash", "otp", "otpHash", "secret", "apiKey", "resetToken"]
    : ["password", "passwordHash", "token", "tokenHash", "refreshToken", "accessToken", "otp", "otpHash", "secret", "apiKey", "resetToken"];
  const visit = (value: unknown): void => {
    if (!value || typeof value !== "object") return;
    for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
      const lower = key.toLowerCase();
      for (const blocked of forbidden) {
        expect(lower).not.toBe(blocked.toLowerCase());
      }
      visit(nested);
    }
  };
  visit(body);
};

const createFixture = async (cleanup: TestCleanupRegistry, stock = 10) => {
  const marker = testPrefix();
  const adminAuth = await createTestAdminAuth(cleanup);
  const customer = await signupTestCustomer(cleanup);
  const other = await signupTestCustomer(cleanup);
  cleanup.trackRelated(CartModel, { userId: customer.customer._id }, customer.marker);
  cleanup.trackRelated(CartModel, { userId: other.customer._id }, other.marker);
  cleanup.trackRelated(OrderModel, { customerId: customer.customer._id, orderId: { $regex: "^TEST_AUTO_" } }, marker);
  cleanup.trackRelated(OrderModel, { customerId: other.customer._id, orderId: { $regex: "^TEST_AUTO_" } }, marker);
  cleanup.trackRelated(NotificationModel, { userId: customer.customer._id }, marker);
  cleanup.trackRelated(NotificationModel, { userId: other.customer._id }, marker);

  const category = await CategoryModel.create({ name: marker, image: { url: "mock", publicId: marker } });
  cleanup.track(CategoryModel, category.toObject(), marker);
  const product = await ProductModel.create({
    name: `${marker}_PRODUCT`,
    categoryId: category._id,
    images: [{ url: "mock", publicId: `${marker}_PRODUCT` }],
    quantity: stock,
    pricingMode: "direct",
    priceA: 10,
    priceB: 20,
    priceC: 30,
  });
  cleanup.track(ProductModel, product.toObject(), marker);

  return {
    marker,
    adminAuth,
    customer,
    other,
    category,
    product,
    customerAuth: bearer(customer.response.body.data.tokens.accessToken as string),
    otherAuth: bearer(other.response.body.data.tokens.accessToken as string),
  };
};

const createOrder = async (cleanup: TestCleanupRegistry, f: Fixture, suffix: string, quantity: number) => {
  const order = await OrderModel.create({
    orderId: `TEST_AUTO_${f.marker}_${suffix}`,
    customerId: f.customer.customer._id,
    customerName: f.customer.customer.name,
    customerPhone: f.customer.customer.phone,
    customerEmail: f.customer.customer.email,
    products: [{
      productId: f.product._id,
      productName: f.product.name,
      productImage: f.product.images[0],
      quantity,
      price: 10,
      subtotal: quantity * 10,
    }],
    totalQuantity: quantity,
    totalAmount: quantity * 10,
    placedBy: "customer",
  });
  cleanup.track(OrderModel, order.toObject(), f.marker);
  cleanup.trackRelated(NotificationModel, { orderId: order._id }, f.marker);
  return order;
};

describe("final boss P0 targeted gaps", () => {
  it("concurrent duplicate confirm reduces stock once", async () => {
    const cleanup = createCleanupRegistry();
    try {
      const f = await createFixture(cleanup, 5);
      const order = await createOrder(cleanup, f, "CONCURRENT_DUPLICATE", 3);

      const responses = await Promise.all([
        request(app).put(`/api/v1/orders/${order.orderId}/status`).set(f.adminAuth).send({ orderStatus: "confirmed" }),
        request(app).put(`/api/v1/orders/${order.orderId}/status`).set(f.adminAuth).send({ orderStatus: "confirmed" }),
      ]);

      expect(responses.map(response => response.status).sort()).toEqual([200, 409]);
      expect((await ProductModel.findById(f.product.id))?.quantity).toBe(2);
      const finalOrder = await OrderModel.findById(order.id).lean();
      expect(finalOrder).toMatchObject({ orderStatus: "confirmed", stockReduced: true });
      expect((await ProductModel.findById(f.product.id))!.quantity).toBeGreaterThanOrEqual(0);
      expect(await NotificationModel.countDocuments({ orderId: order._id, type: "order_status" })).toBe(1);
    } finally {
      await cleanup.cleanup();
    }
  }, 60000);

  it("competing low-stock orders allow only one confirmation", async () => {
    const cleanup = createCleanupRegistry();
    try {
      const f = await createFixture(cleanup, 5);
      const first = await createOrder(cleanup, f, "LOW_STOCK_A", 5);
      const second = await createOrder(cleanup, f, "LOW_STOCK_B", 5);

      const responses = await Promise.all([
        request(app).put(`/api/v1/orders/${first.orderId}/status`).set(f.adminAuth).send({ orderStatus: "confirmed" }),
        request(app).put(`/api/v1/orders/${second.orderId}/status`).set(f.adminAuth).send({ orderStatus: "confirmed" }),
      ]);

      expect(responses.map(response => response.status).sort()).toEqual([200, 409]);
      const product = await ProductModel.findById(f.product.id).lean();
      expect(product?.quantity).toBe(0);
      expect(product!.quantity).toBeGreaterThanOrEqual(0);
      const orders = await OrderModel.find({ _id: { $in: [first._id, second._id] } }).lean();
      expect(orders.filter(order => order.orderStatus === "confirmed")).toHaveLength(1);
      expect(orders.filter(order => order.orderStatus === "pending")).toHaveLength(1);
    } finally {
      await cleanup.cleanup();
    }
  }, 60000);

  it("blocked and pending salesperson shared-read matrix", async () => {
    const cleanup = createCleanupRegistry();
    try {
      const pending = await createTestSalesperson(cleanup, "active");
      const pendingLogin = await loginTestSalesperson(pending).expect(200);
      await SalespersonModel.findByIdAndUpdate(pending.salesperson.id, { status: "pending", isActive: true });

      const blocked = await createTestSalesperson(cleanup, "active");
      const blockedLogin = await loginTestSalesperson(blocked).expect(200);
      await SalespersonModel.findByIdAndUpdate(blocked.salesperson.id, { status: "blocked", isActive: false });

      const endpoints = [
        "/api/v1/banners",
        "/api/v1/categories",
        "/api/v1/products",
        "/api/v1/cart",
        "/api/v1/customers/search",
        "/api/v1/orders/my-orders",
      ];
      for (const token of [pendingLogin.body.data.tokens.accessToken, blockedLogin.body.data.tokens.accessToken] as string[]) {
        for (const endpoint of endpoints) {
          const response = await request(app).get(endpoint).set(bearer(token));
          expect(response.status).toBe(403);
          expectNoForbiddenKeys(response.body);
        }
      }
    } finally {
      await cleanup.cleanup();
    }
  }, 60000);

  it("standalone upload endpoints admin-only validation and orphan behavior", async () => {
    const cleanup = createCleanupRegistry();
    try {
      const f = await createFixture(cleanup, 5);
      const salesperson = await createTestSalesperson(cleanup, "active");
      const salespersonLogin = await loginTestSalesperson(salesperson).expect(200);
      const salespersonAuth = bearer(salespersonLogin.body.data.tokens.accessToken as string);
      const before = {
        banners: await BannerModel.countDocuments(),
        categories: await CategoryModel.countDocuments(),
        products: await ProductModel.countDocuments(),
        orders: await OrderModel.countDocuments(),
      };

      await request(app).post("/api/v1/uploads/single/banner")
        .attach("file", tinyPng, { filename: "banner.png", contentType: "image/png" }).expect(401);
      await request(app).post("/api/v1/uploads/single/banner").set(f.customerAuth)
        .attach("file", tinyPng, { filename: "banner.png", contentType: "image/png" }).expect(403);
      await request(app).post("/api/v1/uploads/single/banner").set(salespersonAuth)
        .attach("file", tinyPng, { filename: "banner.png", contentType: "image/png" }).expect(403);
      await request(app).post("/api/v1/uploads/single/not-a-target").set(f.adminAuth)
        .attach("file", tinyPng, { filename: "banner.png", contentType: "image/png" }).expect(400);
      await request(app).post("/api/v1/uploads/single/banner").set(f.adminAuth)
        .attach("file", Buffer.from("bad"), { filename: "bad.txt", contentType: "text/plain" }).expect(400);
      await request(app).post("/api/v1/uploads/single/banner").set(f.adminAuth)
        .attach("file", Buffer.alloc(2 * 1024 * 1024 + 1), { filename: "large.png", contentType: "image/png" }).expect(413);

      const single = await request(app).post("/api/v1/uploads/single/banner").set(f.adminAuth)
        .attach("file", tinyPng, { filename: "banner.png", contentType: "image/png" }).expect(201);
      expect(single.body.data.file).toEqual(expect.objectContaining({ publicId: expect.stringMatching(/^TEST_AUTO_mock_/) }));
      const multiple = await request(app).post("/api/v1/uploads/multiple/product").set(f.adminAuth)
        .attach("files", tinyPng, { filename: "product.png", contentType: "image/png" }).expect(201);
      expect(multiple.body.data.files).toHaveLength(1);
      expect(await BannerModel.countDocuments()).toBe(before.banners);
      expect(await CategoryModel.countDocuments()).toBe(before.categories);
      expect(await ProductModel.countDocuments()).toBe(before.products);
      expect(await OrderModel.countDocuments()).toBe(before.orders);
      expectNoForbiddenKeys(single.body);
      expectNoForbiddenKeys(multiple.body);
    } finally {
      await cleanup.cleanup();
    }
  }, 60000);

  it("repeated same payment update documents duplicate notification policy", async () => {
    const cleanup = createCleanupRegistry();
    try {
      const f = await createFixture(cleanup, 7);
      const order = await createOrder(cleanup, f, "PAYMENT_IDEMPOTENT", 2);

      await request(app).put(`/api/v1/orders/${order.orderId}/payment`).set(f.adminAuth)
        .send({ paymentStatus: "paid" }).expect(200);
      await request(app).put(`/api/v1/orders/${order.orderId}/payment`).set(f.adminAuth)
        .send({ paymentStatus: "paid" }).expect(200);

      const finalOrder = await OrderModel.findById(order.id).lean();
      expect(finalOrder).toMatchObject({ paymentStatus: "paid", orderStatus: "pending", totalQuantity: 2, totalAmount: 20, stockReduced: false });
      expect((await ProductModel.findById(f.product.id))?.quantity).toBe(7);
      expect(await NotificationModel.countDocuments({ orderId: order._id, type: "payment_status" })).toBe(1);
    } finally {
      await cleanup.cleanup();
    }
  }, 60000);

  it("critical response sensitive-field sweep", async () => {
    const cleanup = createCleanupRegistry();
    try {
      const f = await createFixture(cleanup, 8);
      const order = await createOrder(cleanup, f, "SENSITIVE_SWEEP", 2);
      await request(app).put(`/api/v1/orders/${order.orderId}/status`).set(f.adminAuth)
        .send({ orderStatus: "confirmed" }).expect(200);
      await request(app).put(`/api/v1/orders/${order.orderId}/payment`).set(f.adminAuth)
        .send({ paymentStatus: "paid" }).expect(200);
      await request(app).post(`/api/v1/orders/${order.orderId}/invoice`).set(f.adminAuth)
        .attach("file", tinyPdf, { filename: "invoice.pdf", contentType: "application/pdf" }).expect(200);

      const responses = [
        await request(app).get("/api/v1/auth/me").set(f.adminAuth).expect(200),
        await request(app).get("/api/v1/auth/me").set(f.customerAuth).expect(200),
        await request(app).get("/api/v1/products").set(f.customerAuth).expect(200),
        await request(app).get(`/api/v1/orders/${order.orderId}`).set(f.customerAuth).expect(200),
        await request(app).get(`/api/v1/orders/${order.orderId}`).set(f.adminAuth).expect(200),
        await request(app).get("/api/v1/notifications").set(f.customerAuth).expect(200),
        await request(app).get("/api/v1/customers/me").set(f.adminAuth).expect(403),
        await request(app).get(`/api/v1/orders/${order.orderId}`).set(f.otherAuth).expect(404),
      ];
      for (const response of responses) {
        expectNoForbiddenKeys(response.body);
      }
    } finally {
      await cleanup.cleanup();
    }
  }, 70000);

  it("cleanup residue leaves no owned TEST_AUTO records", async () => {
    const cleanup = createCleanupRegistry();
    const marker = testPrefix();
    const ids: Record<string, unknown> = {};
    const email = `${marker.toLowerCase()}_otp@example.test`;
    const customer = await signupTestCustomer(cleanup, { marker });
    const salesperson = await createTestSalesperson(cleanup, "active");
    const category = await CategoryModel.create({ name: `${marker}_CATEGORY`, image: { url: "mock", publicId: `${marker}_CATEGORY` } });
    cleanup.track(CategoryModel, category.toObject(), marker);
    const product = await ProductModel.create({
      name: `${marker}_PRODUCT`, categoryId: category._id, images: [{ url: "mock", publicId: `${marker}_PRODUCT` }],
      quantity: 3, pricingMode: "direct", priceA: 1, priceB: 2, priceC: 3,
    });
    cleanup.track(ProductModel, product.toObject(), marker);
    const cart = await CartModel.create({ userId: customer.customer._id, userType: "customer", items: [{ productId: product._id, quantity: 1 }] });
    cleanup.trackRelated(CartModel, { userId: customer.customer._id }, marker);
    const order = await OrderModel.create({
      orderId: `TEST_AUTO_${marker}_RESIDUE`, customerId: customer.customer._id, customerName: customer.customer.name,
      customerPhone: customer.customer.phone, customerEmail: customer.customer.email,
      products: [{ productId: product._id, productName: product.name, productImage: product.images[0], quantity: 1, price: 1, subtotal: 1 }],
      totalQuantity: 1, totalAmount: 1, placedBy: "customer",
    });
    cleanup.track(OrderModel, order.toObject(), marker);
    const notification = await NotificationModel.create({ userId: customer.customer._id, orderId: order._id, orderCode: order.orderId, title: marker, message: marker, type: "order_status" });
    cleanup.trackRelated(NotificationModel, { userId: customer.customer._id }, marker);
    const otp = await PasswordOTPModel.create({ email, role: "customer", otpHash: await hashOtp("123456"), expiresAt: new Date(Date.now() + 60_000) });
    cleanup.track(PasswordOTPModel, { ...otp.toObject(), marker }, marker);
    ids.customer = customer.customer._id;
    ids.salesperson = salesperson.salesperson._id;
    ids.category = category._id;
    ids.product = product._id;
    ids.cartUser = cart.userId;
    ids.order = order._id;
    ids.notification = notification._id;
    ids.otp = otp._id;

    await cleanup.cleanup();

    expect(await CustomerModel.countDocuments({ _id: ids.customer })).toBe(0);
    expect(await SalespersonModel.countDocuments({ _id: ids.salesperson })).toBe(0);
    expect(await CategoryModel.countDocuments({ _id: ids.category })).toBe(0);
    expect(await ProductModel.countDocuments({ _id: ids.product })).toBe(0);
    expect(await CartModel.countDocuments({ userId: ids.cartUser })).toBe(0);
    expect(await OrderModel.countDocuments({ _id: ids.order })).toBe(0);
    expect(await NotificationModel.countDocuments({ _id: ids.notification })).toBe(0);
    expect(await RefreshTokenModel.countDocuments({ userId: { $in: [ids.customer, ids.salesperson] } })).toBe(0);
    expect(await PasswordOTPModel.countDocuments({ _id: ids.otp })).toBe(0);
  }, 60000);

  it("Counter unchanged by final P0 suite setup and cleanup", async () => {
    const before = await CounterModel.find({}).sort({ name: 1 }).select("name sequence").lean();
    const cleanup = createCleanupRegistry();
    try {
      const f = await createFixture(cleanup, 4);
      await request(app).post("/api/v1/cart/items").set(f.customerAuth)
        .send({ productId: f.product.id, quantity: 1 }).expect(200);
      await request(app).post("/api/v1/orders").set(f.customerAuth).expect(201);
    } finally {
      await cleanup.cleanup();
    }
    const after = await CounterModel.find({}).sort({ name: 1 }).select("name sequence").lean();
    expect(after.map(item => ({ name: item.name, sequence: item.sequence })))
      .toEqual(before.map(item => ({ name: item.name, sequence: item.sequence })));
  }, 60000);
});