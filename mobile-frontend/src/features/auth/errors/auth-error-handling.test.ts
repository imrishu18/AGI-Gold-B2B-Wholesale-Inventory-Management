import type { NormalizedError } from "@/shared/api";

import { authErrorMessage, authFieldErrors, classifyAuthError } from "./auth-error-handling";

function normalizedError(overrides: Partial<NormalizedError>): NormalizedError {
  return {
    kind: "unknown",
    message: "Request failed",
    fieldErrors: [],
    retryable: false,
    ...overrides,
  };
}

describe("auth error category mapping", () => {
  it("maps backend and transport failures to stable auth categories", () => {
    expect(classifyAuthError(normalizedError({ kind: "validation" }))).toBe("VALIDATION_ERROR");
    expect(classifyAuthError(normalizedError({ kind: "authentication" }), "customerLogin")).toBe("INVALID_CREDENTIALS");
    expect(classifyAuthError(normalizedError({ kind: "conflict" }), "customerSignup")).toBe("DUPLICATE_ACCOUNT");
    expect(classifyAuthError(normalizedError({ kind: "rate_limit" }))).toBe("RATE_LIMITED");
    expect(classifyAuthError(normalizedError({ kind: "network" }))).toBe("NETWORK_UNAVAILABLE");
    expect(classifyAuthError(normalizedError({ kind: "timeout" }))).toBe("REQUEST_TIMEOUT");
    expect(classifyAuthError(normalizedError({ kind: "external_service" }))).toBe("SERVICE_UNAVAILABLE");
    expect(classifyAuthError(normalizedError({ kind: "server" }))).toBe("SERVICE_UNAVAILABLE");
    expect(classifyAuthError(normalizedError({ kind: "unknown" }))).toBe("UNKNOWN_ERROR");
  });

  it("distinguishes pending and blocked salespersons without treating every 403 as blocked", () => {
    expect(classifyAuthError(normalizedError({ kind: "authorization", message: "Salesperson account is pending approval" }), "salespersonLogin")).toBe("SALESPERSON_PENDING_INFORMATION");
    expect(classifyAuthError(normalizedError({ kind: "authorization", message: "Salesperson account is inactive" }), "salespersonLogin")).toBe("SALESPERSON_BLOCKED");
    expect(classifyAuthError(normalizedError({ kind: "authorization", message: "Salesperson authorization failed" }), "salespersonLogin")).toBe("INVALID_CREDENTIALS");
  });

  it("returns safe surface-specific messages", () => {
    expect(authErrorMessage(normalizedError({ kind: "authentication" }), "customerLogin")).toBe("Invalid email, phone or password.");
    expect(authErrorMessage(normalizedError({ kind: "conflict" }), "customerSignup")).toBe("A customer with this phone, email or PAN/GST already exists.");
    expect(authErrorMessage(normalizedError({ kind: "conflict" }), "salespersonSignup")).toBe("A salesperson with this phone or email already exists.");
    expect(authErrorMessage(normalizedError({ kind: "external_service" }), "forgotPassword")).toBe("Password reset is temporarily unavailable. Please try again later.");
    expect(authErrorMessage(normalizedError({ kind: "rate_limit" }), "otpVerification")).toBe("Maximum OTP attempts exceeded. Please request a new code.");
    expect(authErrorMessage(normalizedError({ kind: "authentication" }), "resetPassword")).toBe("This password reset link is invalid or expired.");
  });

  it("maps backend field paths through screen-specific aliases", () => {
    const error = normalizedError({
      kind: "validation",
      message: "Please check the highlighted fields.",
      fieldErrors: [
        { path: "body.email", message: "Email is invalid" },
        { path: "body.newPassword", message: "Password is too weak" },
      ],
    });

    expect(authFieldErrors(error, ["identifier", "password"] as const, { email: "identifier", newPassword: "password" })).toEqual({
      identifier: "Email is invalid",
      password: "Password is too weak",
    });
  });

  it("does not echo sensitive values from normalized errors in generic failure messages", () => {
    const message = authErrorMessage(normalizedError({ kind: "server", message: "token secret-token password Password123" }), "customerLogin");

    expect(message).toBe("Login is temporarily unavailable. Please try again later.");
    expect(message).not.toContain("secret-token");
    expect(message).not.toContain("Password123");
  });
});
