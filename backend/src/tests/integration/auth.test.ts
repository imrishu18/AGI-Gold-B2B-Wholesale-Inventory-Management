import bcrypt from "bcrypt";
import request, { type Response } from "supertest";

import { app } from "../../app";
import { CustomerModel } from "../../models/Customer.model";
import { RefreshTokenModel } from "../../models/RefreshToken.model";
import { SalespersonModel } from "../../models/Salesperson.model";
import { createTestAdmin, loginTestAdmin } from "../helpers/authHelper";
import { createCleanupRegistry } from "../helpers/cleanup";
import { testPanOrGst, testPassword, testPhone, testPrefix } from "../helpers/testData";

const expectSuccess = (response: Response): void => {
  expect(response.body).toEqual(expect.objectContaining({ success: true, message: expect.any(String), data: expect.any(Object) }));
};
const expectError = (response: Response): void => {
  expect(response.body).toEqual(expect.objectContaining({ success: false, message: expect.any(String), errors: expect.any(Array) }));
};
const expectNoSensitiveFields = (value: unknown): void => {
  const serialized = JSON.stringify(value);
  for (const field of ["password", "otpHash", "tokenHash", "apiSecret", "apiKey"]) {
    expect(serialized).not.toContain(`"${field}"`);
  }
};
const productionAdminOrigin = "https://agi-gold-website.vercel.app";

const adminRefreshCookies = (response: Response): string[] => {
  const cookies = response.headers["set-cookie"] as unknown as string[] | undefined;
  if (!cookies) throw new Error("Expected admin refresh cookie");
  return cookies;
};

const expectAdminRefreshCookie = (
  response: Response,
  expected: { crossSite: boolean },
): string[] => {
  const cookies = adminRefreshCookies(response);
  const refreshCookie = cookies.find((cookie) => cookie.startsWith("admin_refresh_token="));
  expect(refreshCookie).toBeDefined();
  expect(refreshCookie).toContain("HttpOnly");
  expect(refreshCookie).toContain("Path=/api/v1/auth");
  if (expected.crossSite) {
    expect(refreshCookie).toContain("SameSite=None");
    expect(refreshCookie).toContain("Secure");
  } else {
    expect(refreshCookie).toContain("SameSite=Lax");
  }
  return cookies;
};

