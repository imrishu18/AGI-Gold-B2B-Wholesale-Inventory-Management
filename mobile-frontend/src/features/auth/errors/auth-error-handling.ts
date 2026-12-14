import type { NormalizedError, ValidationErrorItem } from "@/shared/api";

export type AuthErrorCategory =
  | "VALIDATION_ERROR"
  | "INVALID_CREDENTIALS"
  | "DUPLICATE_ACCOUNT"
  | "SALESPERSON_PENDING_INFORMATION"
  | "SALESPERSON_BLOCKED"
  | "SESSION_EXPIRED"
  | "RATE_LIMITED"
  | "NETWORK_UNAVAILABLE"
  | "REQUEST_TIMEOUT"
  | "SERVICE_UNAVAILABLE"
  | "UNKNOWN_ERROR";

export type AuthErrorSurface =
  | "customerLogin"
  | "customerSignup"
  | "salespersonLogin"
  | "salespersonSignup"
  | "forgotPassword"
  | "otpVerification"
  | "otpResend"
  | "resetPassword";

export const isNormalizedError = (error: unknown): error is NormalizedError =>
  typeof error === "object" && error !== null && "kind" in error && "message" in error;

const includesAny = (value: string, words: string[]): boolean => words.some((word) => value.includes(word));

export function classifyAuthError(error: NormalizedError, surface?: AuthErrorSurface): AuthErrorCategory {
  const message = error.message.toLowerCase();

  if (error.kind === "authorization" && includesAny(message, ["pending"])) {
    return "SALESPERSON_PENDING_INFORMATION";
  }

  if (error.kind === "authorization" && includesAny(message, ["blocked", "inactive", "not active"])) {
    return "SALESPERSON_BLOCKED";
  }

  if (error.kind === "validation") return "VALIDATION_ERROR";
  if (error.kind === "conflict") return "DUPLICATE_ACCOUNT";
  if (error.kind === "rate_limit") return "RATE_LIMITED";
  if (error.kind === "network") return "NETWORK_UNAVAILABLE";
  if (error.kind === "timeout") return "REQUEST_TIMEOUT";
  if (error.kind === "server" || error.kind === "external_service") return "SERVICE_UNAVAILABLE";
  if (error.kind === "authentication") return surface === "resetPassword" ? "SESSION_EXPIRED" : "INVALID_CREDENTIALS";
  if (error.kind === "authorization") return surface === "resetPassword" ? "SESSION_EXPIRED" : "INVALID_CREDENTIALS";
  if (error.kind === "not_found") return surface === "resetPassword" ? "SESSION_EXPIRED" : "INVALID_CREDENTIALS";

  return "UNKNOWN_ERROR";
}

export function authErrorMessage(error: NormalizedError, surface: AuthErrorSurface): string {
  const category = classifyAuthError(error, surface);

  if (category === "VALIDATION_ERROR") {
    if (surface === "otpVerification") {
      if (/maximum otp attempts/i.test(error.message)) return "Maximum OTP attempts exceeded. Please request a new code.";
      if (/expired|not found|invalid/i.test(error.message)) return "Invalid or expired password reset code.";
    }
    if (surface === "resetPassword" && (/otp verification/i.test(error.message) || /token/i.test(error.message))) {
      return "This password reset link is invalid or expired.";
    }
    return error.message;
  }

  if (category === "INVALID_CREDENTIALS") return "Invalid email, phone or password.";
  if (category === "DUPLICATE_ACCOUNT") {
    return surface === "customerSignup"
      ? "A customer with this phone, email or PAN/GST already exists."
      : "A salesperson with this phone or email already exists.";
  }
  if (category === "SALESPERSON_PENDING_INFORMATION") return "Salesperson account is pending approval.";
  if (category === "SALESPERSON_BLOCKED") return "Salesperson account is blocked or inactive.";
  if (category === "SESSION_EXPIRED") return "This password reset link is invalid or expired.";
  if (category === "RATE_LIMITED") {
    if (surface === "forgotPassword" || surface === "otpResend") return "Please wait before requesting another password reset code.";
    if (surface === "otpVerification") return "Maximum OTP attempts exceeded. Please request a new code.";
    return "Too many attempts. Please try again later.";
  }
  if (category === "NETWORK_UNAVAILABLE") return "Network error. Check your connection and try again.";
  if (category === "REQUEST_TIMEOUT") return "The request timed out. Please try again.";
  if (category === "SERVICE_UNAVAILABLE") {
    if (surface === "customerLogin" || surface === "salespersonLogin") return "Login is temporarily unavailable. Please try again later.";
    if (surface === "customerSignup" || surface === "salespersonSignup") return "Signup is temporarily unavailable. Please try again later.";
    if (surface === "otpVerification") return "OTP verification is temporarily unavailable. Please try again later.";
    return "Password reset is temporarily unavailable. Please try again later.";
  }

  if (surface === "customerLogin" || surface === "salespersonLogin") return "We could not sign you in. Please try again.";
  if (surface === "customerSignup" || surface === "salespersonSignup") return "We could not create your account. Please try again.";
  if (surface === "otpVerification") return "We could not verify the password reset code. Please try again.";
  if (surface === "otpResend") return "We could not resend a password reset code. Please try again.";
  if (surface === "resetPassword") return "We could not reset your password. Please try again.";
  return "We could not send a password reset code. Please try again.";
}

export function authFieldErrors<T extends string>(
  error: NormalizedError,
  fields: readonly T[],
  aliases: Partial<Record<string, T>> = {},
): Partial<Record<T, string>> {
  const allowed = new Set(fields);
  const next: Partial<Record<T, string>> = {};

  error.fieldErrors.forEach((fieldError: ValidationErrorItem) => {
    const rawPath = fieldError.path?.split(".").pop();
    const path = rawPath ? aliases[rawPath] ?? (rawPath as T) : undefined;
    if (path && allowed.has(path)) next[path] = fieldError.message;
  });

  return next;
}
