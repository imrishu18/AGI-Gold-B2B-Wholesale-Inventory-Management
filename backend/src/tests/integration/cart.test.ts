import request from "supertest";

import { app } from "../../app";
import { CartModel } from "../../models/Cart.model";
import { CategoryModel } from "../../models/Category.model";
import { ProductModel } from "../../models/Product.model";
import { SalespersonModel } from "../../models/Salesperson.model";
import {
  createTestAdminAuth,
  createTestSalesperson,
  loginTestSalesperson,
  signupTestCustomer,
} from "../helpers/authHelper";
import { createCleanupRegistry } from "../helpers/cleanup";
import { testPrefix } from "../helpers/testData";

const authFromSignup = (response: { body: { data: { tokens: { accessToken: string } } } }) => ({
  Authorization: `Bearer ${response.body.data.tokens.accessToken}`,
});

const expectEnvelope = (body: unknown, success: boolean): void => {
  expect(body).toEqual(expect.objectContaining({
    success,
    message: expect.any(String),
    ...(success ? { data: expect.any(Object) } : { errors: expect.any(Array) }),
  }));
  expect(JSON.stringify(body)).not.toMatch(/password|tokenHash|otpHash|MONGO_URI|CLOUDINARY_API_SECRET|RESEND_API_KEY/);
};

