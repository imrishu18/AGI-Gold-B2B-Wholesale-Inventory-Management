import request from "supertest";

import { app } from "../../app";
import { CategoryModel } from "../../models/Category.model";
import { ProductModel } from "../../models/Product.model";
import { deleteFile } from "../../services/cloudinary.service";
import { createTestAdminAuth, createTestSalesperson, loginTestSalesperson, signupTestCustomer } from "../helpers/authHelper";
import { createCleanupRegistry } from "../helpers/cleanup";
import { testPrefix } from "../helpers/testData";

const image = Buffer.from("TEST_AUTO_product");

describe("Product API integration", () => {
  const cleanup = createCleanupRegistry();
  let adminAuth: { Authorization: string };
  let customerAuth: { Authorization: string };
  let categoryId: string;

  const create = (fields: Record<string, string>, files = 1) => {
    let call = request(app).post("/api/v1/products").set(adminAuth);
    for (const [key, value] of Object.entries(fields)) call = call.field(key, value);
    for (let index = 0; index < files; index += 1) {
      call = call.attach("files", image, { filename: `${index}.png`, contentType: "image/png" });
    }
    return call;
  };

  beforeAll(async () => {
    adminAuth = await createTestAdminAuth(cleanup);
    const customer = await signupTestCustomer(cleanup);
    customerAuth = { Authorization: `Bearer ${customer.response.body.data.tokens.accessToken as string}` };
    const marker = testPrefix();
    const category = await CategoryModel.create({
      name: marker,
      image: { url: "https://mock.test/category.png", publicId: marker },
    });
    cleanup.track(CategoryModel, category.toObject(), marker);
    categoryId = category.id;
  });
  afterAll(async () => cleanup.cleanup());

  it("enforces admin access and core create/file validation", async () => {
    await create({
      name: testPrefix(), categoryId, quantity: "10", pricingMode: "direct",
      priceA: "10", priceB: "20", priceC: "30",
    }).set(customerAuth).expect(403);
    await create({ categoryId, quantity: "10", pricingMode: "direct", priceA: "1", priceB: "2", priceC: "3" }).expect(400);
    await create({ name: testPrefix(), categoryId, quantity: "-1", pricingMode: "direct", priceA: "1", priceB: "2", priceC: "3" }).expect(400);
    await create({ name: testPrefix(), categoryId, quantity: "1", pricingMode: "direct", priceA: "1", priceB: "2" }).expect(400);
    await create({ name: testPrefix(), categoryId, quantity: "1", pricingMode: "discount", basePrice: "100", discountA: "101", discountB: "10", discountC: "20" }).expect(400);
    await create({ name: testPrefix(), categoryId: "507f1f77bcf86cd799439011", quantity: "1", pricingMode: "direct", priceA: "1", priceB: "2", priceC: "3" }).expect(400);
    await create({ name: testPrefix(), categoryId, quantity: "1", pricingMode: "direct", priceA: "1", priceB: "2", priceC: "3" }, 0).expect(400);
    await create({ name: testPrefix(), categoryId, quantity: "1", pricingMode: "direct", priceA: "1", priceB: "2", priceC: "3" }, 5).expect(400);
  });

  it("stores calculated prices and supports search, filters, detail, and pagination", async () => {
    const marker = testPrefix();
    const response = await create({
      name: `${marker}_Drill`, description: "searchable tool", categoryId, quantity: "12",
      pricingMode: "discount", basePrice: "100", discountA: "10", discountB: "20", discountC: "30",
    }, 2).expect(201);
    expect(response.body).toMatchObject({ success: true });
    const product = await ProductModel.findById(response.body.data.product._id);
    cleanup.track(ProductModel, product!.toObject(), marker);
    expect(product).toMatchObject({ priceA: 90, priceB: 80, priceC: 70, quantity: 12 });

    await create({
      name: `${marker}_Drill`,
      description: "Duplicate test",
      categoryId,
      quantity: "5",
      pricingMode: "direct",
      priceA: "10",
      priceB: "20",
      priceC: "30",
    }).expect(409);

    const queries = [
      `search=${marker}`,
      `categoryId=${categoryId}`,
      "minPrice=65&maxPrice=95",
      "minQuantity=10",
      "lowStock=true",
      "page=1&limit=1",
    ];
    for (const query of queries) {
      const listed = await request(app).get(`/api/v1/products?${query}`).set(adminAuth).expect(200);
      expect(listed.body).toMatchObject({ success: true });
      expect(listed.body.data.products.length).toBeGreaterThan(0);
    }
    const detail = await request(app).get(`/api/v1/products/${product!.id}`).set(customerAuth).expect(200);
    expect(detail.body.data.product).toMatchObject({ effectivePrice: 70, customerCategory: "C" });
    expect(detail.body.data.product).not.toHaveProperty("priceA");
  });

  it("searches product names by literal prefixes before pagination with filtered totals", async () => {
    const marker = testPrefix();
    const otherCategory = await CategoryModel.create({
      name: `${marker}_other`,
      image: { url: "https://mock.test/category-other.png", publicId: `${marker}_other` },
    });
    cleanup.track(CategoryModel, otherCategory.toObject(), marker);
    const fixtures = [
      { name: `${marker} Plastic`, categoryId, quantity: 30, reservedQuantity: 0, price: 10 },
      { name: `${marker} plastica`, categoryId, quantity: 100, reservedQuantity: 90, price: 30 },
      { name: `${marker} plastic pipe`, categoryId: otherCategory.id, quantity: 100, reservedQuantity: 0, price: 50 },
      { name: `${marker} birla pop`, categoryId, quantity: 100, reservedQuantity: 0, price: 70 },
      { name: `${marker} dr`, categoryId, quantity: 100, reservedQuantity: 0, price: 80 },
      { name: `${marker} yt`, categoryId, quantity: 100, reservedQuantity: 0, price: 90 },
    ];
    const products = await ProductModel.create(
      fixtures.map((fixture, index) => ({
        name: fixture.name,
        description: `${marker} hidden plastic description ${index}`,
        categoryId: fixture.categoryId,
        images: [{ url: `https://mock.test/${index}.png`, publicId: `${marker}_${index}` }],
        quantity: fixture.quantity,
        reservedQuantity: fixture.reservedQuantity,
        pricingMode: "direct",
        priceA: fixture.price,
        priceB: fixture.price,
        priceC: fixture.price,
      })),
    );
    for (const product of products) cleanup.track(ProductModel, product.toObject(), marker);

    const plasticNames = [`${marker} Plastic`, `${marker} plastica`, `${marker} plastic pipe`].sort();
    const cases: Array<{ search: string; expected: string[] }> = [
      { search: "p", expected: [...plasticNames, `${marker} birla pop`].sort() },
      { search: "pl", expected: plasticNames },
      { search: "pla", expected: plasticNames },
      { search: "plas", expected: plasticNames },
      { search: "plast", expected: plasticNames },
      { search: "plasti", expected: plasticNames },
      { search: "plastic", expected: plasticNames },
      { search: "PLAST", expected: plasticNames },
      { search: " plast ", expected: plasticNames },
      { search: "zzzz-no-product-should-match", expected: [] },
    ];
    for (const { search, expected } of cases) {
      const listed = await request(app)
        .get(`/api/v1/products?search=${encodeURIComponent(search)}&page=1&limit=10`)
        .set(adminAuth)
        .expect(200);
      const returnedNames = listed.body.data.products
        .map((product: { name: string }) => product.name)
        .sort();

      expect(returnedNames).toEqual(expected);
      expect(listed.body.meta).toMatchObject({ page: 1, limit: 10, total: expected.length });
    }

    const categoryFiltered = await request(app)
      .get(`/api/v1/products?search=plast&categoryId=${categoryId}&page=1&limit=10`)
      .set(adminAuth)
      .expect(200);
    expect(categoryFiltered.body.data.products.map((product: { name: string }) => product.name).sort())
      .toEqual([`${marker} Plastic`, `${marker} plastica`].sort());
    expect(categoryFiltered.body.meta.total).toBe(2);

    const priceFiltered = await request(app)
      .get("/api/v1/products?search=plast&minPrice=45&maxPrice=65&page=1&limit=10")
      .set(adminAuth)
      .expect(200);
    expect(priceFiltered.body.data.products.map((product: { name: string }) => product.name))
      .toEqual([`${marker} plastic pipe`]);
    expect(priceFiltered.body.meta.total).toBe(1);

    const quantityFiltered = await request(app)
      .get("/api/v1/products?search=plast&minQuantity=50&page=1&limit=10")
      .set(adminAuth)
      .expect(200);
    expect(quantityFiltered.body.data.products.map((product: { name: string }) => product.name))
      .toEqual([`${marker} plastic pipe`]);
    expect(quantityFiltered.body.meta.total).toBe(1);

    const lowStockFiltered = await request(app)
      .get("/api/v1/products?search=plast&lowStock=true&page=1&limit=10")
      .set(adminAuth)
      .expect(200);
    expect(lowStockFiltered.body.data.products.map((product: { name: string }) => product.name))
      .toEqual([`${marker} plastica`]);
    expect(lowStockFiltered.body.meta.total).toBe(1);
  });

  it("updates fields/images and soft deletes without deleting product images", async () => {
    const marker = testPrefix();
    const product = await ProductModel.create({
      name: marker,
      description: "",
      categoryId,
      images: [{ url: "https://mock.test/old.png", publicId: `${marker}_OLD` }],
      quantity: 30,
      pricingMode: "direct",
      priceA: 10,
      priceB: 20,
      priceC: 30,
    });
    cleanup.track(ProductModel, product.toObject(), marker);
    jest.mocked(deleteFile).mockClear();
    const updated = await request(app)
      .put(`/api/v1/products/${product.id}`)
      .set(adminAuth)
      .field("name", `${marker}_UPDATED`)
      .field("quantity", "18")
      .attach("files", image, { filename: "new.webp", contentType: "image/webp" })
      .expect(200);
    expect(updated.body.data.product).toMatchObject({ name: `${marker}_UPDATED`, quantity: 18 });
    expect(deleteFile).toHaveBeenCalledWith(`${marker}_OLD`);

    await request(app).delete(`/api/v1/products/${product.id}`).set(customerAuth).expect(403);
    jest.mocked(deleteFile).mockClear();
    await request(app).delete(`/api/v1/products/${product.id}`).set(adminAuth).expect(200);
    const deleted = await ProductModel.findById(product.id);
    expect(deleted?.isDeleted).toBe(true);
    expect(deleted?.images).toHaveLength(1);
    expect(deleteFile).not.toHaveBeenCalled();
    await request(app).get(`/api/v1/products/${product.id}`).set(adminAuth).expect(404);
  });

  it("covers required fields, file constraints, direct pricing, allowed readers, and deleted-list hiding", async () => {
    await create({ name: testPrefix(), quantity: "1", pricingMode: "direct", priceA: "1", priceB: "2", priceC: "3" }).expect(400);
    await create({ name: testPrefix(), categoryId, pricingMode: "direct", priceA: "1", priceB: "2", priceC: "3" }).expect(400);

    let invalidMime = request(app).post("/api/v1/products").set(adminAuth);
    for (const [key, value] of Object.entries({ name: testPrefix(), categoryId, quantity: "1", pricingMode: "direct", priceA: "1", priceB: "2", priceC: "3" })) invalidMime = invalidMime.field(key, value);
    await invalidMime.attach("files", image, { filename: "bad.txt", contentType: "text/plain" }).expect(400);

    let oversized = request(app).post("/api/v1/products").set(adminAuth);
    for (const [key, value] of Object.entries({ name: testPrefix(), categoryId, quantity: "1", pricingMode: "direct", priceA: "1", priceB: "2", priceC: "3" })) oversized = oversized.field(key, value);
    await oversized.attach("files", Buffer.alloc(2 * 1024 * 1024 + 1), { filename: "large.jpg", contentType: "image/jpeg" }).expect(413);

    const marker = testPrefix();
    const direct = await create({ name: `${marker}_DIRECT`, categoryId, quantity: "25", pricingMode: "direct", priceA: "11", priceB: "22", priceC: "33" }).expect(201);
    const record = await ProductModel.findById(direct.body.data.product._id);
    cleanup.track(ProductModel, record!.toObject(), marker);
    expect(record).toMatchObject({ priceA: 11, priceB: 22, priceC: 33 });
    expect(direct.body).toMatchObject({ success: true });
    expect(direct.body).toHaveProperty("message");
    expect(direct.body).toHaveProperty("data");
    expect(JSON.stringify(direct.body)).not.toMatch(/password|tokenHash|otpHash|apiSecret|resend/i);

    const salesperson = await createTestSalesperson(cleanup);
    const salespersonLogin = await loginTestSalesperson(salesperson).expect(200);
    const salespersonAuth = { Authorization: `Bearer ${salespersonLogin.body.data.tokens.accessToken as string}` };
    for (const auth of [adminAuth, customerAuth, salespersonAuth]) {
      await request(app).get(`/api/v1/products?search=${marker}`).set(auth).expect(200);
      await request(app).get(`/api/v1/products/${record!.id}`).set(auth).expect(200);
    }

    await request(app).put(`/api/v1/products/${record!.id}`).set(customerAuth).send({ name: "NO" }).expect(403);
    await request(app).delete(`/api/v1/products/${record!.id}`).set(adminAuth).expect(200);
    const hidden = await request(app).get(`/api/v1/products?search=${marker}`).set(adminAuth).expect(200);
    expect(hidden.body.data.products).toHaveLength(0);
  });
  it("serializes available inventory for admin list, detail, create, update, and legacy products", async () => {
    const marker = testPrefix();
    const reserved = await ProductModel.create({
      name: `${marker}_RESERVED`,
      description: "reserved inventory contract",
      categoryId,
      images: [{ url: "https://mock.test/reserved.png", publicId: `${marker}_RESERVED_IMG` }],
      quantity: 100,
      reservedQuantity: 30,
      pricingMode: "direct",
      priceA: 10,
      priceB: 20,
      priceC: 30,
    });
    cleanup.track(ProductModel, reserved.toObject(), marker);

    const listed = await request(app).get(`/api/v1/products?search=${marker}_RESERVED`).set(adminAuth).expect(200);
    expect(listed.body.data.products).toHaveLength(1);
    expect(listed.body.data.products[0]).toMatchObject({
      quantity: 100,
      reservedQuantity: 30,
      availableQuantity: 70,
    });

    const adminDetail = await request(app).get(`/api/v1/products/${reserved.id}`).set(adminAuth).expect(200);
    expect(adminDetail.body.data.product).toMatchObject({
      quantity: 100,
      reservedQuantity: 30,
      availableQuantity: 70,
    });

    const updated = await request(app)
      .put(`/api/v1/products/${reserved.id}`)
      .set(adminAuth)
      .send({ quantity: 120 })
      .expect(200);
    expect(updated.body.data.product).toMatchObject({
      quantity: 120,
      reservedQuantity: 30,
      availableQuantity: 90,
    });

    const created = await create({
      name: `${marker}_CREATED`,
      categoryId,
      quantity: "55",
      pricingMode: "direct",
      priceA: "11",
      priceB: "22",
      priceC: "33",
    }).expect(201);
    const createdRecord = await ProductModel.findById(created.body.data.product._id);
    cleanup.track(ProductModel, createdRecord!.toObject(), marker);
    expect(created.body.data.product).toMatchObject({
      quantity: 55,
      reservedQuantity: 0,
      availableQuantity: 55,
    });

    const legacy = await ProductModel.create({
      name: `${marker}_LEGACY`,
      description: "legacy inventory contract",
      categoryId,
      images: [{ url: "https://mock.test/legacy.png", publicId: `${marker}_LEGACY_IMG` }],
      quantity: 44,
      pricingMode: "direct",
      priceA: 10,
      priceB: 20,
      priceC: 30,
    });
    cleanup.track(ProductModel, legacy.toObject(), marker);
    await ProductModel.updateOne({ _id: legacy._id }, { $unset: { reservedQuantity: "" } });

    const legacyDetail = await request(app).get(`/api/v1/products/${legacy.id}`).set(adminAuth).expect(200);
    expect(legacyDetail.body.data.product).toMatchObject({
      quantity: 44,
      reservedQuantity: 0,
      availableQuantity: 44,
    });
  });

  it("filters low stock by available quantity while composing with search, category, and pagination", async () => {
    const marker = testPrefix();
    const productA = await ProductModel.create({
      name: `${marker}_LOW_A`,
      description: "availability low stock composition",
      categoryId,
      images: [{ url: "https://mock.test/low-a.png", publicId: `${marker}_LOW_A_IMG` }],
      quantity: 100,
      reservedQuantity: 90,
      pricingMode: "direct",
      priceA: 10,
      priceB: 20,
      priceC: 30,
    });
    const productB = await ProductModel.create({
      name: `${marker}_LOW_B`,
      description: "availability low stock composition",
      categoryId,
      images: [{ url: "https://mock.test/low-b.png", publicId: `${marker}_LOW_B_IMG` }],
      quantity: 100,
      reservedQuantity: 20,
      pricingMode: "direct",
      priceA: 10,
      priceB: 20,
      priceC: 30,
    });
    cleanup.track(ProductModel, productA.toObject(), marker);
    cleanup.track(ProductModel, productB.toObject(), marker);

    const lowStock = await request(app)
      .get(`/api/v1/products?lowStock=true&search=${marker}_LOW&categoryId=${categoryId}&page=1&limit=1`)
      .set(adminAuth)
      .expect(200);

    expect(lowStock.body.data.products).toHaveLength(1);
    expect(lowStock.body.data.products[0]).toMatchObject({
      _id: productA.id,
      quantity: 100,
      reservedQuantity: 90,
      availableQuantity: 10,
    });
    expect(lowStock.body.data.products[0]._id).not.toBe(productB.id);
    expect(lowStock.body.meta).toMatchObject({ page: 1, limit: 1, total: 1, totalPages: 1 });
  });

  it("returns customer product availability without reserved quantity", async () => {
    const marker = testPrefix();
    const product = await ProductModel.create({
      name: `${marker}_CUSTOMER_VISIBLE`,
      description: "customer availability contract",
      categoryId,
      images: [{ url: "https://mock.test/customer.png", publicId: `${marker}_CUSTOMER_IMG` }],
      quantity: 100,
      reservedQuantity: 30,
      pricingMode: "direct",
      priceA: 10,
      priceB: 20,
      priceC: 30,
    });
    cleanup.track(ProductModel, product.toObject(), marker);

    const listed = await request(app).get(`/api/v1/products?search=${marker}_CUSTOMER_VISIBLE`).set(customerAuth).expect(200);
    expect(listed.body.data.products).toHaveLength(1);
    expect(listed.body.data.products[0]).toMatchObject({ availableQuantity: 70, effectivePrice: 30, customerCategory: "C" });
    expect(listed.body.data.products[0]).not.toHaveProperty("reservedQuantity");

    const detail = await request(app).get(`/api/v1/products/${product.id}`).set(customerAuth).expect(200);
    expect(detail.body.data.product).toMatchObject({ availableQuantity: 70, effectivePrice: 30, customerCategory: "C" });
    expect(detail.body.data.product).not.toHaveProperty("reservedQuantity");
  });});
