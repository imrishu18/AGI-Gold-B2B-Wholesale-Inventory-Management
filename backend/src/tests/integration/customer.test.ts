import request from "supertest";

import { app } from "../../app";
import { CustomerModel } from "../../models/Customer.model";
import { SalespersonModel } from "../../models/Salesperson.model";
import { deleteFile } from "../../services/cloudinary.service";
import {
  createTestAdminAuth,
  createTestSalesperson,
  loginTestSalesperson,
  signupTestCustomer,
} from "../helpers/authHelper";
import { createCleanupRegistry } from "../helpers/cleanup";
import { testPanOrGst, testPrefix } from "../helpers/testData";

describe("Customer API integration", () => {
  const cleanup = createCleanupRegistry();
  let adminAuth: { Authorization: string };
  let customerAuth: { Authorization: string };
  let customerId: string;
  let activeSalespersonAuth: { Authorization: string };

  beforeAll(async () => {
    adminAuth = await createTestAdminAuth(cleanup);
    const customer = await signupTestCustomer(cleanup);
    customerAuth = { Authorization: `Bearer ${customer.response.body.data.tokens.accessToken as string}` };
    customerId = customer.customer.id;
    const salesperson = await createTestSalesperson(cleanup);
    const login = await loginTestSalesperson(salesperson).expect(200);
    activeSalespersonAuth = { Authorization: `Bearer ${login.body.data.tokens.accessToken as string}` };
  });
  afterAll(async () => cleanup.cleanup());

  it("limits admin listing/detail/category operations and excludes sensitive fields", async () => {
    await request(app).get("/api/v1/customers").set(customerAuth).expect(403);
    const list = await request(app)
      .get("/api/v1/customers?page=1&limit=10&category=C&search=TEST_AUTO_")
      .set(adminAuth)
      .expect(200);
    expect(list.body).toMatchObject({ success: true, meta: { page: 1, limit: 10 } });
    const record = list.body.data.customers.find((item: { id: string }) => item.id === customerId);
    expect(record).toBeDefined();
    expect(JSON.stringify(record)).not.toMatch(/password|tokenHash|otpHash/);

    const detail = await request(app).get(`/api/v1/customers/${customerId}`).set(adminAuth).expect(200);
    expect(detail.body.data.customer.id).toBe(customerId);
    await request(app).get(`/api/v1/customers/${customerId}`).set(customerAuth).expect(403);
    await request(app).put(`/api/v1/customers/${customerId}/category`).set(customerAuth).send({ category: "A" }).expect(403);
    const changed = await request(app)
      .put(`/api/v1/customers/${customerId}/category`)
      .set(adminAuth)
      .send({ category: "A" })
      .expect(200);
    expect(changed.body.data.customer.category).toBe("A");
  });

  it("allows only active salesperson customer search", async () => {
    const found = await request(app).get("/api/v1/customers/search?search=TEST_AUTO_").set(activeSalespersonAuth).expect(200);
    expect(found.body).toMatchObject({ success: true, meta: { page: 1, limit: 10, total: expect.any(Number), totalPages: expect.any(Number) } });

    for (const status of ["pending", "blocked"] as const) {
      const fixture = await createTestSalesperson(cleanup, status);
      const token = await loginTestSalesperson(fixture);
      expect(token.status).toBe(403);
    }
    await request(app).get("/api/v1/customers/search").set(customerAuth).expect(403);
  });

  it("paginates active salesperson customer search across the complete eligible set", async () => {
    const fixtures = await Promise.all(Array.from({ length: 12 }, () => signupTestCustomer(cleanup)));
    const inactive = await signupTestCustomer(cleanup);
    await CustomerModel.findByIdAndUpdate(inactive.customer.id, { isActive: false });

    const firstPage = await request(app)
      .get("/api/v1/customers/search?page=1&limit=5&search=TEST_AUTO_")
      .set(activeSalespersonAuth)
      .expect(200);
    const secondPage = await request(app)
      .get("/api/v1/customers/search?page=2&limit=5&search=TEST_AUTO_")
      .set(activeSalespersonAuth)
      .expect(200);

    expect(firstPage.body.meta).toMatchObject({ page: 1, limit: 5 });
    expect(firstPage.body.meta.total).toBeGreaterThanOrEqual(fixtures.length);
    expect(firstPage.body.data.customers).toHaveLength(5);
    expect(secondPage.body.data.customers).toHaveLength(5);
    const firstIds = firstPage.body.data.customers.map((customer: { id: string }) => customer.id);
    const secondIds = secondPage.body.data.customers.map((customer: { id: string }) => customer.id);
    expect(new Set([...firstIds, ...secondIds]).size).toBe(10);
    expect(firstIds).not.toEqual(expect.arrayContaining(secondIds));
    expect(firstIds.concat(secondIds)).not.toContain(inactive.customer.id);
  });

  it("gets and updates own profile with mocked file replacement while restricting other fields", async () => {
    const mine = await request(app).get("/api/v1/customers/me").set(customerAuth).expect(200);
    expect(mine.body.data.customer.id).toBe(customerId);

    const marker = testPrefix();
    await CustomerModel.findByIdAndUpdate(customerId, {
      profilePic: { url: "https://mock.test/old.png", publicId: `${marker}_OLD_PROFILE` },
      document: { url: "https://mock.test/old.pdf", publicId: `${marker}_OLD_DOCUMENT` },
    });
    jest.mocked(deleteFile).mockClear();
    const updated = await request(app)
      .put("/api/v1/customers/me")
      .set(customerAuth)
      .field("name", `${marker}_UPDATED`)
      .field("panOrGst", testPanOrGst())
      .field("phone", "7999999999")
      .field("email", "restricted@example.test")
      .field("category", "B")
      .attach("profilePic", Buffer.from("profile"), { filename: "profile.jpg", contentType: "image/jpeg" })
      .attach("document", Buffer.from("document"), { filename: "document.pdf", contentType: "application/pdf" })
      .expect(200);
    expect(updated.body.data.customer.name).toBe(`${marker}_UPDATED`);
    expect(updated.body.data.customer.phone).not.toBe("7999999999");
    expect(updated.body.data.customer.email).toBe(mine.body.data.customer.email);
    expect(updated.body.data.customer.category).toBe("A");
    expect(updated.body.data.customer.profilePic.url).toContain("mock.cloudinary.test");
    expect(deleteFile).toHaveBeenCalledWith(`${marker}_OLD_PROFILE`);
    expect(deleteFile).toHaveBeenCalledWith(`${marker}_OLD_DOCUMENT`);
  });

  it("searches admin lists by implemented fields and rejects pending or blocked salesperson tokens", async () => {
    const fixture = await signupTestCustomer(cleanup);
    const searches = [fixture.marker, fixture.phone, fixture.email];
    for (const search of searches) {
      const response = await request(app)
        .get(`/api/v1/customers?page=1&limit=10&search=${encodeURIComponent(search)}`)
        .set(adminAuth)
        .expect(200);
      expect(response.body.data.customers.some((item: { id: string }) => item.id === fixture.customer.id)).toBe(true);
    }

    for (const status of ["pending", "blocked"] as const) {
      const salesperson = await createTestSalesperson(cleanup, "active");
      const login = await loginTestSalesperson(salesperson).expect(200);
      const auth = { Authorization: `Bearer ${login.body.data.tokens.accessToken as string}` };
      await SalespersonModel.findByIdAndUpdate(salesperson.salesperson.id, {
        status,
        isActive: status !== "blocked",
      });
      await request(app).get("/api/v1/customers/search").set(auth).expect(403);
    }
  });});
