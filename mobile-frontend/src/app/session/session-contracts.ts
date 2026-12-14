import { z } from "zod";

import { parseApiSuccess } from "@/shared/api";

import type { AuthenticatedUser, SessionRestoreResult } from "./session-types";

const tokenPairSchema = z.object({
  accessToken: z.string().min(1),
  refreshToken: z.string().min(1),
});

const userSchema = z
  .object({
    _id: z.string().optional(),
    id: z.string().optional(),
    name: z.string().nullable().optional(),
    email: z.string().nullable().optional(),
    phone: z.string().nullable().optional(),
    role: z.enum(["admin", "customer", "salesperson"]),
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

const authResultSchema = z.object({
  user: userSchema,
  tokens: tokenPairSchema,
});

export function parseSessionRestorePayload(payload: unknown): SessionRestoreResult {
  const parsed = parseApiSuccess(payload, authResultSchema);

  return {
    user: parsed.data.user as AuthenticatedUser,
    tokens: parsed.data.tokens,
  };
}
