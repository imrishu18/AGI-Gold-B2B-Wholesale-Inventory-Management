import jwt from "jsonwebtoken";
import request from "supertest";

import { app } from "../../app";
import { PasswordOTPModel } from "../../models/PasswordOTP.model";
import { RefreshTokenModel } from "../../models/RefreshToken.model";
import { sendPasswordResetOtpEmail } from "../../services/email.service";
import { AppError } from "../../utils/appError";
import { hashOtp } from "../../utils/hash";
import { createTestAdmin, createTestSalesperson, signupTestCustomer } from "../helpers/authHelper";
import { createCleanupRegistry } from "../helpers/cleanup";
import { testPanOrGst, testPassword, testPrefix } from "../helpers/testData";

const mockedEmail = jest.mocked(sendPasswordResetOtpEmail);
const newPassword = "TEST_AUTO_NewStrong!456";

describe("forgot-password OTP and reset security", () => {
  const cleanup = createCleanupRegistry();
  beforeEach(() => {
    mockedEmail.mockClear();
    mockedEmail.mockResolvedValue(undefined);
  });
  afterAll(async () => cleanup.cleanup());

  it("uses hashed OTP, mocked email, cooldown, reset-purpose token, password update and token revocation", async () => {
    const fixture = await signupTestCustomer(cleanup, { panOrGst: testPanOrGst() });
    cleanup.trackRelated(PasswordOTPModel, { email: fixture.email }, fixture.marker);
    const originalRefreshToken = fixture.response.body.data.tokens.refreshToken as string;

    const send = await request(app).post("/api/v1/auth/forgot-password/send-otp")
      .send({ email: fixture.email, role: "customer" }).expect(200);
    expect(send.body).toEqual(expect.objectContaining({ success: true, message: expect.any(String), data: expect.any(Object) }));
    expect(JSON.stringify(send.body)).not.toContain("123456");
    expect(mockedEmail).toHaveBeenCalledWith(fixture.email, "123456");

    const otpRecord = await PasswordOTPModel.findOne({ email: fixture.email }).select("+otpHash");
    if (!otpRecord) throw new Error("OTP fixture missing");
    expect(otpRecord.otpHash).not.toBe("123456");
    expect(JSON.stringify(otpRecord.toObject())).not.toContain('"otp":"123456"');

    await request(app).post("/api/v1/auth/forgot-password/send-otp")
      .send({ email: fixture.email, role: "customer" }).expect(429);
    await request(app).post("/api/v1/auth/forgot-password/verify-otp")
      .send({ email: fixture.email, role: "customer", otp: "000000" }).expect(400);
    expect((await PasswordOTPModel.findById(otpRecord._id))?.attempts).toBe(1);

    const verified = await request(app).post("/api/v1/auth/forgot-password/verify-otp")
      .send({ email: fixture.email, role: "customer", otp: "123456" }).expect(200);
    const resetToken = verified.body.data.resetToken as string;
    const decoded = jwt.decode(resetToken);
    expect(decoded).toEqual(expect.objectContaining({ purpose: "password_reset", role: "customer" }));

    await request(app).post("/api/v1/auth/forgot-password/reset-password")
      .send({ resetToken, newPassword }).expect(200);
    expect(await PasswordOTPModel.exists({ email: fixture.email })).toBeNull();
    await request(app).post("/api/v1/auth/customer/login")
      .send({ email: fixture.email, password: testPassword }).expect(401);
    await request(app).post("/api/v1/auth/customer/login")
      .send({ email: fixture.email, password: newPassword }).expect(200);
    await request(app).post("/api/v1/auth/refresh-token")
      .send({ refreshToken: originalRefreshToken }).expect(401);
    await request(app).post("/api/v1/auth/forgot-password/verify-otp")
      .send({ email: fixture.email, role: "customer", otp: "123456" }).expect(400);
  }, 30000);

  it("rejects unknown email, expired OTP, and maximum attempts", async () => {
    const marker = testPrefix();
    const unknownEmail = `${marker.toLowerCase()}@example.test`;
    await request(app).post("/api/v1/auth/forgot-password/send-otp")
      .send({ email: unknownEmail, role: "customer" }).expect(200);

    for (const scenario of [
      { suffix: "expired", expiresAt: new Date(Date.now() - 1000), attempts: 0, expected: 400 },
      { suffix: "attempts", expiresAt: new Date(Date.now() + 60_000), attempts: 5, expected: 429 },
    ]) {
      const email = `${marker.toLowerCase()}_${scenario.suffix}@example.test`;
      const record = await PasswordOTPModel.create({
        email, role: "customer", otpHash: await hashOtp("123456"),
        expiresAt: scenario.expiresAt, attempts: scenario.attempts,
      });
      cleanup.track(PasswordOTPModel, { ...record.toObject(), marker }, marker);
      await request(app).post("/api/v1/auth/forgot-password/verify-otp")
        .send({ email, role: "customer", otp: "123456" }).expect(scenario.expected);
    }
  });
  it("sends mocked OTP email for active admin and salesperson accounts", async () => {
    const admin = await createTestAdmin(cleanup);
    const salesperson = await createTestSalesperson(cleanup, "active");
    for (const account of [
      { email: admin.email, role: "admin", marker: admin.marker },
      { email: salesperson.email, role: "salesperson", marker: salesperson.marker },
    ]) {
      cleanup.trackRelated(PasswordOTPModel, { email: account.email }, account.marker);
      const response = await request(app).post("/api/v1/auth/forgot-password/send-otp")
        .send({ email: account.email, role: account.role }).expect(200);
      expect(JSON.stringify(response.body)).not.toContain("123456");
      expect(await PasswordOTPModel.exists({ email: account.email, role: account.role })).toBeTruthy();
      expect(mockedEmail).toHaveBeenCalledWith(account.email, "123456");
    }
  });

  it("keeps successful salesperson OTPs, removes failed-send OTPs, and preserves enumeration safety", async () => {
    const customer = await signupTestCustomer(cleanup, { panOrGst: testPanOrGst() });
    const salesperson = await createTestSalesperson(cleanup, "active");
    cleanup.trackRelated(PasswordOTPModel, { email: customer.email }, customer.marker);
    cleanup.trackRelated(PasswordOTPModel, { email: salesperson.email }, salesperson.marker);

    await request(app).post("/api/v1/auth/forgot-password/send-otp")
      .send({ email: salesperson.email, role: "salesperson" }).expect(200);
    expect(mockedEmail).toHaveBeenLastCalledWith(salesperson.email, "123456");
    expect(await PasswordOTPModel.exists({ email: salesperson.email, role: "salesperson" })).toBeTruthy();

    await request(app).post("/api/v1/auth/forgot-password/send-otp")
      .send({ email: customer.email, role: "customer" }).expect(200);
    expect(mockedEmail).toHaveBeenLastCalledWith(customer.email, "123456");
    expect(await PasswordOTPModel.exists({ email: customer.email, role: "customer" })).toBeTruthy();

    const failingSalesperson = await createTestSalesperson(cleanup, "active");
    cleanup.trackRelated(PasswordOTPModel, { email: failingSalesperson.email }, failingSalesperson.marker);
    mockedEmail.mockRejectedValueOnce(new AppError("Unable to send password reset email", 502));
    await request(app).post("/api/v1/auth/forgot-password/send-otp")
      .send({ email: failingSalesperson.email, role: "salesperson" }).expect(502);
    expect(mockedEmail).toHaveBeenLastCalledWith(failingSalesperson.email, "123456");
    expect(await PasswordOTPModel.exists({ email: failingSalesperson.email, role: "salesperson" })).toBeNull();

    const unknownEmail = `${testPrefix().toLowerCase()}_unknown@example.test`;
    mockedEmail.mockClear();
    await request(app).post("/api/v1/auth/forgot-password/send-otp")
      .send({ email: unknownEmail, role: "salesperson" }).expect(200);
    expect(mockedEmail).not.toHaveBeenCalled();
    expect(await PasswordOTPModel.exists({ email: unknownEmail, role: "salesperson" })).toBeNull();
  }, 30000);
});

