let mockOrderSequence = 0;
jest.mock("../../utils/orderId", () => ({
  generateOrderId: jest.fn(async () => `TEST_AUTO_ORDER_ND_${Date.now()}_${++mockOrderSequence}`),
}));

import request from "supertest";

import { app } from "../../app";
import { ORDER_STATUSES } from "../../constants/orderStatus";
import { PAYMENT_STATUSES } from "../../constants/paymentStatus";
import { CartModel } from "../../models/Cart.model";
import { CategoryModel } from "../../models/Category.model";
import { CustomerModel } from "../../models/Customer.model";
import { NotificationModel } from "../../models/Notification.model";
import { OrderModel } from "../../models/Order.model";
import { ProductModel } from "../../models/Product.model";
import {
  createTestAdminAuth,
  createTestSalesperson,
  loginTestSalesperson,
  signupTestCustomer,
} from "../helpers/authHelper";
import { createCleanupRegistry, type TestCleanupRegistry } from "../helpers/cleanup";
import { testPrefix } from "../helpers/testData";

const bearerFrom = (token: string) => ({ Authorization: `Bearer ${token}` });
const tinyPdf = Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n");

const expectEnvelope = (body: unknown, success: boolean): void => {
  expect(body).toEqual(expect.objectContaining({
    success,
    message: expect.any(String),
    ...(success ? { data: expect.any(Object) } : { errors: expect.any(Array) }),
  }));
  expect(JSON.stringify(body)).not.toMatch(/password|tokenHash|otpHash|refreshToken|resetToken|MONGO_URI|CLOUDINARY_API_SECRET|RESEND_API_KEY/i);
};

