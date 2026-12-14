let mockOrderSequence = 0;
jest.mock("../../utils/orderId", () => ({
  generateOrderId: jest.fn(async () => `TEST_AUTO_ORDER_${Date.now()}_${++mockOrderSequence}`),
}));

import request from "supertest";

import { app } from "../../app";
import { CartModel } from "../../models/Cart.model";
import { CategoryModel } from "../../models/Category.model";
import { CustomerModel } from "../../models/Customer.model";
import { NotificationModel } from "../../models/Notification.model";
import { OrderModel } from "../../models/Order.model";
import { ProductModel } from "../../models/Product.model";
import { SalespersonModel } from "../../models/Salesperson.model";
import {
  createTestAdminAuth,
  createTestSalesperson,
  loginTestSalesperson,
  signupTestCustomer,
} from "../helpers/authHelper";
import { createCleanupRegistry, type TestCleanupRegistry } from "../helpers/cleanup";
import { testPrefix } from "../helpers/testData";

const bearerFrom = (token: string) => ({ Authorization: `Bearer ${token}` });
const safeEnvelope = (body: unknown, success: boolean): void => {
  expect(body).toEqual(expect.objectContaining({
    success, message: expect.any(String),
    ...(success ? { data: expect.any(Object) } : { errors: expect.any(Array) }),
  }));
  expect(JSON.stringify(body)).not.toMatch(/password|tokenHash|otpHash|MONGO_URI|CLOUDINARY_API_SECRET|RESEND_API_KEY/);
};

const createFlowFixture = async (cleanup: TestCleanupRegistry) => {
  const marker = testPrefix();
  const customerA = await signupTestCustomer(cleanup);
  customerA.customer.category = "A";
  await customerA.customer.save();
  const customerB = await signupTestCustomer(cleanup);
  customerB.customer.category = "B";
  await customerB.customer.save();
  const salesperson = await createTestSalesperson(cleanup, "active");
  const salespersonLogin = await loginTestSalesperson(salesperson).expect(200);
  const adminAuth = await createTestAdminAuth(cleanup);

  for (const owner of [customerA.customer, customerB.customer, salesperson.salesperson]) {
    cleanup.trackRelated(CartModel, { userId: owner._id }, marker);
  }
  for (const customer of [customerA.customer, customerB.customer]) {
    cleanup.trackRelated(OrderModel, { customerId: customer._id, orderId: { $regex: "^TEST_AUTO_ORDER_" } }, marker);
    cleanup.trackRelated(NotificationModel, { userId: customer._id }, marker);
  }

  const category = await CategoryModel.create({ name: marker, image: { url: "mock", publicId: marker } });
  cleanup.track(CategoryModel, category.toObject(), marker);
  const product1 = await ProductModel.create({
    name: `${marker}_P1`, categoryId: category._id,
    images: [{ url: "mock", publicId: `${marker}_P1` }], quantity: 20,
    pricingMode: "direct", priceA: 10, priceB: 20, priceC: 30,
  });
  cleanup.track(ProductModel, product1.toObject(), marker);
  const product2 = await ProductModel.create({
    name: `${marker}_P2`, categoryId: category._id,
    images: [{ url: "mock", publicId: `${marker}_P2` }], quantity: 15,
    pricingMode: "direct", priceA: 5, priceB: 15, priceC: 25,
  });
  cleanup.track(ProductModel, product2.toObject(), marker);

  return {
    marker, customerA, customerB, salesperson, adminAuth, product1, product2,
    customerAAuth: bearerFrom(customerA.response.body.data.tokens.accessToken as string),
    customerBAuth: bearerFrom(customerB.response.body.data.tokens.accessToken as string),
    salespersonAuth: bearerFrom(salespersonLogin.body.data.tokens.accessToken as string),
  };
};

