import { normalizeApiError, type ApiClient } from "@/shared/api";
import { parseSessionRestorePayload } from "@/app/session";
import type { SessionRestoreResult } from "@/app/session";

export type CustomerLoginInput = {
  email?: string;
  phone?: string;
  password: string;
};

type SessionAwareRequest = {
  sessionAuth?: {
    skipAuthHeader?: boolean;
    skipAuthRefresh?: boolean;
    retryOnUnauthorized?: boolean;
  };
};

export async function loginCustomer(
  apiClient: ApiClient,
  input: CustomerLoginInput,
): Promise<SessionRestoreResult> {
  const body = {
    ...(input.email ? { email: input.email } : {}),
    ...(input.phone ? { phone: input.phone } : {}),
    password: input.password,
  };

  try {
    const response = await apiClient.raw.request({
      method: "POST",
      url: "/auth/customer/login",
      data: body,
      sessionAuth: { skipAuthHeader: true, skipAuthRefresh: true, retryOnUnauthorized: false },
    } as Parameters<typeof apiClient.raw.request>[0] & SessionAwareRequest);

    return parseSessionRestorePayload(response.data);
  } catch (error: unknown) {
    throw normalizeApiError(error);
  }
}