const createFixture = async (cleanup: TestCleanupRegistry) => {
  const marker = testPrefix();
  const customer = await signupTestCustomer(cleanup);
  const other = await signupTestCustomer(cleanup);
  const salesperson = await createTestSalesperson(cleanup, "active");
  const salespersonLogin = await loginTestSalesperson(salesperson).expect(200);
  const adminAuth = await createTestAdminAuth(cleanup);

  cleanup.trackRelated(NotificationModel, { userId: customer.customer._id }, marker);
  cleanup.trackRelated(NotificationModel, { userId: other.customer._id }, marker);
  cleanup.trackRelated(OrderModel, { customerId: customer.customer._id, orderId: { $regex: "^TEST_AUTO_ORDER_ND_" } }, marker);
  cleanup.trackRelated(CartModel, { userId: customer.customer._id }, customer.marker);

  const category = await CategoryModel.create({ name: marker, image: { url: "mock", publicId: marker } });
  cleanup.track(CategoryModel, category.toObject(), marker);
  const product = await ProductModel.create({
    name: `${marker}_PRODUCT`,
    categoryId: category._id,
    images: [{ url: "mock", publicId: `${marker}_PRODUCT` }],
    quantity: 30,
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
  const order = await OrderModel.findOne({ orderId: orderCode });
  if (!order) throw new Error("TEST_AUTO notification order was not created");

  return { marker, customer, other, salesperson, adminAuth, customerAuth, otherAuth, salespersonAuth, product, order, orderCode };
};

describe("notification deep flow", () => {
  it("enforces notification access, empty list, pagination, unread count and sensitive response safety", async () => {
    const cleanup = createCleanupRegistry();
    try {
      const f = await createFixture(cleanup);
      expectEnvelope((await request(app).get("/api/v1/notifications").expect(401)).body, false);
      expectEnvelope((await request(app).get("/api/v1/notifications")
        .set("Authorization", "Bearer TEST_AUTO_invalid_token").expect(401)).body, false);
      expectEnvelope((await request(app).get("/api/v1/notifications").set(f.adminAuth).expect(403)).body, false);
      expectEnvelope((await request(app).get("/api/v1/notifications").set(f.salespersonAuth).expect(403)).body, false);

      const empty = await request(app).get("/api/v1/notifications").set(f.customerAuth).expect(200);
      expectEnvelope(empty.body, true);
      expect(empty.body.data.notifications).toEqual([]);
      expect(empty.body.meta).toEqual(expect.objectContaining({ page: 1, limit: 20, total: 0 }));
      const emptyCount = await request(app).get("/api/v1/notifications/unread-count").set(f.customerAuth).expect(200);
      expect(emptyCount.body.data.unreadCount).toBe(0);

      await request(app).put(`/api/v1/orders/${f.orderCode}/status`).set(f.adminAuth)
        .send({ orderStatus: ORDER_STATUSES.CONFIRMED }).expect(200);
      await new Promise(resolve => setTimeout(resolve, 5));
      await request(app).put(`/api/v1/orders/${f.orderCode}/payment`).set(f.adminAuth)
        .send({ paymentStatus: PAYMENT_STATUSES.PAID }).expect(200);
      await new Promise(resolve => setTimeout(resolve, 5));
      await request(app).post(`/api/v1/orders/${f.orderCode}/invoice`).set(f.adminAuth)
        .attach("file", tinyPdf, { filename: "invoice.pdf", contentType: "application/pdf" }).expect(200);
      await new Promise(resolve => setTimeout(resolve, 5));
      await request(app).put(`/api/v1/orders/${f.orderCode}/quantity`).set(f.adminAuth)
        .send({ items: [{ productId: f.product.id, quantity: 3 }] }).expect(409);

      const list = await request(app).get("/api/v1/notifications?page=1&limit=2").set(f.customerAuth).expect(200);
      expectEnvelope(list.body, true);
      expect(list.body.data.notifications).toHaveLength(2);
      expect(list.body.meta).toEqual(expect.objectContaining({ page: 1, limit: 2, total: 3 }));
      for (const item of list.body.data.notifications as Array<Record<string, unknown>>) {
        expect(item).toEqual(expect.objectContaining({
          id: expect.any(String),
          title: expect.any(String),
          message: expect.any(String),
          type: expect.any(String),
          isRead: false,
          createdAt: expect.any(String),
          orderCode: f.orderCode,
        }));
      }
      const all = await request(app).get("/api/v1/notifications?limit=10").set(f.customerAuth).expect(200);
      const created = all.body.data.notifications as Array<{ type: string; createdAt: string; orderCode?: string }>;
      expect(created.map(item => item.type)).toEqual(expect.arrayContaining(["order_status", "payment_status", "invoice"]));
      expect(created.every(item => item.orderCode === f.orderCode)).toBe(true);
      expect(new Date(created[0].createdAt).getTime()).toBeGreaterThanOrEqual(new Date(created[created.length - 1].createdAt).getTime());
      const filtered = await request(app).get("/api/v1/notifications?type=payment_status&isRead=false").set(f.customerAuth).expect(200);
      expect(filtered.body.data.notifications).toHaveLength(1);
      expect(filtered.body.data.notifications[0].type).toBe("payment_status");
      const count = await request(app).get("/api/v1/notifications/unread-count").set(f.customerAuth).expect(200);
      expectEnvelope(count.body, true);
      expect(count.body.data.unreadCount).toBe(3);
      const otherList = await request(app).get("/api/v1/notifications?limit=10").set(f.otherAuth).expect(200);
      expect(otherList.body.data.notifications).toEqual([]);

      await CustomerModel.updateOne({ _id: f.customer.customer._id }, { $set: { isActive: false } });
      expectEnvelope((await request(app).get("/api/v1/notifications/unread-count").set(f.customerAuth).expect(403)).body, false);
    } finally {
      await cleanup.cleanup();
    }
  }, 70000);

  it("marks one and all notifications read while preserving customer isolation", async () => {
    const cleanup = createCleanupRegistry();
    try {
      const f = await createFixture(cleanup);
      await request(app).put(`/api/v1/orders/${f.orderCode}/status`).set(f.adminAuth)
        .send({ orderStatus: ORDER_STATUSES.CONFIRMED }).expect(200);
      await request(app).put(`/api/v1/orders/${f.orderCode}/payment`).set(f.adminAuth)
        .send({ paymentStatus: PAYMENT_STATUSES.PAID }).expect(200);
      const otherNotification = await NotificationModel.create({
        userId: f.other.customer._id,
        title: `${f.marker}_Other`,
        message: `${f.marker}_Other`,
        type: "order_status",
      });
      cleanup.track(NotificationModel, otherNotification.toObject(), f.marker);

      const before = await request(app).get("/api/v1/notifications?limit=10").set(f.customerAuth).expect(200);
      const firstId = before.body.data.notifications[0].id as string;
      expect(before.body.data.notifications).toHaveLength(2);
      expect((await request(app).get("/api/v1/notifications/unread-count").set(f.customerAuth).expect(200)).body.data.unreadCount).toBe(2);

      const readOne = await request(app).put(`/api/v1/notifications/${firstId}/read`).set(f.customerAuth).expect(200);
      expectEnvelope(readOne.body, true);
      expect(readOne.body.data.notification).toEqual(expect.objectContaining({ id: firstId, isRead: true }));
      const readAgain = await request(app).put(`/api/v1/notifications/${firstId}/read`).set(f.customerAuth).expect(200);
      expect(readAgain.body.data.notification.isRead).toBe(true);
      expect((await request(app).get("/api/v1/notifications/unread-count").set(f.customerAuth).expect(200)).body.data.unreadCount).toBe(1);

      expectEnvelope((await request(app).put(`/api/v1/notifications/${otherNotification.id}/read`).set(f.customerAuth).expect(404)).body, false);
      expectEnvelope((await request(app).put("/api/v1/notifications/not-an-id/read").set(f.customerAuth).expect(400)).body, false);
      expectEnvelope((await request(app).put("/api/v1/notifications/507f1f77bcf86cd799439011/read").set(f.customerAuth).expect(404)).body, false);
      expect((await NotificationModel.findById(otherNotification.id))?.isRead).toBe(false);

      const readAll = await request(app).put("/api/v1/notifications/read-all").set(f.customerAuth).expect(200);
      expectEnvelope(readAll.body, true);
      expect(readAll.body.data).toEqual(expect.objectContaining({ unreadCount: 0 }));
      expect((await request(app).get("/api/v1/notifications/unread-count").set(f.customerAuth).expect(200)).body.data.unreadCount).toBe(0);
      expect((await NotificationModel.findById(otherNotification.id))?.isRead).toBe(false);
      expect((await request(app).get("/api/v1/notifications/unread-count").set(f.otherAuth).expect(200)).body.data.unreadCount).toBe(1);
    } finally {
      await cleanup.cleanup();
    }
  }, 70000);

  it("creates correct notifications for status, cancellation, payment, invoice and quantity update events", async () => {
    const cleanup = createCleanupRegistry();
    try {
      const f = await createFixture(cleanup);
      await request(app).put(`/api/v1/orders/${f.orderCode}/quantity`).set(f.adminAuth)
        .send({ items: [{ productId: f.product.id, quantity: 3 }] }).expect(200);
      await request(app).put(`/api/v1/orders/${f.orderCode}/status`).set(f.adminAuth)
        .send({ orderStatus: ORDER_STATUSES.CONFIRMED }).expect(200);
      await request(app).put(`/api/v1/orders/${f.orderCode}/payment`).set(f.adminAuth)
        .send({ paymentStatus: PAYMENT_STATUSES.PARTIALLY_PAID }).expect(200);
      await request(app).post(`/api/v1/orders/${f.orderCode}/invoice`).set(f.adminAuth)
        .attach("file", tinyPdf, { filename: "invoice.pdf", contentType: "application/pdf" }).expect(200);
      await request(app).put(`/api/v1/orders/${f.orderCode}/status`).set(f.adminAuth)
        .send({ orderStatus: ORDER_STATUSES.CANCELLED }).expect(200);

      const notifications = await NotificationModel.find({ userId: f.customer.customer._id, orderCode: f.orderCode }).lean();
      expect(notifications.map(item => item.type)).toEqual(expect.arrayContaining([
        "order_update",
        "order_status",
        "payment_status",
        "invoice",
        "order_cancelled",
      ]));
      for (const notification of notifications) {
        expect(notification).toEqual(expect.objectContaining({
          userId: f.customer.customer._id,
          orderCode: f.orderCode,
          title: expect.any(String),
          message: expect.stringContaining(f.orderCode),
          isRead: false,
        }));
      }
      const own = await request(app).get("/api/v1/notifications?limit=20").set(f.customerAuth).expect(200);
      expect(own.body.data.notifications.filter((item: { orderCode?: string }) => item.orderCode === f.orderCode)).toHaveLength(5);
      const other = await request(app).get("/api/v1/notifications?limit=20").set(f.otherAuth).expect(200);
      expect(other.body.data.notifications.some((item: { orderCode?: string }) => item.orderCode === f.orderCode)).toBe(false);
    } finally {
      await cleanup.cleanup();
    }
  }, 70000);

  it("handles admin notifications list, unread-count, read, and read-all", async () => {
    const cleanup = createCleanupRegistry();
    try {
      const f = await createFixture(cleanup);
      await request(app).get("/api/v1/admin/notifications").set(f.customerAuth).expect(403);
      const res = await request(app).get("/api/v1/admin/notifications").set(f.adminAuth).expect(200);
      expectEnvelope(res.body, true);
      expect(Array.isArray(res.body.data.notifications)).toBe(true);
      const countRes = await request(app).get("/api/v1/admin/notifications/unread-count").set(f.adminAuth).expect(200);
      expectEnvelope(countRes.body, true);
      expect(typeof countRes.body.data.unreadCount).toBe("number");
      await request(app).put("/api/v1/admin/notifications/read-all").set(f.adminAuth).expect(200);
      const countAfter = await request(app).get("/api/v1/admin/notifications/unread-count").set(f.adminAuth).expect(200);
      expect(countAfter.body.data.unreadCount).toBe(0);
    } finally {
      await cleanup.cleanup();
    }
  }, 70000);
});