describe("customer and salesperson order flow", () => {
  it("places a multi-product customer order with safe ID, tier-A snapshots, ownership and no stock reduction", async () => {
    const cleanup = createCleanupRegistry();
    try {
      const f = await createFlowFixture(cleanup);
      await request(app).post("/api/v1/cart/items").set(f.customerAAuth)
        .send({ productId: f.product1.id, quantity: 2 }).expect(200);
      await request(app).post("/api/v1/cart/items").set(f.customerAAuth)
        .send({ productId: f.product2.id, quantity: 3 }).expect(200);

      const placed = await request(app).post("/api/v1/orders").set(f.customerAAuth).expect(201);
      safeEnvelope(placed.body, true);
      const order = placed.body.data.order;
      expect(order.orderId).toMatch(/^TEST_AUTO_ORDER_/);
      expect(order).toMatchObject({
        customerId: f.customerA.customer.id, placedBy: "customer",
        orderStatus: "pending", paymentStatus: "pending", stockReduced: false,
        totalQuantity: 5, totalAmount: 35,
      });
      expect(order.products).toEqual(expect.arrayContaining([
        expect.objectContaining({ productId: f.product1.id, quantity: 2, price: 10, subtotal: 20 }),
        expect.objectContaining({ productId: f.product2.id, quantity: 3, price: 5, subtotal: 15 }),
      ]));
      expect((await CartModel.findOne({ userId: f.customerA.customer._id }))?.items).toHaveLength(0);
      expect((await ProductModel.findById(f.product1.id))?.quantity).toBe(20);
      expect((await ProductModel.findById(f.product2.id))?.quantity).toBe(15);

      const ownList = await request(app).get("/api/v1/orders/my-orders").set(f.customerAAuth).expect(200);
      expect(ownList.body.data.orders.some((item: { orderId: string }) => item.orderId === order.orderId)).toBe(true);
      await request(app).get(`/api/v1/orders/${order.orderId}`).set(f.customerAAuth).expect(200);
      await request(app).get(`/api/v1/orders/${order.orderId}`).set(f.customerBAuth).expect(404);
      await request(app).get(`/api/v1/orders/${order.orderId}`).set(f.adminAuth).expect(200);
      await request(app).get("/api/v1/orders").set(f.adminAuth).expect(200);
      safeEnvelope((await request(app).post("/api/v1/orders").set(f.customerAAuth).expect(400)).body, false);
      await request(app).get(`/api/v1/orders/${order.orderId}`).expect(401);
      safeEnvelope((await request(app).get(`/api/v1/orders/${order.orderId}`)
        .set("Authorization", "Bearer TEST_AUTO_invalid_token").expect(401)).body, false);
      await request(app).get("/api/v1/orders/TEST_AUTO_ORDER_MISSING").set(f.customerAAuth).expect(404);
    } finally {
      await cleanup.cleanup();
    }
  }, 40000);

  it("places an active-salesperson order on behalf using the selected active customer's tier and ownership", async () => {
    const cleanup = createCleanupRegistry();
    try {
      const f = await createFlowFixture(cleanup);
      await request(app).post("/api/v1/cart/items").set(f.salespersonAuth)
        .send({ productId: f.product1.id, quantity: 2 }).expect(200);

      await request(app).post("/api/v1/orders/on-behalf").set(f.salespersonAuth).send({}).expect(400);
      await request(app).post("/api/v1/orders/on-behalf").set(f.salespersonAuth)
        .send({ customerId: "507f1f77bcf86cd799439011" }).expect(404);
      await request(app).post("/api/v1/orders/on-behalf").set(f.customerAAuth)
        .send({ customerId: f.customerB.customer.id }).expect(403);
      await request(app).post("/api/v1/orders/on-behalf").set(f.adminAuth)
        .send({ customerId: f.customerB.customer.id }).expect(403);

      f.customerB.customer.isActive = false;
      await f.customerB.customer.save();
      await request(app).post("/api/v1/orders/on-behalf").set(f.salespersonAuth)
        .send({ customerId: f.customerB.customer.id }).expect(404);
      f.customerB.customer.isActive = true;
      await f.customerB.customer.save();

      const placed = await request(app).post("/api/v1/orders/on-behalf").set(f.salespersonAuth)
        .send({ customerId: f.customerB.customer.id }).expect(201);
      safeEnvelope(placed.body, true);
      const order = placed.body.data.order;
      expect(order).toMatchObject({
        customerId: f.customerB.customer.id, salespersonId: f.salesperson.salesperson.id,
        placedBy: "salesperson", orderStatus: "pending", paymentStatus: "pending",
        stockReduced: false, totalQuantity: 2, totalAmount: 40,
      });
      expect(order.products[0]).toMatchObject({ productId: f.product1.id, price: 20, quantity: 2, subtotal: 40 });
      expect((await ProductModel.findById(f.product1.id))?.quantity).toBe(20);
      expect((await CartModel.findOne({ userId: f.salesperson.salesperson._id }))?.items).toHaveLength(0);

      await request(app).get(`/api/v1/orders/${order.orderId}`).set(f.customerBAuth).expect(200);
      await request(app).get(`/api/v1/orders/${order.orderId}`).set(f.salespersonAuth).expect(200);
      const salespersonList = await request(app).get("/api/v1/orders/my-orders").set(f.salespersonAuth).expect(200);
      safeEnvelope(salespersonList.body, true);
      expect(salespersonList.body.data.orders.some((item: { orderId: string }) => item.orderId === order.orderId)).toBe(true);
      await request(app).get(`/api/v1/orders/${order.orderId}`).set(f.adminAuth).expect(200);
      await request(app).get(`/api/v1/orders/${order.orderId}`).set(f.customerAAuth).expect(404);
      safeEnvelope((await request(app).put(`/api/v1/orders/${order.orderId}/status`).set(f.salespersonAuth)
        .send({ orderStatus: "confirmed" }).expect(403)).body, false);

      const otherSalesperson = await createTestSalesperson(cleanup, "active");
      const otherLogin = await loginTestSalesperson(otherSalesperson).expect(200);
      await request(app).get(`/api/v1/orders/${order.orderId}`)
        .set(bearerFrom(otherLogin.body.data.tokens.accessToken as string)).expect(404);
    } finally {
      await cleanup.cleanup();
    }
  }, 40000);

  it("rejects pending or blocked salesperson on-behalf placement using real previously-issued tokens", async () => {
    const cleanup = createCleanupRegistry();
    try {
      const f = await createFlowFixture(cleanup);
      for (const status of ["pending", "blocked"] as const) {
        const salesperson = await createTestSalesperson(cleanup, "active");
        cleanup.trackRelated(CartModel, { userId: salesperson.salesperson._id }, salesperson.marker);
        const login = await loginTestSalesperson(salesperson).expect(200);
        await SalespersonModel.findByIdAndUpdate(salesperson.salesperson.id, {
          status, isActive: status !== "blocked",
        });
        await request(app).post("/api/v1/orders/on-behalf")
          .set(bearerFrom(login.body.data.tokens.accessToken as string))
          .send({ customerId: f.customerA.customer.id }).expect(403);
      }
    } finally {
      await cleanup.cleanup();
    }
  });

  it("edits pending quantities, recalculates totals, emits notification and confirms using edited quantity", async () => {
    const cleanup = createCleanupRegistry();
    try {
      const f = await createFlowFixture(cleanup);
      await request(app).post("/api/v1/cart/items").set(f.customerAAuth)
        .send({ productId: f.product1.id, quantity: 1 }).expect(200);
      const placed = await request(app).post("/api/v1/orders").set(f.customerAAuth).expect(201);
      const code = placed.body.data.order.orderId as string;

      await request(app).put(`/api/v1/orders/${code}/quantity`).set(f.customerAAuth)
        .send({ items: [{ productId: f.product1.id, quantity: 3 }] }).expect(403);
      await request(app).put(`/api/v1/orders/${code}/quantity`).set(f.salespersonAuth)
        .send({ items: [{ productId: f.product1.id, quantity: 3 }] }).expect(403);
      await request(app).put(`/api/v1/orders/${code}/quantity`).set(f.adminAuth)
        .send({ items: [{ productId: f.product1.id, quantity: 0 }] }).expect(400);
      await request(app).put(`/api/v1/orders/${code}/quantity`).set(f.adminAuth)
        .send({ items: [{ productId: f.product2.id, quantity: 3 }] }).expect(400);

      const edited = await request(app).put(`/api/v1/orders/${code}/quantity`).set(f.adminAuth)
        .send({ items: [{ productId: f.product1.id, quantity: 3 }] }).expect(200);
      expect(edited.body.data.order).toMatchObject({ totalQuantity: 3, totalAmount: 30 });
      expect(edited.body.data.order.products[0]).toMatchObject({ quantity: 3, subtotal: 30 });
      expect((await ProductModel.findById(f.product1.id))?.quantity).toBe(20);
      expect(await NotificationModel.exists({ orderCode: code, type: "order_update", userId: f.customerA.customer._id })).toBeTruthy();

      await request(app).put(`/api/v1/orders/${code}/status`).set(f.customerAAuth)
        .send({ orderStatus: "confirmed" }).expect(403);
      await request(app).put(`/api/v1/orders/${code}/status`).set(f.adminAuth)
        .send({ orderStatus: "confirmed" }).expect(200);
      expect((await ProductModel.findById(f.product1.id))?.quantity).toBe(17);
      await request(app).put(`/api/v1/orders/${code}/quantity`).set(f.adminAuth)
        .send({ items: [{ productId: f.product1.id, quantity: 2 }] }).expect(409);
    } finally {
      await cleanup.cleanup();
    }
  }, 40000);
});

