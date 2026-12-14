jest.mock("../../utils/orderId", () => ({
  generateOrderId: jest.fn(async () => `TEST_AUTO_ORDER_${Date.now()}`),
}));

import bcrypt from "bcrypt";
import request from "supertest";

import { app } from "../../app";
import { CartModel } from "../../models/Cart.model";
import { CategoryModel } from "../../models/Category.model";
import { CustomerModel } from "../../models/Customer.model";
import { NotificationModel } from "../../models/Notification.model";
import { OrderModel } from "../../models/Order.model";
import { ProductModel } from "../../models/Product.model";
import { generateAccessToken } from "../../services/token.service";
import { bearer, createTestAdminAuth } from "../helpers/authHelper";
import { createCleanupRegistry } from "../helpers/cleanup";
import { testPassword, testPhone, testPrefix } from "../helpers/testData";

describe("orders", () => {
  it("covers placement, ownership, stock transitions, invalid states, empty carts and notifications", async () => {
    const cleanup = createCleanupRegistry();
    const marker = testPrefix();
    try {
      const password = await bcrypt.hash(testPassword, 4);
      const customer = await CustomerModel.create({ name: marker, phone: testPhone(), email: `${marker.toLowerCase()}_1@example.test`, password, category: "B" });
      cleanup.track(CustomerModel, customer.toObject(), marker);
      const other = await CustomerModel.create({ name: `${marker}_other`, phone: testPhone(), email: `${marker.toLowerCase()}_2@example.test`, password, category: "C" });
      cleanup.track(CustomerModel, other.toObject(), marker);
      const category = await CategoryModel.create({ name: marker, image: { url: "mock", publicId: marker } });
      cleanup.track(CategoryModel, category.toObject(), marker);
      const product = await ProductModel.create({ name: marker, categoryId: category._id, images: [{ url: "mock", publicId: marker }], quantity: 10, pricingMode: "direct", priceA: 1, priceB: 2, priceC: 3 });
      cleanup.track(ProductModel, product.toObject(), marker);
      const cart = await CartModel.create({ userId: customer._id, userType: "customer", items: [{ productId: product._id, quantity: 2 }] });
      cleanup.trackRelated(CartModel, { userId: customer._id }, marker);

      const customerAuth = bearer(generateAccessToken(customer.id, "customer"));
      const otherAuth = bearer(generateAccessToken(other.id, "customer"));
      const adminAuth = await createTestAdminAuth(cleanup);
      cleanup.trackRelated(
        OrderModel,
        { customerId: customer._id, orderId: { $regex: "^TEST_AUTO_ORDER_" } },
        marker,
      );

      const placed = await request(app).post("/api/v1/orders").set(customerAuth).expect(201);
      const orderCode = placed.body.data.order.orderId as string;
      const order = await OrderModel.findOne({ orderId: orderCode }).lean();
      if (!order) throw new Error("Tracked order fixture was not created.");
      cleanup.track(OrderModel, order, marker);
      cleanup.trackRelated(NotificationModel, { orderId: order._id }, marker);

      expect((await CartModel.findById(cart._id))?.items).toHaveLength(0);
      expect((await ProductModel.findById(product._id))?.quantity).toBe(10);
      await request(app).post("/api/v1/orders").set(customerAuth).expect(400);
      await request(app).get(`/api/v1/orders/${orderCode}`).set(otherAuth).expect(404);

      await request(app).put(`/api/v1/orders/${orderCode}/status`).set(adminAuth).send({ orderStatus: "confirmed" }).expect(200);
      expect((await ProductModel.findById(product._id))?.quantity).toBe(8);
      expect(await NotificationModel.exists({ orderId: order._id, userId: customer._id })).toBeTruthy();
      await request(app).put(`/api/v1/orders/${orderCode}/status`).set(adminAuth).send({ orderStatus: "delivered" }).expect(409);
      await request(app).put(`/api/v1/orders/${orderCode}/status`).set(adminAuth).send({ orderStatus: "cancelled" }).expect(200);
      expect((await ProductModel.findById(product._id))?.quantity).toBe(10);
    } finally {
      await cleanup.cleanup();
    }
  }, 30000);
});


