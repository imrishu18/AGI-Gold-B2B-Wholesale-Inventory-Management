import request from "supertest";

import { app } from "../../app";
import { createTestAdminAuth, createTestSalesperson, signupTestCustomer } from "../helpers/authHelper";
import { createCleanupRegistry } from "../helpers/cleanup";

describe("Salesperson API integration", () => {
  const cleanup = createCleanupRegistry();
  let adminAuth: { Authorization: string };
  let customerAuth: { Authorization: string };

  beforeAll(async () => {
    adminAuth = await createTestAdminAuth(cleanup);
    const customer = await signupTestCustomer(cleanup);
    customerAuth = { Authorization: `Bearer ${customer.response.body.data.tokens.accessToken as string}` };
  });
  afterAll(async () => cleanup.cleanup());

  it("lists with search/status/pagination and excludes sensitive fields", async () => {
    const pending = await createTestSalesperson(cleanup, "pending");
    await request(app).get("/api/v1/salespersons").set(customerAuth).expect(403);
    const list = await request(app)
      .get(`/api/v1/salespersons?page=1&limit=10&status=pending&search=${encodeURIComponent(pending.marker)}`)
      .set(adminAuth)
      .expect(200);
    expect(list.body).toMatchObject({ success: true, meta: { page: 1, limit: 10 } });
    expect(list.body.data.salespersons).toHaveLength(1);
    expect(list.body.data.salespersons[0]).toMatchObject({ status: "pending", orderCount: 0, latestOrderIds: [] });
    expect(JSON.stringify(list.body.data.salespersons[0])).not.toMatch(/password|tokenHash|otpHash/);
  });

  it("supports pending-to-active approval and active-to-blocked lifecycle including unblock", async () => {
    const fixture = await createTestSalesperson(cleanup, "pending");
    await request(app).put(`/api/v1/salespersons/${fixture.salesperson.id}/approve`).set(customerAuth).expect(403);
    const approved = await request(app)
      .put(`/api/v1/salespersons/${fixture.salesperson.id}/approve`)
      .set(adminAuth)
      .expect(200);
    expect(approved.body.data.salesperson).toMatchObject({ status: "active", isActive: true });
    await request(app).put(`/api/v1/salespersons/${fixture.salesperson.id}/unblock`).set(adminAuth).expect(409);
    await request(app).put(`/api/v1/salespersons/${fixture.salesperson.id}/block`).set(customerAuth).expect(403);
    const blocked = await request(app)
      .put(`/api/v1/salespersons/${fixture.salesperson.id}/block`)
      .set(adminAuth)
      .expect(200);
    expect(blocked.body.data.salesperson).toMatchObject({ status: "blocked", isActive: false });
    const unblocked = await request(app)
      .put(`/api/v1/salespersons/${fixture.salesperson.id}/unblock`)
      .set(adminAuth)
      .expect(200);
    expect(unblocked.body.data.salesperson).toMatchObject({ status: "active", isActive: true });
  });

  it("returns order IDs and safe errors for order detail and invalid IDs", async () => {
    const fixture = await createTestSalesperson(cleanup);
    await request(app).get(`/api/v1/salespersons/${fixture.salesperson.id}/order-ids`).set(customerAuth).expect(403);
    const ids = await request(app)
      .get(`/api/v1/salespersons/${fixture.salesperson.id}/order-ids?page=1&limit=5`)
      .set(adminAuth)
      .expect(200);
    expect(ids.body).toMatchObject({
      success: true,
      data: { orderIds: [], totalOrders: 0 },
      meta: { page: 1, limit: 5 },
    });
    await request(app)
      .get(`/api/v1/salespersons/${fixture.salesperson.id}/orders/TEST_AUTO_MISSING`)
      .set(adminAuth)
      .expect(404);
    await request(app).put("/api/v1/salespersons/not-an-id/approve").set(adminAuth).expect(400);
  });

  it("searches every implemented identity field and returns standard safe responses", async () => {
    const fixture = await createTestSalesperson(cleanup, "pending");
    for (const search of [fixture.marker, fixture.phone, fixture.email]) {
      const response = await request(app)
        .get(`/api/v1/salespersons?page=1&limit=10&search=${encodeURIComponent(search)}`)
        .set(adminAuth)
        .expect(200);
      expect(response.body).toMatchObject({ success: true });
      expect(response.body).toHaveProperty("message");
      expect(response.body).toHaveProperty("data");
      expect(response.body.data.salespersons.some((item: { id: string }) => item.id === fixture.salesperson.id)).toBe(true);
      expect(JSON.stringify(response.body)).not.toMatch(/password|tokenHash|otpHash|apiSecret|resend/i);
    }
  });});
