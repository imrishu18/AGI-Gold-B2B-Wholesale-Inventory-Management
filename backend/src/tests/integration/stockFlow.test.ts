import request from "supertest";

import { app } from "../../app";
import { CartModel } from "../../models/Cart.model";
import { CategoryModel } from "../../models/Category.model";
import { NotificationModel } from "../../models/Notification.model";
import { OrderModel } from "../../models/Order.model";
import { ProductModel } from "../../models/Product.model";
import { createTestAdminAuth, signupTestCustomer } from "../helpers/authHelper";
import { createCleanupRegistry, type TestCleanupRegistry } from "../helpers/cleanup";
import { testPrefix } from "../helpers/testData";
import { availableQuantityFor, ensureExpiredReservationsCurrent, expireDueReservations, reservationWindow, resetReservationExpiryCatchUpForTests } from "../../services/stockReservation.service";

const createStockFixture = async (cleanup: TestCleanupRegistry) => {
  const marker = testPrefix();
  const customer = await signupTestCustomer(cleanup);
  const other = await signupTestCustomer(cleanup);
  const adminAuth = await createTestAdminAuth(cleanup);
  cleanup.trackRelated(NotificationModel, { userId: customer.customer._id }, marker);
  cleanup.trackRelated(OrderModel, { customerId: customer.customer._id, orderId: { $regex: "^TEST_AUTO_" } }, marker);
  const category = await CategoryModel.create({ name: marker, image: { url: "mock", publicId: marker } });
  cleanup.track(CategoryModel, category.toObject(), marker);
  const product1 = await ProductModel.create({
    name: `${marker}_P1`, categoryId: category._id, images: [{ url: "mock", publicId: `${marker}_P1` }],
    quantity: 10, reservedQuantity: 0, pricingMode: "direct", priceA: 10, priceB: 20, priceC: 30,
  });
  cleanup.track(ProductModel, product1.toObject(), marker);
  const product2 = await ProductModel.create({
    name: `${marker}_P2`, categoryId: category._id, images: [{ url: "mock", publicId: `${marker}_P2` }],
    quantity: 8, reservedQuantity: 0, pricingMode: "direct", priceA: 5, priceB: 15, priceC: 25,
  });
  cleanup.track(ProductModel, product2.toObject(), marker);
  return {
    marker, customer, other, adminAuth, product1, product2,
    customerAuth: { Authorization: `Bearer ${customer.response.body.data.tokens.accessToken as string}` },
    otherAuth: { Authorization: `Bearer ${other.response.body.data.tokens.accessToken as string}` },
  };
};

const createOrder = async (
  cleanup: TestCleanupRegistry,
  f: Awaited<ReturnType<typeof createStockFixture>>,
  suffix: string,
  quantities: [number, number],
) => {
  const code = `TEST_AUTO_${f.marker}_${suffix}`;
  await ProductModel.updateOne({ _id: f.product1._id }, { $inc: { reservedQuantity: quantities[0] } });
  await ProductModel.updateOne({ _id: f.product2._id }, { $inc: { reservedQuantity: quantities[1] } });
  const window = reservationWindow();
  const order = await OrderModel.create({
    orderId: code,
    customerId: f.customer.customer._id,
    customerName: f.customer.customer.name,
    customerPhone: f.customer.customer.phone,
    customerEmail: f.customer.customer.email,
    products: [
      { productId: f.product1._id, productName: f.product1.name, productImage: f.product1.images[0], quantity: quantities[0], price: 10, subtotal: quantities[0] * 10 },
      { productId: f.product2._id, productName: f.product2.name, productImage: f.product2.images[0], quantity: quantities[1], price: 5, subtotal: quantities[1] * 5 },
    ],
    totalQuantity: quantities[0] + quantities[1],
    totalAmount: quantities[0] * 10 + quantities[1] * 5,
    placedBy: "customer",
    reservation: { status: "active", reservedAt: window.reservedAt, expiresAt: window.expiresAt, completedAt: null, reason: "order_placed" },
  });
  cleanup.track(OrderModel, order.toObject(), f.marker);
  cleanup.trackRelated(NotificationModel, { orderId: order._id }, f.marker);
  return order;
};

