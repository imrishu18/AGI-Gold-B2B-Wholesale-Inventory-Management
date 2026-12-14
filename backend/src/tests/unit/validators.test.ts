import { Types } from "mongoose";

import { adminLoginSchema, customerLoginSchema, customerSignupSchema, resetPasswordSchema, salespersonSignupSchema, sendOtpSchema, verifyOtpSchema } from "../../validators/auth.validator";
import { addCartItemSchema, updateCartItemSchema } from "../../validators/cart.validator";
import { notificationIdSchema, notificationListSchema } from "../../validators/notification.validator";
import { onBehalfSchema, paymentSchema, quantitySchema, statusSchema } from "../../validators/order.validator";
import { createProductSchema, productQuerySchema } from "../../validators/product.validator";
import { customerListQuerySchema, customerSearchQuerySchema } from "../../validators/customer.validator";
import { salespersonListQuerySchema, salespersonOrderIdsSchema } from "../../validators/salesperson.validator";

const objectId = new Types.ObjectId().toString();
const customerSignup = { name: "Test User", phone: "7991234567", email: "test@example.test", password: "Strong!123" };

describe("auth validators", () => {
  it("accepts valid customer signup and rejects missing/invalid fields", () => {
    expect(customerSignupSchema.safeParse({ body: customerSignup }).success).toBe(true);
    expect(customerSignupSchema.safeParse({ body: { ...customerSignup, email: "bad" } }).success).toBe(false);
    expect(customerSignupSchema.safeParse({ body: { ...customerSignup, phone: "123" } }).success).toBe(false);
    expect(customerSignupSchema.safeParse({ body: { ...customerSignup, password: "short" } }).success).toBe(false);
    expect(customerSignupSchema.safeParse({ body: { ...customerSignup, name: undefined } }).success).toBe(false);
  });

  it("accepts customer login by email or phone", () => {
    expect(customerLoginSchema.safeParse({ body: { email: customerSignup.email, password: customerSignup.password } }).success).toBe(true);
    expect(customerLoginSchema.safeParse({ body: { phone: customerSignup.phone, password: customerSignup.password } }).success).toBe(true);
    expect(customerLoginSchema.safeParse({ body: { password: customerSignup.password } }).success).toBe(false);
  });

  it("validates salesperson and admin inputs", () => {
    expect(salespersonSignupSchema.safeParse({ body: customerSignup }).success).toBe(true);
    expect(salespersonSignupSchema.safeParse({ body: { ...customerSignup, email: undefined } }).success).toBe(false);
    for (const identifier of [{ loginId: "admin" }, { email: customerSignup.email }, { phone: customerSignup.phone }]) {
      expect(adminLoginSchema.safeParse({ body: { ...identifier, password: customerSignup.password } }).success).toBe(true);
    }
  });

  it("validates forgot-password payloads", () => {
    expect(sendOtpSchema.safeParse({ body: { email: customerSignup.email, role: "customer" } }).success).toBe(true);
    expect(sendOtpSchema.safeParse({ body: { email: customerSignup.email, role: "invalid" } }).success).toBe(false);
    expect(verifyOtpSchema.safeParse({ body: { email: customerSignup.email, role: "customer", otp: "123456" } }).success).toBe(true);
    expect(verifyOtpSchema.safeParse({ body: { email: customerSignup.email, role: "customer", otp: "123" } }).success).toBe(false);
    expect(resetPasswordSchema.safeParse({ body: { resetToken: "token", newPassword: customerSignup.password } }).success).toBe(true);
  });
});

