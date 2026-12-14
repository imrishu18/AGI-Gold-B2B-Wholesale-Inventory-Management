import jwt from "jsonwebtoken";
import { Types } from "mongoose";
import request from "supertest";

import { app } from "../../app";
import { env } from "../../config/env";
import { CartModel } from "../../models/Cart.model";
import {
  bearer,
  createTestAdmin,
  createTestSalesperson,
  loginTestAdmin,
  loginTestSalesperson,
  signupTestCustomer,
} from "../helpers/authHelper";
import { createCleanupRegistry } from "../helpers/cleanup";

const expectErrorEnvelope = (body: unknown): void => {
  expect(body).toEqual(expect.objectContaining({
    success: false,
    message: expect.any(String),
    errors: expect.any(Array),
  }));
};

describe("authentication middleware and role access", () => {
  const cleanup = createCleanupRegistry();
  let adminAuth: { Authorization: string };
  let customerAuth: { Authorization: string };
  let salespersonAuth: { Authorization: string };
  let customerId = "";
  let salespersonId = "";

  beforeAll(async () => {
    const admin = await createTestAdmin(cleanup);
    const adminLogin = await loginTestAdmin({ loginId: admin.loginId, password: admin.password }).expect(200);
    adminAuth = bearer(adminLogin.body.data.tokens.accessToken as string);

    const customer = await signupTestCustomer(cleanup);
    customerId = customer.customer.id;
    customerAuth = bearer(customer.response.body.data.tokens.accessToken as string);
    cleanup.trackRelated(CartModel, { userId: customer.customer._id }, customer.marker);

    const salesperson = await createTestSalesperson(cleanup, "active");
    salespersonId = salesperson.salesperson.id;
    const salespersonLogin = await loginTestSalesperson(salesperson).expect(200);
    salespersonAuth = bearer(salespersonLogin.body.data.tokens.accessToken as string);
    cleanup.trackRelated(CartModel, { userId: salesperson.salesperson._id }, salesperson.marker);
  }, 30000);

  afterAll(async () => cleanup.cleanup());

  it("rejects missing, malformed, invalid, and expired access tokens", async () => {
    for (const authorization of [undefined, "Token invalid", "Bearer invalid-token"]) {
      const call = request(app).get("/api/v1/auth/me");
      if (authorization) call.set("Authorization", authorization);
      expectErrorEnvelope((await call.expect(401)).body);
    }
    const expired = jwt.sign({ role: "customer" }, env.JWT_ACCESS_SECRET, {
      subject: customerId,
      expiresIn: -1,
    });
    expectErrorEnvelope((await request(app).get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${expired}`).expect(401)).body);
  });

  it("returns safe /auth/me profiles for all active roles", async () => {
    for (const [auth, role] of [
      [adminAuth, "admin"],
      [customerAuth, "customer"],
      [salespersonAuth, "salesperson"],
    ] as const) {
      const response = await request(app).get("/api/v1/auth/me").set(auth).expect(200);
      expect(response.body).toEqual(expect.objectContaining({ success: true, message: expect.any(String), data: expect.any(Object) }));
      expect(response.body.data.user.role).toBe(role);
      const serialized = JSON.stringify(response.body);
      for (const field of ["password", "otpHash", "tokenHash", "JWT_ACCESS_SECRET", "CLOUDINARY_API_SECRET", "RESEND_API_KEY"]) {
        expect(serialized).not.toContain(field);
      }
    }
  });

  it("rejects customer and salesperson from admin-only endpoint groups", async () => {
    const id = new Types.ObjectId().toString();
    const endpoints: Array<["get" | "post" | "put" | "delete", string]> = [
      ["post", "/api/v1/banners"], ["put", `/api/v1/banners/${id}`], ["delete", `/api/v1/banners/${id}`],
      ["post", "/api/v1/categories"], ["put", `/api/v1/categories/${id}`], ["delete", `/api/v1/categories/${id}`],
      ["post", "/api/v1/products"], ["put", `/api/v1/products/${id}`], ["delete", `/api/v1/products/${id}`],
      ["get", "/api/v1/customers"], ["get", `/api/v1/customers/${customerId}`], ["put", `/api/v1/customers/${customerId}/category`],
      ["get", "/api/v1/salespersons"], ["put", `/api/v1/salespersons/${salespersonId}/approve`], ["put", `/api/v1/salespersons/${salespersonId}/block`],
      ["get", "/api/v1/orders"], ["put", "/api/v1/orders/TEST_AUTO_MISSING/status"], ["put", "/api/v1/orders/TEST_AUTO_MISSING/payment"],
      ["post", "/api/v1/orders/TEST_AUTO_MISSING/invoice"],
    ];
    for (const auth of [customerAuth, salespersonAuth]) {
      for (const [method, path] of endpoints) {
        const response = await request(app)[method](path).set(auth);
        expect(response.status).toBe(403);
        expectErrorEnvelope(response.body);
      }
    }
  }, 30000);

  it("allows shared reads for active roles", async () => {
    for (const auth of [adminAuth, customerAuth, salespersonAuth]) {
      await request(app).get("/api/v1/banners").set(auth).expect(200);
      await request(app).get("/api/v1/categories").set(auth).expect(200);
      await request(app).get("/api/v1/products").set(auth).expect(200);
    }
  });

  it("enforces customer-only and cart/search role rules", async () => {
    await request(app).get("/api/v1/customers/me").set(customerAuth).expect(200);
    await request(app).put("/api/v1/customers/me").set(customerAuth).send({}).expect(400);
    await request(app).get("/api/v1/notifications").set(customerAuth).expect(200);
    for (const auth of [adminAuth, salespersonAuth]) {
      await request(app).get("/api/v1/notifications").set(auth).expect(403);
      await request(app).get("/api/v1/customers/me").set(auth).expect(403);
    }

    await request(app).get("/api/v1/customers/search").set(salespersonAuth).expect(200);
    await request(app).get("/api/v1/cart").set(customerAuth).expect(200);
    await request(app).get("/api/v1/cart").set(salespersonAuth).expect(200);
    await request(app).get("/api/v1/cart").set(adminAuth).expect(403);
  });
});