describe("production admin CORS", () => {
  const cleanup = createCleanupRegistry();
  afterAll(async () => cleanup.cleanup());

  it("allows the production Vercel admin origin for credentialed preflight and rejects arbitrary origins", async () => {
    const allowed = await request(app)
      .options("/api/v1/auth/me")
      .set("Origin", productionAdminOrigin)
      .set("Access-Control-Request-Method", "GET")
      .set("Access-Control-Request-Headers", "authorization,x-admin-client")
      .expect(204);

    expect(allowed.headers["access-control-allow-origin"]).toBe(productionAdminOrigin);
    expect(allowed.headers["access-control-allow-credentials"]).toBe("true");
    expect(allowed.headers["access-control-allow-headers"]).toContain("authorization");
    expect(allowed.headers["access-control-allow-headers"]).toContain("x-admin-client");

    const denied = await request(app)
      .options("/api/v1/auth/me")
      .set("Origin", "https://malicious-example.invalid")
      .set("Access-Control-Request-Method", "GET")
      .set("Access-Control-Request-Headers", "authorization,x-admin-client");

    expect(denied.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("allows admin login from the trusted Vercel origin with browser cross-site fetch metadata", async () => {
    const fixture = await createTestAdmin(cleanup);

    const response = await request(app)
      .post("/api/v1/auth/admin/login")
      .set("Origin", productionAdminOrigin)
      .set("Sec-Fetch-Site", "cross-site")
      .set("x-admin-client", "true")
      .send({ loginId: fixture.loginId, password: fixture.password })
      .expect(200);

    expectSuccess(response);
    expect(response.headers["access-control-allow-origin"]).toBe(productionAdminOrigin);
    expect(response.headers["access-control-allow-credentials"]).toBe("true");
    const cookies = expectAdminRefreshCookie(response, { crossSite: true });

    const refresh = await request(app)
      .post("/api/v1/auth/refresh-token")
      .set("Origin", productionAdminOrigin)
      .set("Sec-Fetch-Site", "cross-site")
      .set("x-admin-client", "true")
      .set("Cookie", cookies)
      .send({})
      .expect(200);

    expectSuccess(refresh);
    expect(refresh.body.data.tokens.accessToken).toEqual(expect.any(String));
    expect(refresh.body.data.tokens.refreshToken).toBeUndefined();
    expectAdminRefreshCookie(refresh, { crossSite: true });
  });
});

describe("admin authentication", () => {
  const cleanup = createCleanupRegistry();
  afterAll(async () => cleanup.cleanup());

  it("supports loginId, email and phone login, sets cookies, rejects invalid credentials, and serves /auth/me", async () => {
    const fixture = await createTestAdmin(cleanup);
    let adminCookies: string[] = [];

    for (const identifier of [
      { loginId: fixture.loginId },
      { email: fixture.email },
      { phone: fixture.phone },
    ]) {
      const login = await loginTestAdmin({ ...identifier, password: fixture.password }).expect(200);
      expectSuccess(login);
      expect(login.body.data.user.role).toBe("admin");
      expect(login.body.data.tokens.accessToken).toEqual(expect.any(String));
      expect(login.body.data.tokens.refreshToken).toBeUndefined();
      expectNoSensitiveFields(login.body.data.user);
      adminCookies = expectAdminRefreshCookie(login, { crossSite: false });

      const me = await request(app).get("/api/v1/auth/me")
        .set("Authorization", `Bearer ${login.body.data.tokens.accessToken}`).expect(200);
      expect(me.body.data.user.role).toBe("admin");
      expectNoSensitiveFields(me.body);
    }

    // Admin refresh via cookie
    const refresh = await request(app)
      .post("/api/v1/auth/refresh-token")
      .set("Cookie", adminCookies)
      .set("x-admin-client", "true")
      .send({})
      .expect(200);
    expectSuccess(refresh);
    expect(refresh.body.data.tokens.refreshToken).toBeUndefined();
    expect(refresh.body.data.tokens.accessToken).toEqual(expect.any(String));
    
    const refreshedMe = await request(app)
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${refresh.body.data.tokens.accessToken}`)
      .expect(200);
    expect(refreshedMe.body.data.user.role).toBe("admin");

    const newAdminCookies = expectAdminRefreshCookie(refresh, { crossSite: false });
    
    // Refresh without x-admin-client
    await request(app)
      .post("/api/v1/auth/refresh-token")
      .set("Cookie", newAdminCookies)
      .send({})
      .expect(403);

    // Refresh with mismatched x-admin-client
    await request(app)
      .post("/api/v1/auth/refresh-token")
      .set("Cookie", newAdminCookies)
      .set("x-admin-client", "false")
      .send({})
      .expect(403);

    // Admin logout via cookie
    await request(app)
      .post("/api/v1/auth/logout")
      .set("Cookie", newAdminCookies)
      .set("x-admin-client", "true")
      .send({})
      .expect(200);
    expectError(await request(app)
      .post("/api/v1/auth/refresh-token")
      .set("Cookie", newAdminCookies)
      .set("x-admin-client", "true")
      .send({})
      .expect(401));

    expectError(await loginTestAdmin({ loginId: fixture.loginId, password: "Wrong!123" }).expect(401));
    expectError(await request(app).post("/api/v1/auth/admin/login").set("x-admin-client", "true").send({ password: fixture.password }).expect(400));
    expectError(await loginTestAdmin({ loginId: `${fixture.marker}_missing`, password: fixture.password }).expect(401));

    fixture.admin.isActive = false;
    await fixture.admin.save();
    expectError(await loginTestAdmin({ loginId: fixture.loginId, password: fixture.password }).expect(401));
  });
});

describe("customer authentication and refresh security", () => {
  const cleanup = createCleanupRegistry();
  const marker = testPrefix();
  const email = `${marker.toLowerCase()}@example.test`;
  const phone = testPhone();
  const panOrGst = testPanOrGst();
  let customerId = "";
  let accessToken = "";
  let initialRefreshToken = "";

  cleanup.trackRelated(CustomerModel, { email }, marker);
  afterAll(async () => cleanup.cleanup());

  it("signs up with secure defaults and validates duplicates/input", async () => {
    const signup = await request(app).post("/api/v1/auth/customer/signup").send({
      name: `${marker}_Customer`, email, phone, password: testPassword, panOrGst,
    }).expect(201);
    expectSuccess(signup);
    expect(signup.body.data.user).toEqual(expect.objectContaining({ category: "C", role: "customer", isActive: true }));
    expectNoSensitiveFields(signup.body.data.user);
    accessToken = signup.body.data.tokens.accessToken;
    initialRefreshToken = signup.body.data.tokens.refreshToken;

    const customer = await CustomerModel.findOne({ email }).select("+password");
    if (!customer) throw new Error("Tracked customer fixture missing");
    cleanup.track(CustomerModel, customer.toObject(), marker);
    cleanup.trackRelated(RefreshTokenModel, { userId: customer._id }, marker);
    customerId = customer.id;
    expect(customer.password).not.toBe(testPassword);
    expect(await bcrypt.compare(testPassword, customer.password)).toBe(true);

    for (const body of [
      { name: `${marker}_Duplicate`, email, phone: testPhone(), password: testPassword },
      { name: `${marker}_Duplicate`, email: `${marker.toLowerCase()}_other@example.test`, phone, password: testPassword },
      { name: `${marker}_Duplicate`, email: `${marker.toLowerCase()}_pan@example.test`, phone: testPhone(), password: testPassword, panOrGst },
    ]) expectError(await request(app).post("/api/v1/auth/customer/signup").send(body).expect(409));

    for (const body of [
      { email, phone: testPhone(), password: testPassword },
      { name: marker, email: "bad", phone: testPhone(), password: testPassword },
      { name: marker, email: `${marker}@example.test`, phone: "123", password: testPassword },
      { name: marker, email: `${marker}@example.test`, phone: testPhone(), password: "short" },
    ]) expectError(await request(app).post("/api/v1/auth/customer/signup").send(body).expect(400));
  });

  it("logs in by email/phone, rejects bad credentials, and serves safe /auth/me", async () => {
    for (const identifier of [{ email }, { phone }]) {
      const login = await request(app).post("/api/v1/auth/customer/login").send({ ...identifier, password: testPassword }).expect(200);
      expectSuccess(login);
      expect(login.body.data.tokens.refreshToken).toEqual(expect.any(String));
    }
    expectError(await request(app).post("/api/v1/auth/customer/login").send({ email, password: "Wrong!123" }).expect(401));
    expectError(await request(app).post("/api/v1/auth/customer/login").send({ email: `${marker}@missing.test`, password: testPassword }).expect(401));
    const me = await request(app).get("/api/v1/auth/me").set("Authorization", `Bearer ${accessToken}`).expect(200);
    expect(me.body.data.user.role).toBe("customer");
    expectNoSensitiveFields(me.body);
  });

  it("stores only token hashes, rotates atomically, rejects invalid/expired/revoked tokens, and logs out", async () => {
    const stored = await RefreshTokenModel.findOne({ userId: customerId }).select("+tokenHash");
    expect(stored).toBeTruthy();
    expect(stored?.tokenHash).toEqual(expect.any(String));
    expect(stored?.tokenHash).not.toBe(initialRefreshToken);
    expect(stored).toMatchObject({ userType: "customer", isRevoked: false });
    expect(stored?.expiresAt.getTime()).toBeGreaterThan(Date.now());

    const [first, second] = await Promise.all([
      request(app).post("/api/v1/auth/refresh-token").send({ refreshToken: initialRefreshToken }),
      request(app).post("/api/v1/auth/refresh-token").send({ refreshToken: initialRefreshToken }),
    ]);
    const responses = [first, second];
    expect(responses.map(({ status }) => status).sort()).toEqual([200, 401]);
    const rotated = responses.find(({ status }) => status === 200);
    if (!rotated) throw new Error("Refresh rotation did not return a token");
    expectSuccess(rotated);
    expectError(await request(app).post("/api/v1/auth/refresh-token").send({ refreshToken: "invalid-refresh-token-value-123456" }).expect(401));

    await request(app).post("/api/v1/auth/logout").send({ refreshToken: rotated.body.data.tokens.refreshToken }).expect(200);
    expectError(await request(app).post("/api/v1/auth/refresh-token").send({ refreshToken: rotated.body.data.tokens.refreshToken }).expect(401));

    const login = await request(app).post("/api/v1/auth/customer/login").send({ email, password: testPassword }).expect(200);
    const expiring = await RefreshTokenModel.findOne({ userId: customerId, isRevoked: false }).sort({ createdAt: -1 });
    if (!expiring) throw new Error("Expiring refresh fixture missing");
    expiring.expiresAt = new Date(Date.now() - 1000);
    await expiring.save();
    expectError(await request(app).post("/api/v1/auth/refresh-token").send({ refreshToken: login.body.data.tokens.refreshToken }).expect(401));
  });
});

describe("salesperson authentication lifecycle", () => {
  const cleanup = createCleanupRegistry();
  const marker = testPrefix();
  const email = `${marker.toLowerCase()}@example.test`;
  const phone = testPhone();
  cleanup.trackRelated(SalespersonModel, { email }, marker);
  afterAll(async () => cleanup.cleanup());

  it("signs up pending, requires admin approval, supports active login/me, and blocks access after blocking", async () => {
    const signup = await request(app).post("/api/v1/auth/salesperson/signup").send({ name: `${marker}_Salesperson`, email, phone, password: testPassword }).expect(201);
    expect(signup.body.data.user).toEqual(expect.objectContaining({ role: "salesperson", status: "pending" }));
    expectNoSensitiveFields(signup.body);
    const salesperson = await SalespersonModel.findOne({ email }).select("+password");
    if (!salesperson) throw new Error("Tracked salesperson fixture missing");
    cleanup.track(SalespersonModel, salesperson.toObject(), marker);
    cleanup.trackRelated(RefreshTokenModel, { userId: salesperson._id }, marker);
    expect(await bcrypt.compare(testPassword, salesperson.password)).toBe(true);
    expectError(await request(app).post("/api/v1/auth/salesperson/login").send({ email, password: testPassword }).expect(403));

    const admin = await createTestAdmin(cleanup);
    const adminLogin = await loginTestAdmin({ loginId: admin.loginId, password: admin.password }).expect(200);
    const adminAuth = { Authorization: `Bearer ${adminLogin.body.data.tokens.accessToken}` };
    await request(app).put(`/api/v1/salespersons/${salesperson.id}/approve`).set(adminAuth).expect(200);

    const activeLogin = await request(app).post("/api/v1/auth/salesperson/login").send({ email, password: testPassword }).expect(200);
    const salespersonAuth = { Authorization: `Bearer ${activeLogin.body.data.tokens.accessToken}` };
    const me = await request(app).get("/api/v1/auth/me").set(salespersonAuth).expect(200);
    expect(me.body.data.user).toEqual(expect.objectContaining({ role: "salesperson", status: "active" }));

    await SalespersonModel.updateOne({ _id: salesperson._id }, { $set: { status: "pending" } });
    expectError(await request(app).get("/api/v1/auth/me").set(salespersonAuth).expect(403));
    await SalespersonModel.updateOne({ _id: salesperson._id }, { $set: { status: "active" } });

    expectError(await request(app).put(`/api/v1/salespersons/${salesperson.id}/block`).set(salespersonAuth).expect(403));
    await request(app).put(`/api/v1/salespersons/${salesperson.id}/block`).set(adminAuth).expect(200);
    expectError(await request(app).post("/api/v1/auth/salesperson/login").send({ email, password: testPassword }).expect(403));
    expectError(await request(app).get("/api/v1/auth/me").set(salespersonAuth).expect(403));
  }, 30000);
});

describe("admin change email", () => {
  const cleanup = createCleanupRegistry();
  const marker = testPrefix();
  
  afterAll(async () => cleanup.cleanup());

  it("requires authentication, validates password and email, generates OTP, and successfully changes email", async () => {
    const fixture = await createTestAdmin(cleanup);
    const login = await loginTestAdmin({ loginId: fixture.loginId, password: fixture.password }).expect(200);
    const accessToken = login.body.data.tokens.accessToken;
    const authHeader = { Authorization: `Bearer ${accessToken}` };
    const newEmail = `${marker}_new@example.test`;

    // Unauthenticated request
    await request(app).post("/api/v1/auth/admin/change-email/request").send({ currentPassword: fixture.password, newEmail }).expect(401);

    // Invalid password
    await request(app).post("/api/v1/auth/admin/change-email/request").set(authHeader).send({ currentPassword: "wrong", newEmail }).expect(401);

    // Invalid new email (same as old)
    await request(app).post("/api/v1/auth/admin/change-email/request").set(authHeader).send({ currentPassword: fixture.password, newEmail: fixture.email }).expect(400);

    // Customer trying to access admin endpoint
    const customer = await request(app).post("/api/v1/auth/customer/signup").send({
      name: `${marker}_C`, email: `${marker}_c@example.test`, phone: testPhone(), password: testPassword
    }).expect(201);
    await request(app).post("/api/v1/auth/admin/change-email/request").set({ Authorization: `Bearer ${customer.body.data.tokens.accessToken}` }).send({ currentPassword: testPassword, newEmail }).expect(403);

    // The email service is globally mocked in setupMocks.ts to return undefined (success).
    // So the request should succeed and return 200.
    const res = await request(app).post("/api/v1/auth/admin/change-email/request").set(authHeader).send({ currentPassword: fixture.password, newEmail }).expect(200);
    expectSuccess(res);
    expect(res.body.message).toContain("Verification code sent");
    
    // We can also verify the verification works since the mock generates OTP 123456
    const verifyRes = await request(app).post("/api/v1/auth/admin/change-email/verify").set(authHeader).send({ otp: "123456" }).expect(200);
    expectSuccess(verifyRes);
    
    // We should be logged out (cleared cookies)
    const cookies = verifyRes.headers["set-cookie"] as unknown as string[];
    expect(cookies).toBeDefined();
    expect(cookies.some((c) => c.startsWith("admin_refresh_token=") && (c.includes("Max-Age=0") || c.includes("max-age=0") || c.includes("1970")))).toBe(true);
  });
});