const createSingleProductOrder = async (
  cleanup: TestCleanupRegistry,
  f: Awaited<ReturnType<typeof createStockFixture>>,
  suffix: string,
  quantity: number,
  expiresAt = new Date(Date.now() + 60 * 60 * 1000),
) => {
  const code = `TEST_AUTO_${f.marker}_${suffix}`;
  await ProductModel.updateOne({ _id: f.product1._id }, { $inc: { reservedQuantity: quantity } });
  const window = reservationWindow();
  const order = await OrderModel.create({
    orderId: code,
    customerId: f.customer.customer._id,
    customerName: f.customer.customer.name,
    customerPhone: f.customer.customer.phone,
    customerEmail: f.customer.customer.email,
    products: [
      { productId: f.product1._id, productName: f.product1.name, productImage: f.product1.images[0], quantity, price: 10, subtotal: quantity * 10 },
    ],
    totalQuantity: quantity,
    totalAmount: quantity * 10,
    placedBy: "customer",
    reservation: { status: "active", reservedAt: window.reservedAt, expiresAt, completedAt: null, reason: "order_placed" },
  });
  cleanup.track(OrderModel, order.toObject(), f.marker);
  cleanup.trackRelated(NotificationModel, { orderId: order._id }, f.marker);
  return order;
};

