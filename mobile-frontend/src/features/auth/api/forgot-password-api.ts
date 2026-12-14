import { parseApiSuccess } from "@/shared/api";
import { normalizeApiError, type ApiClient } from "@/shared/api";
import { z } from "zod";

export type ForgotPasswordRole = "customer" | "salesperson";

export type SendForgotPasswordOtpInput = {
  email: string;
  role: ForgotPasswordRole;
};

export type SendForgotPasswordOtpResult = {
  message: string;
};

export type VerifyForgotPasswordOtpInput = {
  email: string;
  role: ForgotPasswordRole;
  otp: string;
};

export type VerifyForgotPasswordOtpResult = {
  message: string;
  resetToken: string;
};

export type ResetForgottenPasswordInput = {
  resetToken: string;
  newPassword: string;
};

export type ResetForgottenPasswordResult = {
  message: string;
};

type SessionAwareRequest = {
  sessionAuth?: {
    skipAuthHeader?: boolean;
    skipAuthRefresh?: boolean;
    retryOnUnauthorized?: boolean;
  };
};

const emptyDataSchema = z.object({}).passthrough();
const resetTokenDataSchema = z.object({ resetToken: z.string().min(1) });
const resetSessionAuth = { skipAuthHeader: true, skipAuthRefresh: true, retryOnUnauthorized: false } as const;

export function parseSendForgotPasswordOtpPayload(payload: unknown): SendForgotPasswordOtpResult {
  const parsed = parseApiSuccess(payload, emptyDataSchema);
  return { message: parsed.message };
}

export function parseVerifyForgotPasswordOtpPayload(payload: unknown): VerifyForgotPasswordOtpResult {
  const parsed = parseApiSuccess(payload, resetTokenDataSchema);
  return { message: parsed.message, resetToken: parsed.data.resetToken };
}

export function parseResetForgottenPasswordPayload(payload: unknown): ResetForgottenPasswordResult {
  const parsed = parseApiSuccess(payload, emptyDataSchema);
  return { message: parsed.message };
}

export async function sendForgotPasswordOtp(
  apiClient: ApiClient,
  input: SendForgotPasswordOtpInput,
): Promise<SendForgotPasswordOtpResult> {
  const body = {
    email: input.email,
    role: input.role,
  };

  try {
    const response = await apiClient.raw.request({
      method: "POST",
      url: "/auth/forgot-password/send-otp",
      data: body,
      sessionAuth: resetSessionAuth,
    } as Parameters<typeof apiClient.raw.request>[0] & SessionAwareRequest);

    return parseSendForgotPasswordOtpPayload(response.data);
  } catch (error: unknown) {
    throw normalizeApiError(error);
  }
}

export async function verifyForgotPasswordOtp(
  apiClient: ApiClient,
  input: VerifyForgotPasswordOtpInput,
): Promise<VerifyForgotPasswordOtpResult> {
  const body = {
    email: input.email,
    role: input.role,
    otp: input.otp,
  };

  try {
    const response = await apiClient.raw.request({
      method: "POST",
      url: "/auth/forgot-password/verify-otp",
      data: body,
      sessionAuth: resetSessionAuth,
    } as Parameters<typeof apiClient.raw.request>[0] & SessionAwareRequest);

    return parseVerifyForgotPasswordOtpPayload(response.data);
  } catch (error: unknown) {
    throw normalizeApiError(error);
  }
}

export async function resetForgottenPassword(
  apiClient: ApiClient,
  input: ResetForgottenPasswordInput,
): Promise<ResetForgottenPasswordResult> {
  const body = {
    resetToken: input.resetToken,
    newPassword: input.newPassword,
  };

  try {
    const response = await apiClient.raw.request({
      method: "POST",
      url: "/auth/forgot-password/reset-password",
      data: body,
      sessionAuth: resetSessionAuth,
    } as Parameters<typeof apiClient.raw.request>[0] & SessionAwareRequest);

    return parseResetForgottenPasswordPayload(response.data);
  } catch (error: unknown) {
    throw normalizeApiError(error);
  }
}