describe("customer and salesperson cart flow", () => {
  it("enforces authentication, role, owner isolation, and salesperson status", async () => {
    const cleanup = createCleanupRegistry();
    try {
      const first = await signupTestCustomer(cleanup);
      const second = await signupTestCustomer(cleanup);
      const firstAuth = authFromSignup(first.response);
      const secondAuth = authFromSignup(second.response);
      cleanup.trackRelated(CartModel, { userId: first.customer._id }, first.marker);
      cleanup.trackRelated(CartModel, { userId: second.customer._id }, second.marker);
      const adminAuth = await createTestAdminAuth(cleanup);

      expectEnvelope((await request(app).get("/api/v1/cart").expect(401)).body, false);
      expectEnvelope((await request(app).get("/api/v1/cart").set(adminAuth).expect(403)).body, false);

      const firstCart = await request(app).get("/api/v1/cart").set(firstAuth).expect(200);
      const secondCart = await request(app).get("/api/v1/cart").set(secondAuth).expect(200);
      expect(firstCart.body.data.cart.userId).toBe(first.customer.id);
      expect(secondCart.body.data.cart.userId).toBe(second.customer.id);

      for (const status of ["pending", "blocked"] as const) {
        const salesperson = await createTestSalesperson(cleanup, "active");
        cleanup.trackRelated(CartModel, { userId: salesperson.salesperson._id }, salesperson.marker);
        const login = await loginTestSalesperson(salesperson).expect(200);
        await SalespersonModel.findByIdAndUpdate(salesperson.salesperson.id, {
          status,
          isActive: status !== "blocked",
        });
        expectEnvelope((await request(app).get("/api/v1/cart")
          .set("Authorization", `Bearer ${login.body.data.tokens.accessToken}`).expect(403)).body, false);
      }
    } finally {
      await cleanup.cleanup();
    }
  });

  it("adds, merges, reprices, updates, removes and clears a customer cart without reducing stock", async () => {
    const cleanup = createCleanupRegistry();
    const marker = testPrefix();
    try {
      const customer = await signupTestCustomer(cleanup);
      customer.customer.category = "B";
      await customer.customer.save();
      const auth = authFromSignup(customer.response);
      cleanup.trackRelated(CartModel, { userId: customer.customer._id }, customer.marker);
      const category = await CategoryModel.create({ name: marker, image: { url: "mock", publicId: marker } });
      cleanup.track(CategoryModel, category.toObject(), marker);
      const product = await ProductModel.create({
        name: `${marker}_PRODUCT`, categoryId: category._id,
        images: [{ url: "mock", publicId: `${marker}_PRODUCT` }], quantity: 10,
        pricingMode: "direct", priceA: 10, priceB: 20, priceC: 30,
      });
      cleanup.track(ProductModel, product.toObject(), marker);
      const deleted = await ProductModel.create({
        name: `${marker}_DELETED`, categoryId: category._id,
        images: [{ url: "mock", publicId: `${marker}_DELETED` }], quantity: 10,
        pricingMode: "direct", priceA: 1, priceB: 2, priceC: 3, isDeleted: true,
      });
      cleanup.track(ProductModel, deleted.toObject(), marker);

      expectEnvelope((await request(app).post("/api/v1/cart/items").set(auth)
        .send({ productId: "507f1f77bcf86cd799439011", quantity: 1 }).expect(404)).body, false);
      await request(app).post("/api/v1/cart/items").set(auth)
        .send({ productId: deleted.id, quantity: 1 }).expect(404);
      await request(app).post("/api/v1/cart/items").set(auth)
        .send({ productId: product.id, quantity: 0 }).expect(400);

      await request(app).post("/api/v1/cart/items").set(auth)
        .send({ productId: product.id, quantity: 2 }).expect(200);
      const merged = await request(app).post("/api/v1/cart/items").set(auth)
        .send({ productId: product.id, quantity: 1 }).expect(200);
      expectEnvelope(merged.body, true);
      expect(merged.body.data.cart).toMatchObject({ totalQuantity: 3, totalAmount: 60 });
      expect(merged.body.data.cart.items[0]).toMatchObject({ productId: product.id, quantity: 3, price: 20, subtotal: 60 });

      const updated = await request(app).put(`/api/v1/cart/items/${product.id}`).set(auth)
        .send({ quantity: 4 }).expect(200);
      expect(updated.body.data.cart).toMatchObject({ totalQuantity: 4, totalAmount: 80 });
      await request(app).put(`/api/v1/cart/items/${product.id}`).set(auth).send({ quantity: -1 }).expect(400);
      expect((await ProductModel.findById(product.id))?.quantity).toBe(10);

      const removed = await request(app).delete(`/api/v1/cart/items/${product.id}`).set(auth).expect(200);
      expect(removed.body.data.cart).toMatchObject({ items: [], totalQuantity: 0, totalAmount: 0 });
      const cleared = await request(app).delete("/api/v1/cart").set(auth).expect(200);
      expect(cleared.body.data.cart.items).toHaveLength(0);
    } finally {
      await cleanup.cleanup();
    }
  });

  it("applies simultaneous adds to the same product without losing quantity or duplicating cart lines", async () => {
    const cleanup = createCleanupRegistry();
    const marker = testPrefix();
    try {
      const customer = await signupTestCustomer(cleanup);
      customer.customer.category = "B";
      await customer.customer.save();
      const auth = authFromSignup(customer.response);
      cleanup.trackRelated(CartModel, { userId: customer.customer._id }, customer.marker);
      const category = await CategoryModel.create({ name: marker, image: { url: "mock", publicId: marker } });
      cleanup.track(CategoryModel, category.toObject(), marker);
      const product = await ProductModel.create({
        name: `${marker}_CONCURRENT_PRODUCT`, categoryId: category._id,
        images: [{ url: "mock", publicId: `${marker}_CONCURRENT_PRODUCT` }], quantity: 10,
        pricingMode: "direct", priceA: 10, priceB: 20, priceC: 30,
      });
      cleanup.track(ProductModel, product.toObject(), marker);

      const results = await Promise.all([
        request(app).post("/api/v1/cart/items").set(auth).send({ productId: product.id, quantity: 1 }),
        request(app).post("/api/v1/cart/items").set(auth).send({ productId: product.id, quantity: 1 }),
      ]);

      expect(results.map((result) => result.status).sort()).toEqual([200, 200]);
      const finalCart = await request(app).get("/api/v1/cart").set(auth).expect(200);
      expect(finalCart.body.data.cart.items).toHaveLength(1);
      expect(finalCart.body.data.cart.items[0]).toMatchObject({ productId: product.id, quantity: 2 });
      expect(finalCart.body.data.cart).toMatchObject({ totalQuantity: 2, totalAmount: 40 });
      expect((await ProductModel.findById(product.id))?.quantity).toBe(10);
    } finally {
      await cleanup.cleanup();
    }
  });

  it("keeps salesperson cart ownership isolated and defers selected-customer pricing until checkout", async () => {
    const cleanup = createCleanupRegistry();
    const marker = testPrefix();
    try {
      const salesperson = await createTestSalesperson(cleanup, "active");
      const login = await loginTestSalesperson(salesperson).expect(200);
      const auth = { Authorization: `Bearer ${login.body.data.tokens.accessToken as string}` };
      cleanup.trackRelated(CartModel, { userId: salesperson.salesperson._id }, salesperson.marker);
      const category = await CategoryModel.create({ name: marker, image: { url: "mock", publicId: marker } });
      cleanup.track(CategoryModel, category.toObject(), marker);
      const product = await ProductModel.create({
        name: `${marker}_PRODUCT`, categoryId: category._id,
        images: [{ url: "mock", publicId: marker }], quantity: 12,
        pricingMode: "direct", priceA: 10, priceB: 20, priceC: 30,
      });
      cleanup.track(ProductModel, product.toObject(), marker);

      await request(app).post("/api/v1/cart/items").set(auth).send({ productId: product.id, quantity: 1 }).expect(200);
      const merged = await request(app).post("/api/v1/cart/items").set(auth).send({ productId: product.id, quantity: 2 }).expect(200);
      expect(merged.body.data.cart).toMatchObject({ userType: "salesperson", totalQuantity: 3, totalAmount: 90 });
      expect(merged.body.data.cart.items[0]).toMatchObject({ price: 30, subtotal: 90 });
      const updated = await request(app).put(`/api/v1/cart/items/${product.id}`).set(auth).send({ quantity: 2 }).expect(200);
      expectEnvelope(updated.body, true);
      expect(updated.body.data.cart.totalAmount).toBe(60);
      expect((await ProductModel.findById(product.id))?.quantity).toBe(12);
      expectEnvelope((await request(app).delete(`/api/v1/cart/items/${product.id}`).set(auth).expect(200)).body, true);
      expectEnvelope((await request(app).delete("/api/v1/cart").set(auth).expect(200)).body, true);
    } finally {
      await cleanup.cleanup();
    }
  });
});