describe("product validators", () => {
  const base = { name: "Product", categoryId: objectId, quantity: 0 };
  it("validates direct pricing", () => {
    expect(createProductSchema.safeParse({ body: { ...base, pricingMode: "direct", priceA: 1, priceB: 2, priceC: 3 } }).success).toBe(true);
    expect(createProductSchema.safeParse({ body: { ...base, pricingMode: "direct", priceA: 1, priceB: 2 } }).success).toBe(false);
  });
  it("validates discount pricing and ranges", () => {
    const valid = { ...base, pricingMode: "discount", basePrice: 100, discountA: 0, discountB: 50, discountC: 100 };
    expect(createProductSchema.safeParse({ body: valid }).success).toBe(true);
    expect(createProductSchema.safeParse({ body: { ...valid, discountA: 101 } }).success).toBe(false);
    expect(createProductSchema.safeParse({ body: { ...valid, discountA: undefined } }).success).toBe(false);
  });
  it("rejects invalid basics", () => {
    expect(createProductSchema.safeParse({ body: { ...base, name: "", pricingMode: "direct", priceA: 1, priceB: 2, priceC: 3 } }).success).toBe(false);
    expect(createProductSchema.safeParse({ body: { ...base, categoryId: "bad", pricingMode: "direct", priceA: 1, priceB: 2, priceC: 3 } }).success).toBe(false);
    expect(createProductSchema.safeParse({ body: { ...base, quantity: -1, pricingMode: "other" } }).success).toBe(false);
  });

  it("bounds product list pagination to prevent excessive skip work", () => {
    expect(productQuerySchema.safeParse({ query: { page: 10_000, limit: 100 } }).success).toBe(true);
    expect(productQuerySchema.safeParse({ query: { page: 10_001, limit: 100 } }).success).toBe(false);
  });
});

describe("cart, order and notification validators", () => {
  it("validates cart IDs and quantities", () => {
    expect(addCartItemSchema.safeParse({ body: { productId: objectId, quantity: 1 } }).success).toBe(true);
    expect(addCartItemSchema.safeParse({ body: { productId: "bad", quantity: 0 } }).success).toBe(false);
    expect(updateCartItemSchema.safeParse({ params: { productId: objectId }, body: { quantity: 0 } }).success).toBe(false);
  });

  it("validates status and payment enums", () => {
    for (const status of ["confirmed", "shipped", "delivered", "cancelled"]) {
      expect(statusSchema.safeParse({ params: { orderId: "ORD-1" }, body: { orderStatus: status } }).success).toBe(true);
    }
    expect(statusSchema.safeParse({ params: { orderId: "ORD-1" }, body: { orderStatus: "pending" } }).success).toBe(false);
    for (const paymentStatus of ["pending", "paid", "partially_paid"]) {
      expect(paymentSchema.safeParse({ params: { orderId: "ORD-1" }, body: { paymentStatus } }).success).toBe(true);
    }
    expect(paymentSchema.safeParse({ params: { orderId: "ORD-1" }, body: { paymentStatus: "invalid" } }).success).toBe(false);
  });

  it("validates quantity and on-behalf ObjectIds", () => {
    expect(quantitySchema.safeParse({ params: { orderId: "ORD-1" }, body: { items: [{ productId: objectId, quantity: 1 }] } }).success).toBe(true);
    expect(quantitySchema.safeParse({ params: { orderId: "ORD-1" }, body: { items: [{ productId: "bad", quantity: 0 }] } }).success).toBe(false);
    expect(onBehalfSchema.safeParse({ body: { customerId: objectId } }).success).toBe(true);
    expect(onBehalfSchema.safeParse({ body: { customerId: "bad" } }).success).toBe(false);
  });

  it("validates notification IDs and pagination", () => {
    expect(notificationIdSchema.safeParse({ params: { notificationId: objectId } }).success).toBe(true);
    expect(notificationIdSchema.safeParse({ params: { notificationId: "bad" } }).success).toBe(false);
    expect(notificationListSchema.safeParse({ query: {} }).success).toBe(true);
    expect(notificationListSchema.safeParse({ query: { page: 0, limit: 101 } }).success).toBe(false);
  });

  it("bounds list pagination page numbers across customer, notification, and salesperson queries", () => {
    for (const schema of [
      customerListQuerySchema,
      customerSearchQuerySchema,
      notificationListSchema,
      salespersonListQuerySchema,
      salespersonOrderIdsSchema,
    ]) {
      const payload = schema === salespersonOrderIdsSchema
        ? { params: { salespersonId: objectId }, query: { page: 10_000, limit: 10 } }
        : { query: { page: 10_000, limit: 10 } };
      const abusivePayload = schema === salespersonOrderIdsSchema
        ? { params: { salespersonId: objectId }, query: { page: 10_001, limit: 10 } }
        : { query: { page: 10_001, limit: 10 } };

      expect(schema.safeParse(payload).success).toBe(true);
      expect(schema.safeParse(abusivePayload).success).toBe(false);
    }
  });
});
