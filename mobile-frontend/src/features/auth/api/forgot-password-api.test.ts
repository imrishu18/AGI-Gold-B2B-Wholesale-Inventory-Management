import { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from "axios";

import { createApiClient, type NormalizedError } from "@/shared/api";

import { resetForgottenPassword, sendForgotPasswordOtp, verifyForgotPasswordOtp } from "./forgot-password-api";

const appEnv = { apiBaseUrl: "https://api.example.test" };
const resetSessionAuth = { skipAuthHeader: true, skipAuthRefresh: true, retryOnUnauthorized: false };

function successEnvelope(message = "Password reset code sent successfully", data: unknown = {}) {
  return { success: true, message, data };
}

function requestData(config: InternalAxiosRequestConfig) {
  return typeof config.data === "string" ? JSON.parse(config.data) : config.data;
}

function apiError(status: number, message: string, errors: NormalizedError["fieldErrors"] = []) {
  return new AxiosError("Request failed", undefined, undefined, undefined, {
    data: { success: false, message, errors },
    status,
    statusText: "Error",
    headers: {},
    config: { headers: new AxiosHeaders() } as InternalAxiosRequestConfig,
  });
}

describe("forgot password reset API", () => {
  it("posts customer reset OTP payload without auth refresh behavior", async () => {
    const apiClient = createApiClient({ appEnv });
    const calls: InternalAxiosRequestConfig[] = [];
    apiClient.raw.defaults.adapter = async (config) => {
      calls.push(config);
      return { data: successEnvelope(), status: 200, statusText: "OK", headers: {}, config };
    };

    const result = await sendForgotPasswordOtp(apiClient, { email: "customer@example.test", role: "customer" });

    expect(result).toEqual({ message: "Password reset code sent successfully" });
    expect(calls[0]?.url).toBe("/auth/forgot-password/send-otp");
    expect(requestData(calls[0] as InternalAxiosRequestConfig)).toEqual({ email: "customer@example.test", role: "customer" });
    expect((calls[0] as InternalAxiosRequestConfig & { sessionAuth?: unknown }).sessionAuth).toEqual(resetSessionAuth);
  });

  it("posts salesperson reset OTP payload", async () => {
    const apiClient = createApiClient({ appEnv });
    const calls: InternalAxiosRequestConfig[] = [];
    apiClient.raw.defaults.adapter = async (config) => {
      calls.push(config);
      return { data: successEnvelope(), status: 200, statusText: "OK", headers: {}, config };
    };

    await sendForgotPasswordOtp(apiClient, { email: "sales@example.test", role: "salesperson" });

    expect(requestData(calls[0] as InternalAxiosRequestConfig)).toEqual({ email: "sales@example.test", role: "salesperson" });
  });

  it("posts OTP verification payload and parses the reset token", async () => {
    const apiClient = createApiClient({ appEnv });
    const calls: InternalAxiosRequestConfig[] = [];
    apiClient.raw.defaults.adapter = async (config) => {
      calls.push(config);
      return { data: successEnvelope("Password reset code verified", { resetToken: "reset-token" }), status: 200, statusText: "OK", headers: {}, config };
    };

    const result = await verifyForgotPasswordOtp(apiClient, { email: "sales@example.test", role: "salesperson", otp: "123456" });

    expect(result).toEqual({ message: "Password reset code verified", resetToken: "reset-token" });
    expect(calls[0]?.url).toBe("/auth/forgot-password/verify-otp");
    expect(requestData(calls[0] as InternalAxiosRequestConfig)).toEqual({ email: "sales@example.test", role: "salesperson", otp: "123456" });
    expect((calls[0] as InternalAxiosRequestConfig & { sessionAuth?: unknown }).sessionAuth).toEqual(resetSessionAuth);
  });

  it("posts reset payload without confirmPassword or auth refresh behavior", async () => {
    const apiClient = createApiClient({ appEnv });
    const calls: InternalAxiosRequestConfig[] = [];
    apiClient.raw.defaults.adapter = async (config) => {
      calls.push(config);
      return { data: successEnvelope("Password reset successful", {}), status: 200, statusText: "OK", headers: {}, config };
    };

    const result = await resetForgottenPassword(apiClient, { resetToken: "reset-token", newPassword: "newPassword123" });

    expect(result).toEqual({ message: "Password reset successful" });
    expect(calls[0]?.url).toBe("/auth/forgot-password/reset-password");
    expect(requestData(calls[0] as InternalAxiosRequestConfig)).toEqual({ resetToken: "reset-token", newPassword: "newPassword123" });
    expect(requestData(calls[0] as InternalAxiosRequestConfig)).not.toHaveProperty("confirmPassword");
    expect((calls[0] as InternalAxiosRequestConfig & { sessionAuth?: unknown }).sessionAuth).toEqual(resetSessionAuth);
  });

  it("normalizes malformed success responses", async () => {
    const apiClient = createApiClient({ appEnv });
    apiClient.raw.defaults.adapter = async (config) => ({ data: { success: true, message: "ok" }, status: 200, statusText: "OK", headers: {}, config });

    await expect(sendForgotPasswordOtp(apiClient, { email: "customer@example.test", role: "customer" })).rejects.toMatchObject({ kind: "unknown" } satisfies Partial<NormalizedError>);
    await expect(verifyForgotPasswordOtp(apiClient, { email: "customer@example.test", role: "customer", otp: "123456" })).rejects.toMatchObject({ kind: "unknown" } satisfies Partial<NormalizedError>);
    await expect(resetForgottenPassword(apiClient, { resetToken: "reset-token", newPassword: "newPassword123" })).rejects.toMatchObject({ kind: "unknown" } satisfies Partial<NormalizedError>);
  });

  it("normalizes backend validation and rate-limit errors", async () => {
    const apiClient = createApiClient({ appEnv });
    apiClient.raw.defaults.adapter = async () => {
      throw apiError(429, "Please wait before requesting another password reset code", [{ path: "email", message: "Email is invalid" }]);
    };

    await expect(sendForgotPasswordOtp(apiClient, { email: "customer@example.test", role: "customer" })).rejects.toMatchObject({
      kind: "rate_limit",
      status: 429,
      message: "Please wait before requesting another password reset code",
      fieldErrors: [{ path: "email", message: "Email is invalid" }],
    } satisfies Partial<NormalizedError>);
  });

  it("normalizes OTP and reset-token backend errors", async () => {
    const apiClient = createApiClient({ appEnv });
    apiClient.raw.defaults.adapter = async () => {
      throw apiError(400, "Invalid password reset code");
    };
    await expect(verifyForgotPasswordOtp(apiClient, { email: "customer@example.test", role: "customer", otp: "123456" })).rejects.toMatchObject({
      kind: "validation",
      status: 400,
      message: "Invalid password reset code",
    } satisfies Partial<NormalizedError>);

    apiClient.raw.defaults.adapter = async () => {
      throw apiError(401, "Invalid or expired password reset token");
    };
    await expect(resetForgottenPassword(apiClient, { resetToken: "bad-token", newPassword: "newPassword123" })).rejects.toMatchObject({
      kind: "authentication",
      status: 401,
      message: "Invalid or expired password reset token",
    } satisfies Partial<NormalizedError>);
  });
});
