import { z } from "zod";

import type {
  ApiErrorResponse,
  ApiMeta,
  ApiResponse,
  ValidationErrorItem,
} from "./api-contracts";

export class ApiParseError extends Error {
  constructor(message = "Malformed server response") {
    super(message);
    this.name = "ApiParseError";
  }
}

const validationErrorObjectSchema = z.object({
  path: z.string().optional(),
  message: z.string(),
  code: z.string().nullable().optional(),
});

const validationErrorSchema = z.union([validationErrorObjectSchema, z.string()]);

const apiMetaSchema = z.record(z.string(), z.unknown()).nullable();

const successEnvelopeSchema = z.object({
  success: z.literal(true),
  message: z.string(),
  data: z.unknown(),
  meta: apiMetaSchema.optional(),
});

const errorEnvelopeSchema = z.object({
  success: z.literal(false),
  message: z.string(),
  errors: z.array(validationErrorSchema).default([]),
  statusCode: z.number().nullable().optional(),
  code: z.string().nullable().optional(),
  data: z.unknown().optional(),
});

const toValidationErrorItem = (item: z.infer<typeof validationErrorSchema>): ValidationErrorItem => {
  if (typeof item === "string") {
    return { message: item };
  }

  return {
    path: item.path,
    message: item.message,
    code: item.code,
  };
};

export function parseApiSuccess<T>(payload: unknown, dataSchema: z.ZodType<T>): ApiResponse<T> {
  const envelope = successEnvelopeSchema.safeParse(payload);

  if (!envelope.success) {
    throw new ApiParseError();
  }

  const data = dataSchema.safeParse(envelope.data.data);

  if (!data.success) {
    throw new ApiParseError();
  }

  return {
    success: true,
    message: envelope.data.message,
    data: data.data,
    ...(envelope.data.meta !== undefined ? { meta: envelope.data.meta as ApiMeta | null } : {}),
  };
}

export function parseApiError(payload: unknown): ApiErrorResponse | null {
  const envelope = errorEnvelopeSchema.safeParse(payload);

  if (!envelope.success) {
    return null;
  }

  return {
    success: false,
    message: envelope.data.message,
    errors: envelope.data.errors.map(toValidationErrorItem),
    statusCode: envelope.data.statusCode,
    code: envelope.data.code,
    details: envelope.data.data,
  };
}

export function parseValidationErrors(payload: unknown): ValidationErrorItem[] {
  const parsed = z.array(validationErrorSchema).safeParse(payload);

  if (!parsed.success) {
    return [];
  }

  return parsed.data.map(toValidationErrorItem);
}
