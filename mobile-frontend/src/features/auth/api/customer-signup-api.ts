import { normalizeApiError, type ApiClient } from "@/shared/api";
import { parseSessionRestorePayload, type SessionRestoreResult } from "@/app/session";

export type CustomerSignupInput = {
  name: string;
  phone: string;
  email: string;
  password: string;
  panOrGst?: string;
};

type SessionAwareRequest = {
  sessionAuth?: {
    skipAuthHeader?: boolean;
    skipAuthRefresh?: boolean;
    retryOnUnauthorized?: boolean;
  };
};

export async function signupCustomer(
  apiClient: ApiClient,
  input: CustomerSignupInput,
): Promise<SessionRestoreResult> {
  const body = {
    name: input.name,
    phone: input.phone,
    email: input.email,
    password: input.password,
    ...(input.panOrGst ? { panOrGst: input.panOrGst } : {}),
  };

  try {
    const response = await apiClient.raw.request({
      method: "POST",
      url: "/auth/customer/signup",
      data: body,
      sessionAuth: { skipAuthHeader: true, skipAuthRefresh: true, retryOnUnauthorized: false },
    } as Parameters<typeof apiClient.raw.request>[0] & SessionAwareRequest);

    return parseSessionRestorePayload(response.data);
  } catch (error: unknown) {
    throw normalizeApiError(error);
  }
}
