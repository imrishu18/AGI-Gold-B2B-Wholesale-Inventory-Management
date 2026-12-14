import { parseSessionRestorePayload, type SessionRestoreResult } from "@/app/session";
import { normalizeApiError, type ApiClient } from "@/shared/api";

export type SalespersonLoginInput = {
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

export async function loginSalesperson(
  apiClient: ApiClient,
  input: SalespersonLoginInput,
): Promise<SessionRestoreResult> {
  const body = {
    ...(input.email ? { email: input.email } : {}),
    ...(input.phone ? { phone: input.phone } : {}),
    password: input.password,
  };

  try {
    const response = await apiClient.raw.request({
      method: "POST",
      url: "/auth/salesperson/login",
      data: body,
      sessionAuth: { skipAuthHeader: true, skipAuthRefresh: true, retryOnUnauthorized: false },
    } as Parameters<typeof apiClient.raw.request>[0] & SessionAwareRequest);

    return parseSessionRestorePayload(response.data);
  } catch (error: unknown) {
    throw normalizeApiError(error);
  }
}
