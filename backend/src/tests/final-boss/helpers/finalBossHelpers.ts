import request from "supertest";

import { app } from "../../../app";
import { CartModel } from "../../../models/Cart.model";
import { CategoryModel } from "../../../models/Category.model";
import { CustomerModel } from "../../../models/Customer.model";
import { NotificationModel } from "../../../models/Notification.model";
import { OrderModel } from "../../../models/Order.model";
import { ProductModel } from "../../../models/Product.model";
import { RefreshTokenModel } from "../../../models/RefreshToken.model";
import {
  bearer,
  createTestAdmin,
  createTestSalesperson,
  loginTestAdmin,
  loginTestSalesperson,
  signupTestCustomer,
} from "../../helpers/authHelper";
import { createCleanupRegistry, type TestCleanupRegistry } from "../../helpers/cleanup";
import { testPrefix } from "../../helpers/testData";

export const tinyPng = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=",
  "base64",
);

export const tinyPdf = Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n");

export const expectNoSensitiveData = (value: unknown): void => {
  const serialized = JSON.stringify(value);
  for (const pattern of [
    /"password"/i,
    /"tokenHash"/i,
    /"otpHash"/i,
    /MONGO_URI/i,
    /CLOUDINARY_API_SECRET/i,
    /RESEND_API_KEY/i,
    /mongodb(\+srv)?:\/\//i,
  ]) {
    expect(serialized).not.toMatch(pattern);
  }
};

export const expectEnvelope = (body: unknown, success: boolean): void => {
  expect(body).toEqual(
    expect.objectContaining({
      success,
      message: expect.any(String),
      ...(success ? { data: expect.any(Object) } : { errors: expect.any(Array) }),
    }),
  );
  expectNoSensitiveData(body);
};

export type FinalBossFixture = Awaited<ReturnType<typeof createFinalBossFixture>>;

export const createFinalBossFixture = async () => {
  const cleanup = createCleanupRegistry();
  const marker = testPrefix();

  const admin = await createTestAdmin(cleanup);
  const adminLogin = await loginTestAdmin({
    loginId: admin.loginId,
    password: admin.password,
  }).expect(200);
  const adminAuth = bearer(adminLogin.body.data.tokens.accessToken as string);

  const customerA = await signupTestCustomer(cleanup);
  customerA.customer.category = "A";
  await customerA.customer.save();
  const customerB = await signupTestCustomer(cleanup);
  customerB.customer.category = "B";
  await customerB.customer.save();
  const customerC = await signupTestCustomer(cleanup);

  const activeSalesperson = await createTestSalesperson(cleanup, "active");
  const activeSalespersonLogin = await loginTestSalesperson(activeSalesperson).expect(200);
  const pendingSalesperson = await createTestSalesperson(cleanup, "pending");
  const blockedSalesperson = await createTestSalesperson(cleanup, "blocked");

  const category = await CategoryModel.create({
    name: `${marker}_Category`,
    image: { url: "https://mock.cloudinary.test/category.jpg", publicId: `${marker}_category` },
  });
  cleanup.track(CategoryModel, category.toObject(), marker);

  const productA = await ProductModel.create({
    name: `${marker}_Product_A`,
    description: marker,
    categoryId: category._id,
    images: [{ url: "https://mock.cloudinary.test/a.jpg", publicId: `${marker}_product_a` }],
    quantity: 20,
    pricingMode: "direct",
    priceA: 10,
    priceB: 20,
    priceC: 30,
  });
  cleanup.track(ProductModel, productA.toObject(), marker);

  const productB = await ProductModel.create({
    name: `${marker}_Product_B`,
    description: marker,
    categoryId: category._id,
    images: [{ url: "https://mock.cloudinary.test/b.jpg", publicId: `${marker}_product_b` }],
    quantity: 20,
    pricingMode: "direct",
    priceA: 5,
    priceB: 15,
    priceC: 25,
  });
  cleanup.track(ProductModel, productB.toObject(), marker);

  for (const owner of [
    customerA.customer,
    customerB.customer,
    customerC.customer,
    activeSalesperson.salesperson,
    pendingSalesperson.salesperson,
    blockedSalesperson.salesperson,
  ]) {
    cleanup.trackRelated(CartModel, { userId: owner._id }, marker);
  }
  for (const customer of [customerA.customer, customerB.customer, customerC.customer]) {
    cleanup.trackRelated(OrderModel, { customerId: customer._id, orderId: { $regex: "^TEST_AUTO_" } }, marker);
    cleanup.trackRelated(NotificationModel, { userId: customer._id }, marker);
  }
  for (const user of [
    admin.admin,
    customerA.customer,
    customerB.customer,
    customerC.customer,
    activeSalesperson.salesperson,
    pendingSalesperson.salesperson,
    blockedSalesperson.salesperson,
  ]) {
    cleanup.trackRelated(RefreshTokenModel, { userId: user._id }, marker);
  }

  return {
    cleanup,
    marker,
    admin,
    adminAuth,
    customerA,
    customerB,
    customerC,
    activeSalesperson,
    pendingSalesperson,
    blockedSalesperson,
    activeSalespersonAuth: bearer(activeSalespersonLogin.body.data.tokens.accessToken as string),
    customerAAuth: bearer(customerA.response.body.data.tokens.accessToken as string),
    customerBAuth: bearer(customerB.response.body.data.tokens.accessToken as string),
    customerCAuth: bearer(customerC.response.body.data.tokens.accessToken as string),
    category,
    productA,
    productB,
  };
};

export const createManualOrder = async (
  cleanup: TestCleanupRegistry,
  fixture: Pick<FinalBossFixture, "marker" | "customerA" | "productA" | "productB">,
  suffix: string,
  quantities: [number, number],
) => {
  const orderId = `TEST_AUTO_${fixture.marker}_${suffix}`;
  const order = await OrderModel.create({
    orderId,
    customerId: fixture.customerA.customer._id,
    customerName: fixture.customerA.customer.name,
    customerPhone: fixture.customerA.customer.phone,
    customerEmail: fixture.customerA.customer.email,
    products: [
      {
        productId: fixture.productA._id,
        productName: fixture.productA.name,
        productImage: fixture.productA.images[0],
        quantity: quantities[0],
        price: 10,
        subtotal: quantities[0] * 10,
      },
      {
        productId: fixture.productB._id,
        productName: fixture.productB.name,
        productImage: fixture.productB.images[0],
        quantity: quantities[1],
        price: 5,
        subtotal: quantities[1] * 5,
      },
    ],
    totalQuantity: quantities[0] + quantities[1],
    totalAmount: quantities[0] * 10 + quantities[1] * 5,
    placedBy: "customer",
  });
  cleanup.track(OrderModel, order.toObject(), fixture.marker);
  cleanup.trackRelated(NotificationModel, { orderId: order._id }, fixture.marker);
  return order;
};

export const addCartItem = (
  auth: { Authorization: string },
  productId: string,
  quantity: number,
) => request(app).post("/api/v1/cart/items").set(auth).send({ productId, quantity });

export const placeCustomerOrder = (auth: { Authorization: string }) =>
  request(app).post("/api/v1/orders").set(auth);
