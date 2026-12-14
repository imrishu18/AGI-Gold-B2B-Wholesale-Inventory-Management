import request from "supertest";

import { app } from "../../app";
import { CategoryModel } from "../../models/Category.model";
import { ProductModel } from "../../models/Product.model";
import { deleteFile } from "../../services/cloudinary.service";
import { createTestAdminAuth, createTestSalesperson, loginTestSalesperson, signupTestCustomer } from "../helpers/authHelper";
import { createCleanupRegistry } from "../helpers/cleanup";
import { testPrefix } from "../helpers/testData";

const image = Buffer.from("TEST_AUTO_category");

describe("Category API integration", () => {
  const cleanup = createCleanupRegistry();
  let adminAuth: { Authorization: string };
  let customerAuth: { Authorization: string };

  beforeAll(async () => {
    adminAuth = await createTestAdminAuth(cleanup);
    const customer = await signupTestCustomer(cleanup);
    customerAuth = { Authorization: `Bearer ${customer.response.body.data.tokens.accessToken as string}` };
  });
  afterAll(async () => cleanup.cleanup());

  it("enforces access, required fields, MIME type, and 2 MB limit", async () => {
    await request(app).post("/api/v1/categories").set(customerAuth).expect(403);
    await request(app).post("/api/v1/categories").set(adminAuth).send({}).expect(400);
    await request(app).post("/api/v1/categories").set(adminAuth).field("name", testPrefix()).expect(400);
    await request(app)
      .post("/api/v1/categories")
      .set(adminAuth)
      .field("name", testPrefix())
      .attach("file", image, { filename: "bad.txt", contentType: "text/plain" })
      .expect(400);
    await request(app)
      .post("/api/v1/categories")
      .set(adminAuth)
      .field("name", testPrefix())
      .attach("file", Buffer.alloc(2 * 1024 * 1024 + 1), { filename: "large.png", contentType: "image/png" })
      .expect(413);
  });

  it("creates, rejects duplicate names, lists, replaces image, and soft deletes", async () => {
    const name = testPrefix();
    const created = await request(app)
      .post("/api/v1/categories")
      .set(adminAuth)
      .field("name", name)
      .attach("file", image, { filename: "category.png", contentType: "image/png" })
      .expect(201);
    expect(created.body).toMatchObject({ success: true, data: { category: { name } } });
    const category = await CategoryModel.findById(created.body.data.category._id);
    cleanup.track(CategoryModel, category!.toObject(), name);

    await request(app)
      .post("/api/v1/categories")
      .set(adminAuth)
      .field("name", name.toLowerCase())
      .attach("file", image, { filename: "duplicate.jpg", contentType: "image/jpeg" })
      .expect(409);

    const listed = await request(app).get("/api/v1/categories").set(customerAuth).expect(200);
    expect(listed.body.data.categories.some((item: { _id: string }) => item._id === category!.id)).toBe(true);

    jest.mocked(deleteFile).mockClear();
    const updated = await request(app)
      .put(`/api/v1/categories/${category!.id}`)
      .set(adminAuth)
      .field("name", `${name}_UPDATED`)
      .attach("file", image, { filename: "replacement.webp", contentType: "image/webp" })
      .expect(200);
    expect(updated.body.data.category.image.publicId).not.toBe(category!.image.publicId);
    expect(deleteFile).toHaveBeenCalledWith(category!.image.publicId);

    await request(app).delete(`/api/v1/categories/${category!.id}`).set(customerAuth).expect(403);
    await request(app).delete(`/api/v1/categories/${category!.id}`).set(adminAuth).expect(200);
    expect((await CategoryModel.findById(category!.id))?.isDeleted).toBe(true);
    const hidden = await request(app).get("/api/v1/categories").set(customerAuth).expect(200);
    expect(hidden.body.data.categories.some((item: { _id: string }) => item._id === category!.id)).toBe(false);
  });

  it("rejects deleting a category that owns an active product", async () => {
    const marker = testPrefix();
    const category = await CategoryModel.create({
      name: marker,
      image: { url: "https://mock.test/category.png", publicId: marker },
    });
    cleanup.track(CategoryModel, category.toObject(), marker);
    const product = await ProductModel.create({
      name: `${marker}_PRODUCT`,
      description: "",
      categoryId: category._id,
      images: [{ url: "https://mock.test/product.png", publicId: `${marker}_PRODUCT` }],
      quantity: 10,
      pricingMode: "direct",
      priceA: 10,
      priceB: 20,
      priceC: 30,
    });
    cleanup.track(ProductModel, product.toObject(), marker);
    await request(app).delete(`/api/v1/categories/${category.id}`).set(adminAuth).expect(409);
  });

  it("allows every documented reader, rejects non-admin update, and returns safe standard responses", async () => {
    const marker = testPrefix();
    const category = await CategoryModel.create({
      name: marker,
      image: { url: "https://mock.test/category.png", publicId: marker },
    });
    cleanup.track(CategoryModel, category.toObject(), marker);
    const salesperson = await createTestSalesperson(cleanup);
    const login = await loginTestSalesperson(salesperson).expect(200);
    const salespersonAuth = { Authorization: `Bearer ${login.body.data.tokens.accessToken as string}` };
    for (const auth of [adminAuth, customerAuth, salespersonAuth]) {
      const response = await request(app).get("/api/v1/categories").set(auth).expect(200);
      expect(response.body).toMatchObject({ success: true });
      expect(response.body).toHaveProperty("message");
      expect(response.body).toHaveProperty("data");
      expect(JSON.stringify(response.body)).not.toMatch(/password|tokenHash|otpHash|apiSecret|resend/i);
    }
    await request(app)
      .put(`/api/v1/categories/${category.id}`)
      .set(customerAuth)
      .field("name", `${marker}_FORBIDDEN`)
      .expect(403);
  });});