describe("stock confirmation, cancellation and notification core flow", () => {
  it("confirms a multi-product order atomically, reduces stock once and creates an owned notification", async () => {
    const cleanup = createCleanupRegistry();
    try {
      const f = await createStockFixture(cleanup);
      const order = await createOrder(cleanup, f, "CONFIRM", [3, 2]);
      expect(order.stockReduced).toBe(false);
      await request(app).put(`/api/v1/orders/${order.orderId}/status`).set(f.customerAuth)
        .send({ orderStatus: "confirmed" }).expect(403);
      const confirmed = await request(app).put(`/api/v1/orders/${order.orderId}/status`).set(f.adminAuth)
        .send({ orderStatus: "confirmed" }).expect(200);
      expect(confirmed.body).toEqual(expect.objectContaining({ success: true, message: expect.any(String), data: expect.any(Object) }));
      expect(confirmed.body.data.order).toMatchObject({ orderStatus: "confirmed", stockReduced: true });
      expect((await ProductModel.findById(f.product1.id))?.quantity).toBe(7);
      expect((await ProductModel.findById(f.product2.id))?.quantity).toBe(6);
      await request(app).put(`/api/v1/orders/${order.orderId}/status`).set(f.adminAuth)
        .send({ orderStatus: "confirmed" }).expect(409);
      expect((await ProductModel.findById(f.product1.id))?.quantity).toBe(7);
      expect((await ProductModel.findById(f.product2.id))?.quantity).toBe(6);

      const notification = await NotificationModel.findOne({ orderId: order._id, userId: f.customer.customer._id, type: "order_status" });
      expect(notification?.orderCode).toBe(order.orderId);
      const own = await request(app).get("/api/v1/notifications").set(f.customerAuth).expect(200);
      expect(own.body.data.notifications.some((item: { orderCode?: string }) => item.orderCode === order.orderId)).toBe(true);
      const other = await request(app).get("/api/v1/notifications").set(f.otherAuth).expect(200);
      expect(other.body.data.notifications.some((item: { orderCode?: string }) => item.orderCode === order.orderId)).toBe(false);
    } finally {
      await cleanup.cleanup();
    }
  }, 40000);

  it("rejects insufficient stock for one item without partially reducing any product", async () => {
    const cleanup = createCleanupRegistry();
    try {
      const f = await createStockFixture(cleanup);
      f.product2.quantity = 1;
      await f.product2.save();
      const order = await createOrder(cleanup, f, "INSUFFICIENT", [2, 2]);
      const response = await request(app).put(`/api/v1/orders/${order.orderId}/status`).set(f.adminAuth)
        .send({ orderStatus: "confirmed" }).expect(409);
      expect(response.body).toEqual(expect.objectContaining({ success: false, message: expect.any(String), errors: expect.any(Array) }));
      expect((await ProductModel.findById(f.product1.id))?.quantity).toBe(10);
      expect((await ProductModel.findById(f.product2.id))?.quantity).toBe(1);
      expect((await OrderModel.findById(order.id))?.stockReduced).toBe(false);
      expect((await OrderModel.findById(order.id))?.orderStatus).toBe("pending");
    } finally {
      await cleanup.cleanup();
    }
  }, 40000);

  it("cancels pending orders without stock changes and prevents terminal transitions", async () => {
    const cleanup = createCleanupRegistry();
    try {
      const f = await createStockFixture(cleanup);
      const order = await createOrder(cleanup, f, "PENDING_CANCEL", [2, 1]);
      const cancelled = await request(app).put(`/api/v1/orders/${order.orderId}/status`).set(f.adminAuth)
        .send({ orderStatus: "cancelled" }).expect(200);
      expect(cancelled.body).toEqual(expect.objectContaining({ success: true, message: expect.any(String), data: expect.any(Object) }));
      expect(cancelled.body.data.order).toMatchObject({ orderStatus: "cancelled", stockReduced: false });
      expect((await ProductModel.findById(f.product1.id))?.quantity).toBe(10);
      expect((await ProductModel.findById(f.product2.id))?.quantity).toBe(8);
      for (const next of ["confirmed", "shipped", "delivered", "cancelled"]) {
        await request(app).put(`/api/v1/orders/${order.orderId}/status`).set(f.adminAuth)
          .send({ orderStatus: next }).expect(409);
      }
      await request(app).put(`/api/v1/orders/${order.orderId}/quantity`).set(f.adminAuth)
        .send({ items: [{ productId: f.product1.id, quantity: 1 }, { productId: f.product2.id, quantity: 1 }] }).expect(409);
      expect(await NotificationModel.exists({ orderId: order._id, type: "order_cancelled" })).toBeTruthy();
    } finally {
      await cleanup.cleanup();
    }
  }, 40000);

  it("restores confirmed stock exactly once and rejects cancellation after shipped or delivered", async () => {
    const cleanup = createCleanupRegistry();
    try {
      const f = await createStockFixture(cleanup);
      const cancellable = await createOrder(cleanup, f, "RESTORE", [2, 1]);
      await request(app).put(`/api/v1/orders/${cancellable.orderId}/status`).set(f.adminAuth)
        .send({ orderStatus: "confirmed" }).expect(200);
      expect((await ProductModel.findById(f.product1.id))?.quantity).toBe(8);
      await request(app).put(`/api/v1/orders/${cancellable.orderId}/status`).set(f.adminAuth)
        .send({ orderStatus: "cancelled" }).expect(200);
      expect((await ProductModel.findById(f.product1.id))?.quantity).toBe(10);
      expect((await ProductModel.findById(f.product2.id))?.quantity).toBe(8);
      expect((await OrderModel.findById(cancellable.id))?.stockReduced).toBe(false);
      await request(app).put(`/api/v1/orders/${cancellable.orderId}/status`).set(f.adminAuth)
        .send({ orderStatus: "cancelled" }).expect(409);
      expect((await ProductModel.findById(f.product1.id))?.quantity).toBe(10);

      const shipped = await createOrder(cleanup, f, "SHIPPED", [1, 1]);
      await request(app).put(`/api/v1/orders/${shipped.orderId}/status`).set(f.adminAuth).send({ orderStatus: "confirmed" }).expect(200);
      await request(app).put(`/api/v1/orders/${shipped.orderId}/status`).set(f.adminAuth).send({ orderStatus: "shipped" }).expect(200);
      await request(app).put(`/api/v1/orders/${shipped.orderId}/status`).set(f.adminAuth).send({ orderStatus: "cancelled" }).expect(409);
      await request(app).put(`/api/v1/orders/${shipped.orderId}/quantity`).set(f.adminAuth)
        .send({ items: [{ productId: f.product1.id, quantity: 1 }, { productId: f.product2.id, quantity: 1 }] }).expect(409);
      await request(app).put(`/api/v1/orders/${shipped.orderId}/status`).set(f.adminAuth).send({ orderStatus: "delivered" }).expect(200);
      await request(app).put(`/api/v1/orders/${shipped.orderId}/status`).set(f.adminAuth).send({ orderStatus: "cancelled" }).expect(409);
      await request(app).put(`/api/v1/orders/${shipped.orderId}/quantity`).set(f.adminAuth)
        .send({ items: [{ productId: f.product1.id, quantity: 1 }, { productId: f.product2.id, quantity: 1 }] }).expect(409);
    } finally {
      await cleanup.cleanup();
    }
  }, 50000);

  it("allows only one simultaneous confirmation of the same order", async () => {
    const cleanup = createCleanupRegistry();
    try {
      const f = await createStockFixture(cleanup);
      const order = await createOrder(cleanup, f, "CONCURRENT_SAME", [2, 1]);
      const results = await Promise.all([
        request(app).put(`/api/v1/orders/${order.orderId}/status`).set(f.adminAuth).send({ orderStatus: "confirmed" }),
        request(app).put(`/api/v1/orders/${order.orderId}/status`).set(f.adminAuth).send({ orderStatus: "confirmed" }),
      ]);
      expect(results.map((result) => result.status).sort()).toEqual([200, 409]);
      expect((await ProductModel.findById(f.product1.id))?.quantity).toBe(8);
      expect((await ProductModel.findById(f.product2.id))?.quantity).toBe(7);
      expect((await OrderModel.findById(order.id))?.stockReduced).toBe(true);
    } finally {
      await cleanup.cleanup();
    }
  }, 40000);

  it("allows only one competing order when shared stock is insufficient", async () => {
    const cleanup = createCleanupRegistry();
    try {
      const f = await createStockFixture(cleanup);
      f.product1.quantity = 3;
      await f.product1.save();
      const first = await createOrder(cleanup, f, "COMPETE_A", [2, 1]);
      const second = await createOrder(cleanup, f, "COMPETE_B", [2, 1]);
      const results = await Promise.all([
        request(app).put(`/api/v1/orders/${first.orderId}/status`).set(f.adminAuth).send({ orderStatus: "confirmed" }),
        request(app).put(`/api/v1/orders/${second.orderId}/status`).set(f.adminAuth).send({ orderStatus: "confirmed" }),
      ]);
      expect(results.map((result) => result.status).sort()).toEqual([200, 409]);
      expect((await ProductModel.findById(f.product1.id))?.quantity).toBe(1);
      expect((await ProductModel.findById(f.product2.id))?.quantity).toBe(7);
      const orders = await OrderModel.find({ _id: { $in: [first._id, second._id] } }).lean();
      expect(orders.filter((order) => order.orderStatus === "confirmed")).toHaveLength(1);
      expect(orders.filter((order) => order.orderStatus === "pending")).toHaveLength(1);
    } finally {
      await cleanup.cleanup();
    }
  }, 40000);

  it("rejects stock changes after cart load before placement", async () => {
    const cleanup = createCleanupRegistry();
    try {
      const f = await createStockFixture(cleanup);
      await request(app).post("/api/v1/cart/items").set(f.customerAuth).send({ productId: f.product1.id, quantity: 5 }).expect(200);
      await ProductModel.updateOne({ _id: f.product1._id }, { $set: { quantity: 3 } });
      await request(app).post("/api/v1/orders").set(f.customerAuth).send({}).expect(409);
      expect(await OrderModel.exists({ customerId: f.customer.customer._id, orderId: { $regex: "^TEST_AUTO_" } })).toBeNull();
      const cart = await request(app).get("/api/v1/cart").set(f.customerAuth).expect(200);
      expect(cart.body.data.cart.items[0]).toMatchObject({ productId: f.product1.id, quantity: 5, availableQuantity: 3 });
    } finally {
      await cleanup.cleanup();
    }
  }, 40000);

  it("rejects over-stock cart mutations and pending admin quantity edits", async () => {
    const cleanup = createCleanupRegistry();
    try {
      const f = await createStockFixture(cleanup);
      await request(app).post("/api/v1/cart/items").set(f.customerAuth).send({ productId: f.product1.id, quantity: 11 }).expect(409);
      const order = await createOrder(cleanup, f, "EDIT_OVERSTOCK", [2, 1]);
      await request(app).put(`/api/v1/orders/${order.orderId}/quantity`).set(f.adminAuth)
        .send({ items: [{ productId: f.product1.id, quantity: 11 }, { productId: f.product2.id, quantity: 1 }] }).expect(409);
      expect((await OrderModel.findById(order.id))?.totalQuantity).toBe(3);
      expect((await ProductModel.findById(f.product1.id))?.quantity).toBe(10);
    } finally {
      await cleanup.cleanup();
    }
  }, 40000);
});


