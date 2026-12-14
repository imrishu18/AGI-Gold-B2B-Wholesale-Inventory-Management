import { parseApiSuccess } from "@/shared/api";
import { normalizeApiError, type ApiClient } from "@/shared/api";
import type { AuthenticatedUser } from "@/app/session/session-types";
import { z } from "zod";

export type SalespersonSignupInput = {
  name: string;
  phone: string;
  email: string;
  password: string;
};

export type SalespersonSignupResult = {
  user: AuthenticatedUser;
};

type SessionAwareRequest = {
  sessionAuth?: {
    skipAuthHeader?: boolean;
    skipAuthRefresh?: boolean;
    retryOnUnauthorized?: boolean;
  };
};

const salespersonSignupUserSchema = z
  .object({
    _id: z.string().optional(),
    id: z.string().optional(),
    name: z.string().nullable().optional(),
    email: z.string().nullable().optional(),
    phone: z.string().nullable().optional(),
    role: z.literal("salesperson"),
    isActive: z.boolean().optional(),
    status: z.enum(["pending", "active", "blocked"]).optional(),
  })
  .passthrough()
  .transform((value) => ({
    id: value.id ?? value._id ?? "",
    name: value.name,
    email: value.email,
    phone: value.phone,
    role: value.role,
    isActive: value.isActive,
    status: value.status,
  }));

const salespersonSignupResultSchema = z.object({
  user: salespersonSignupUserSchema,
});

export function parseSalespersonSignupPayload(payload: unknown): SalespersonSignupResult {
  const parsed = parseApiSuccess(payload, salespersonSignupResultSchema);
  return { user: parsed.data.user as AuthenticatedUser };
}

export async function signupSalesperson(
  apiClient: ApiClient,
  input: SalespersonSignupInput,
): Promise<SalespersonSignupResult> {
  const body = {
    name: input.name,
    phone: input.phone,
    email: input.email,
    password: input.password,
  };

  try {
    const response = await apiClient.raw.request({
      method: "POST",
      url: "/auth/salesperson/signup",
      data: body,
      sessionAuth: { skipAuthHeader: true, skipAuthRefresh: true, retryOnUnauthorized: false },
    } as Parameters<typeof apiClient.raw.request>[0] & SessionAwareRequest);

    return parseSalespersonSignupPayload(response.data);
  } catch (error: unknown) {
    throw normalizeApiError(error);
  }
}