describe("sensitive auth endpoint rate limits", () => {
  afterEach(() => {
    delete process.env.ENABLE_AUTH_RATE_LIMIT_TESTS;
  });

  it("limits abusive login attempts independently of the global API limiter", async () => {
    process.env.ENABLE_AUTH_RATE_LIMIT_TESTS = "true";
    const marker = testPrefix().toLowerCase();
    const loginPayload = { email: `${marker}@missing.example.test`, password: testPassword };

    for (let attempt = 0; attempt < 20; attempt += 1) {
      await request(app).post("/api/v1/auth/customer/login").send(loginPayload).expect(401);
    }

    const limited = await request(app).post("/api/v1/auth/customer/login").send(loginPayload).expect(429);
    expect(limited.body.message).toBe("Too many authentication attempts; please try again later");
  });

  it("limits abusive forgot-password OTP send attempts while preserving enumeration-safe responses", async () => {
    process.env.ENABLE_AUTH_RATE_LIMIT_TESTS = "true";
    const marker = testPrefix().toLowerCase();
    const otpPayload = { email: `${marker}@missing.example.test`, role: "customer" };

    for (let attempt = 0; attempt < 5; attempt += 1) {
      await request(app).post("/api/v1/auth/forgot-password/send-otp").send(otpPayload).expect(200);
    }

    const limited = await request(app).post("/api/v1/auth/forgot-password/send-otp").send(otpPayload).expect(429);
    expect(limited.body.message).toBe("Too many authentication attempts; please try again later");
  });
});

