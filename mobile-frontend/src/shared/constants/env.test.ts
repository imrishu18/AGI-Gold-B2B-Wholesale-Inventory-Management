import { validateEnv } from "./env";

describe("environment validation", () => {
  it("fails in a controlled way when API base URL is missing", () => {
    expect(validateEnv({})).toEqual({ ok: false, message: "API base URL is not configured." });
  });

  it("accepts valid development HTTP URL", () => {
    expect(validateEnv({ EXPO_PUBLIC_API_BASE_URL: "http://localhost:5000", NODE_ENV: "development" })).toEqual({
      ok: true,
      value: { apiBaseUrl: "http://localhost:5000" },
    });
  });

  it("requires HTTPS in production", () => {
    expect(validateEnv({ EXPO_PUBLIC_API_BASE_URL: "http://api.example.test", NODE_ENV: "production" })).toEqual({
      ok: false,
      message: "Production API base URL must use HTTPS.",
    });
  });

  it("rejects API URLs with embedded credentials", () => {
    expect(validateEnv({ EXPO_PUBLIC_API_BASE_URL: "https://user:pass@api.example.test", NODE_ENV: "production" })).toEqual({
      ok: false,
      message: "API base URL must not contain credentials.",
    });
  });
});