describe("focused stock reservation race verification", () => {
  it("commits expired confirmation rollback work before returning RESERVATION_EXPIRED and is idempotent", async () => {
    const cleanup = createCleanupRegistry();
    try {
      const f = await createStockFixture(cleanup);
      const order = await createOrder(cleanup, f, "EXPIRED_CONFIRM", [3, 1]);
      await OrderModel.updateOne({ _id: order._id }, { $set: { "reservation.expiresAt": new Date(Date.now() - 1000) } });

      const response = await request(app).put(`/api/v1/orders/${order.orderId}/status`).set(f.adminAuth)
        .send({ orderStatus: "confirmed" }).expect(409);
      expect(response.body).toMatchObject({ success: false, code: "RESERVATION_EXPIRED" });

      const cancelled = await OrderModel.findById(order._id).lean();
      const product1 = await ProductModel.findById(f.product1._id).lean();
      const product2 = await ProductModel.findById(f.product2._id).lean();
      expect(cancelled?.orderStatus).toBe("cancelled");
      expect(cancelled?.reservation?.status).toBe("expired");
      expect(product1?.quantity).toBe(10);
      expect(product1?.reservedQuantity).toBe(0);
      expect(availableQuantityFor(product1 as { quantity: number; reservedQuantity?: number })).toBe(10);
      expect(product2?.quantity).toBe(8);
      expect(product2?.reservedQuantity).toBe(0);
      expect(availableQuantityFor(product2 as { quantity: number; reservedQuantity?: number })).toBe(8);
      expect(await NotificationModel.countDocuments({ orderId: order._id, type: "order_cancelled" })).toBe(1);

      await request(app).put(`/api/v1/orders/${order.orderId}/status`).set(f.adminAuth)
        .send({ orderStatus: "confirmed" }).expect(409);
      expect((await ProductModel.findById(f.product1._id).lean())?.reservedQuantity).toBe(0);
      expect((await ProductModel.findById(f.product2._id).lean())?.reservedQuantity).toBe(0);
      expect(await NotificationModel.countDocuments({ orderId: order._id, type: "order_cancelled" })).toBe(1);
    } finally {
      await cleanup.cleanup();
    }
  }, 40000);

  it("handles confirm versus expiry with one release and one notification", async () => {
    const cleanup = createCleanupRegistry();
    try {
      const f = await createStockFixture(cleanup);
      const order = await createOrder(cleanup, f, "CONFIRM_VS_EXPIRY", [2, 1]);
      const now = new Date();
      await OrderModel.updateOne({ _id: order._id }, { $set: { "reservation.expiresAt": new Date(now.getTime() - 1000) } });

      const [confirm, expired] = await Promise.all([
        request(app).put(`/api/v1/orders/${order.orderId}/status`).set(f.adminAuth).send({ orderStatus: "confirmed" }),
        expireDueReservations(now),
      ]);

      expect(confirm.status).toBe(409);
      expect(expired).toBeGreaterThanOrEqual(0);
      expect(expired).toBeLessThanOrEqual(1);
      const finalOrder = await OrderModel.findById(order._id).lean();
      expect(finalOrder?.orderStatus).toBe("cancelled");
      expect(finalOrder?.reservation?.status).toBe("expired");
      expect((await ProductModel.findById(f.product1._id).lean())?.reservedQuantity).toBe(0);
      expect((await ProductModel.findById(f.product2._id).lean())?.reservedQuantity).toBe(0);
      expect(await NotificationModel.countDocuments({ orderId: order._id, type: "order_cancelled" })).toBe(1);
    } finally {
      await cleanup.cleanup();
    }
  }, 40000);

  it("handles cancel versus expiry with one release and one terminal notification", async () => {
    const cleanup = createCleanupRegistry();
    try {
      const f = await createStockFixture(cleanup);
      const order = await createOrder(cleanup, f, "CANCEL_VS_EXPIRY", [2, 1]);
      const now = new Date();
      await OrderModel.updateOne({ _id: order._id }, { $set: { "reservation.expiresAt": new Date(now.getTime() - 1000) } });

      const [cancel, expired] = await Promise.all([
        request(app).put(`/api/v1/orders/${order.orderId}/status`).set(f.adminAuth).send({ orderStatus: "cancelled" }),
        expireDueReservations(now),
      ]);

      expect([200, 409]).toContain(cancel.status);
      expect(expired).toBeGreaterThanOrEqual(0);
      expect(expired).toBeLessThanOrEqual(1);
      expect((await OrderModel.findById(order._id).lean())?.orderStatus).toBe("cancelled");
      expect((await ProductModel.findById(f.product1._id).lean())?.reservedQuantity).toBe(0);
      expect((await ProductModel.findById(f.product2._id).lean())?.reservedQuantity).toBe(0);
      expect(await NotificationModel.countDocuments({ orderId: order._id, type: "order_cancelled" })).toBe(1);
    } finally {
      await cleanup.cleanup();
    }
  }, 40000);

  it("allows exactly one of two simultaneous confirmations", async () => {
    const cleanup = createCleanupRegistry();
    try {
      const f = await createStockFixture(cleanup);
      const order = await createOrder(cleanup, f, "FOCUSED_TWO_CONFIRM", [2, 1]);
      const results = await Promise.all([
        request(app).put(`/api/v1/orders/${order.orderId}/status`).set(f.adminAuth).send({ orderStatus: "confirmed" }),
        request(app).put(`/api/v1/orders/${order.orderId}/status`).set(f.adminAuth).send({ orderStatus: "confirmed" }),
      ]);
      expect(results.map((result) => result.status).sort()).toEqual([200, 409]);
      expect((await ProductModel.findById(f.product1._id).lean())?.quantity).toBe(8);
      expect((await ProductModel.findById(f.product1._id).lean())?.reservedQuantity).toBe(0);
      expect((await ProductModel.findById(f.product2._id).lean())?.quantity).toBe(7);
      expect((await ProductModel.findById(f.product2._id).lean())?.reservedQuantity).toBe(0);
      expect(await NotificationModel.countDocuments({ orderId: order._id, type: "order_status" })).toBe(1);
    } finally {
      await cleanup.cleanup();
    }
  }, 40000);

  it("allows only one simultaneous order to reserve the final available unit", async () => {
    const cleanup = createCleanupRegistry();
    try {
      const f = await createStockFixture(cleanup);
      cleanup.trackRelated(CartModel, { userId: f.customer.customer._id }, f.marker);
      cleanup.trackRelated(CartModel, { userId: f.other.customer._id }, f.marker);
      cleanup.trackRelated(OrderModel, { customerId: f.customer.customer._id }, f.marker);
      cleanup.trackRelated(OrderModel, { customerId: f.other.customer._id }, f.marker);
      cleanup.trackRelated(NotificationModel, { userId: f.other.customer._id }, f.marker);
      await ProductModel.updateOne({ _id: f.product1._id }, { $set: { quantity: 1, reservedQuantity: 0 } });
      await request(app).post("/api/v1/cart/items").set(f.customerAuth).send({ productId: f.product1.id, quantity: 1 }).expect(200);
      await request(app).post("/api/v1/cart/items").set(f.otherAuth).send({ productId: f.product1.id, quantity: 1 }).expect(200);

      const results = await Promise.all([
        request(app).post("/api/v1/orders").set(f.customerAuth).send({}),
        request(app).post("/api/v1/orders").set(f.otherAuth).send({}),
      ]);

      expect(results.map((result) => result.status).sort()).toEqual([201, 409]);
      const product = await ProductModel.findById(f.product1._id).lean();
      expect(product?.quantity).toBe(1);
      expect(product?.reservedQuantity).toBe(1);
      expect(availableQuantityFor(product as { quantity: number; reservedQuantity?: number })).toBe(0);
      expect(await OrderModel.countDocuments({ customerId: { $in: [f.customer.customer._id, f.other.customer._id] }, orderStatus: "pending", "reservation.status": "active" })).toBe(1);
    } finally {
      await cleanup.cleanup();
    }
  }, 40000);

  it("rolls back every product when a multi-product reservation cannot be completed", async () => {
    const cleanup = createCleanupRegistry();
    try {
      const f = await createStockFixture(cleanup);
      cleanup.trackRelated(CartModel, { userId: f.customer.customer._id }, f.marker);
      cleanup.trackRelated(OrderModel, { customerId: f.customer.customer._id }, f.marker);
      await ProductModel.updateOne({ _id: f.product2._id }, { $set: { quantity: 1, reservedQuantity: 0 } });
      await request(app).post("/api/v1/cart/items").set(f.customerAuth).send({ productId: f.product1.id, quantity: 2 }).expect(200);
      await request(app).post("/api/v1/cart/items").set(f.customerAuth).send({ productId: f.product2.id, quantity: 1 }).expect(200);
      await ProductModel.updateOne({ _id: f.product2._id }, { $set: { quantity: 0 } });

      await request(app).post("/api/v1/orders").set(f.customerAuth).send({}).expect(409);

      expect((await ProductModel.findById(f.product1._id).lean())?.quantity).toBe(10);
      expect((await ProductModel.findById(f.product1._id).lean())?.reservedQuantity).toBe(0);
      expect((await ProductModel.findById(f.product2._id).lean())?.quantity).toBe(0);
      expect((await ProductModel.findById(f.product2._id).lean())?.reservedQuantity).toBe(0);
      expect(await OrderModel.countDocuments({ customerId: f.customer.customer._id })).toBe(0);
    } finally {
      await cleanup.cleanup();
    }
  }, 40000);

  it("keeps pending quantity edit versus confirmation in a consistent reservation state", async () => {
    const cleanup = createCleanupRegistry();
    try {
      const f = await createStockFixture(cleanup);
      const order = await createOrder(cleanup, f, "EDIT_VS_CONFIRM", [2, 1]);
      const results = await Promise.all([
        request(app).put(`/api/v1/orders/${order.orderId}/quantity`).set(f.adminAuth)
          .send({ items: [{ productId: f.product1.id, quantity: 3 }, { productId: f.product2.id, quantity: 1 }] }),
        request(app).put(`/api/v1/orders/${order.orderId}/status`).set(f.adminAuth).send({ orderStatus: "confirmed" }),
      ]);

      expect(results.some((result) => result.status === 200)).toBe(true);
      expect(results.every((result) => [200, 409].includes(result.status))).toBe(true);
      const finalOrder = await OrderModel.findById(order._id).lean();
      const product1 = await ProductModel.findById(f.product1._id).lean();
      const product2 = await ProductModel.findById(f.product2._id).lean();
      const finalProducts = (finalOrder?.products ?? []) as Array<{ productId: unknown; quantity: number }>;
      const finalProduct1Quantity = finalProducts.find((item) => String(item.productId) === f.product1.id)?.quantity ?? 0;
      const finalProduct2Quantity = finalProducts.find((item) => String(item.productId) === f.product2.id)?.quantity ?? 0;
      if (finalOrder?.orderStatus === "confirmed") {
        expect(finalOrder.stockReduced).toBe(true);
        expect(finalOrder.reservation?.status).toBe("consumed");
        expect(product1?.reservedQuantity).toBe(0);
        expect(product2?.reservedQuantity).toBe(0);
        expect(product1?.quantity).toBe(10 - finalProduct1Quantity);
        expect(product2?.quantity).toBe(8 - finalProduct2Quantity);
      } else {
        expect(finalOrder?.orderStatus).toBe("pending");
        expect(finalOrder?.reservation?.status).toBe("active");
        expect(product1?.quantity).toBe(10);
        expect(product2?.quantity).toBe(8);
        expect(product1?.reservedQuantity).toBe(finalProduct1Quantity);
        expect(product2?.reservedQuantity).toBe(finalProduct2Quantity);
      }
    } finally {
      await cleanup.cleanup();
    }
  }, 40000);

  it("expires each due reservation once when the expiry processor runs twice concurrently", async () => {
    const cleanup = createCleanupRegistry();
    try {
      const f = await createStockFixture(cleanup);
      const orders = [
        await createOrder(cleanup, f, "EXPIRY_SWEEP_A", [1, 1]),
        await createOrder(cleanup, f, "EXPIRY_SWEEP_B", [2, 1]),
      ];
      const now = new Date();
      await OrderModel.updateMany({ _id: { $in: orders.map((order) => order._id) } }, { $set: { "reservation.expiresAt": new Date(now.getTime() - 1000) } });

      const expired = await Promise.all([expireDueReservations(now), expireDueReservations(now)]);

      expect(expired.reduce((total, count) => total + count, 0)).toBe(2);
      expect(await OrderModel.countDocuments({ _id: { $in: orders.map((order) => order._id) }, orderStatus: "cancelled", "reservation.status": "expired" })).toBe(2);
      expect((await ProductModel.findById(f.product1._id).lean())?.reservedQuantity).toBe(0);
      expect((await ProductModel.findById(f.product2._id).lean())?.reservedQuantity).toBe(0);
      for (const order of orders) expect(await NotificationModel.countDocuments({ orderId: order._id, type: "order_cancelled" })).toBe(1);
    } finally {
      await cleanup.cleanup();
    }
  }, 40000);

  it("automatically expires a single-product reservation and restores available stock", async () => {
    const cleanup = createCleanupRegistry();
    try {
      const f = await createStockFixture(cleanup);
      await ProductModel.updateOne({ _id: f.product1._id }, { $set: { quantity: 100, reservedQuantity: 0 } });
      const now = new Date();
      const order = await createSingleProductOrder(cleanup, f, "AUTO_EXPIRE", 30, new Date(now.getTime() - 1000));
      expect(availableQuantityFor(await ProductModel.findById(f.product1._id).lean() as { quantity: number; reservedQuantity?: number })).toBe(70);

      await expect(expireDueReservations(now)).resolves.toBe(1);

      const product = await ProductModel.findById(f.product1._id).lean();
      const expired = await OrderModel.findById(order._id).lean();
      expect(product?.quantity).toBe(100);
      expect(product?.reservedQuantity).toBe(0);
      expect(availableQuantityFor(product as { quantity: number; reservedQuantity?: number })).toBe(100);
      expect(expired?.orderStatus).toBe("cancelled");
      expect(expired?.stockReduced).toBe(false);
      expect(expired?.reservation?.status).toBe("expired");
      expect(expired?.reservation?.reason).toBe("reservation_expired");
      expect(expired?.reservation?.completedAt).toBeTruthy();
    } finally {
      await cleanup.cleanup();
    }
  }, 40000);

  it("keeps expiry idempotent when the processor runs twice", async () => {
    const cleanup = createCleanupRegistry();
    try {
      const f = await createStockFixture(cleanup);
      const now = new Date();
      await createSingleProductOrder(cleanup, f, "IDEMPOTENT", 4, new Date(now.getTime() - 1000));

      expect(await expireDueReservations(now)).toBe(1);
      expect(await expireDueReservations(now)).toBe(0);

      const product = await ProductModel.findById(f.product1._id).lean();
      expect(product?.reservedQuantity).toBe(0);
      expect(product?.quantity).toBe(10);
      expect(availableQuantityFor(product as { quantity: number; reservedQuantity?: number })).toBe(10);
    } finally {
      await cleanup.cleanup();
    }
  }, 40000);

  it("releases every product in a multi-product expired reservation atomically", async () => {
    const cleanup = createCleanupRegistry();
    try {
      const f = await createStockFixture(cleanup);
      const now = new Date();
      const order = await createOrder(cleanup, f, "MULTI_EXPIRE", [3, 2]);
      await OrderModel.updateOne({ _id: order._id }, { $set: { "reservation.expiresAt": new Date(now.getTime() - 1000) } });

      expect(await expireDueReservations(now)).toBe(1);

      expect((await ProductModel.findById(f.product1._id).lean())?.reservedQuantity).toBe(0);
      expect((await ProductModel.findById(f.product2._id).lean())?.reservedQuantity).toBe(0);
      expect((await OrderModel.findById(order._id).lean())?.reservation?.status).toBe("expired");
    } finally {
      await cleanup.cleanup();
    }
  }, 40000);

  it("commits reservation expiry even when notification creation fails", async () => {
    const cleanup = createCleanupRegistry();
    const createNotification = jest.spyOn(NotificationModel, "create").mockRejectedValueOnce(new Error("notification write failed"));
    try {
      const f = await createStockFixture(cleanup);
      const now = new Date();
      const order = await createSingleProductOrder(cleanup, f, "NOTIFY_FAIL", 5, new Date(now.getTime() - 1000));

      await expect(expireDueReservations(now)).resolves.toBe(1);

      expect((await OrderModel.findById(order._id).lean())?.reservation?.status).toBe("expired");
      expect((await ProductModel.findById(f.product1._id).lean())?.reservedQuantity).toBe(0);
    } finally {
      createNotification.mockRestore();
      await cleanup.cleanup();
    }
  }, 40000);

  it("continues expiring valid orders when one expired order cannot release safely", async () => {
    const validCleanup = createCleanupRegistry();
    const badCleanup = createCleanupRegistry();
    try {
      const valid = await createStockFixture(validCleanup);
      const bad = await createStockFixture(badCleanup);
      const now = new Date();
      const validOrder = await createSingleProductOrder(validCleanup, valid, "VALID_AFTER_BAD", 2, new Date(now.getTime() - 1000));
      const badOrder = await createSingleProductOrder(badCleanup, bad, "BAD_RELEASE", 3, new Date(now.getTime() - 1000));
      await ProductModel.updateOne({ _id: bad.product1._id }, { $set: { reservedQuantity: 0 } });

      expect(await expireDueReservations(now)).toBe(1);

      expect((await OrderModel.findById(validOrder._id).lean())?.reservation?.status).toBe("expired");
      expect((await ProductModel.findById(valid.product1._id).lean())?.reservedQuantity).toBe(0);
      expect((await OrderModel.findById(badOrder._id).lean())?.reservation?.status).toBe("active");
    } finally {
      await validCleanup.cleanup();
      await badCleanup.cleanup();
    }
  }, 40000);

  it("runs request-time catch-up before returning stock-sensitive product responses", async () => {
    const cleanup = createCleanupRegistry();
    try {
      resetReservationExpiryCatchUpForTests();
      const f = await createStockFixture(cleanup);
      const now = new Date();
      const order = await createSingleProductOrder(cleanup, f, "REQUEST_CATCHUP", 4, new Date(now.getTime() - 1000));

      const response = await request(app).get(`/api/v1/products/${f.product1.id}`).set(f.adminAuth).expect(200);

      expect(response.body.data.product).toMatchObject({ reservedQuantity: 0, availableQuantity: 10 });
      expect((await OrderModel.findById(order._id).lean())?.reservation?.status).toBe("expired");
      expect((await ProductModel.findById(f.product1._id).lean())?.reservedQuantity).toBe(0);
    } finally {
      resetReservationExpiryCatchUpForTests();
      await cleanup.cleanup();
    }
  }, 40000);

  it("reconciles overdue reservations through the startup catch-up helper without waiting for the interval", async () => {
    const cleanup = createCleanupRegistry();
    try {
      resetReservationExpiryCatchUpForTests();
      const f = await createStockFixture(cleanup);
      const now = new Date();
      const order = await createSingleProductOrder(cleanup, f, "STARTUP_HELPER", 6, new Date(now.getTime() - 1000));

      await ensureExpiredReservationsCurrent(now);

      expect((await OrderModel.findById(order._id).lean())?.reservation?.status).toBe("expired");
      expect((await ProductModel.findById(f.product1._id).lean())?.reservedQuantity).toBe(0);
    } finally {
      resetReservationExpiryCatchUpForTests();
      await cleanup.cleanup();
    }
  }, 40000);
});
