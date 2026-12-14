import type { ErrorRequestHandler } from "express";
import mongoose from "mongoose";
import { ZodError } from "zod";

import { env } from "../config/env";
import { AppError } from "../utils/appError";
import { errorResponse } from "../utils/apiResponse";

interface NormalizedError {
  statusCode: number;
  message: string;
  errors: unknown[];
  isOperational: boolean;
  code?: string;
  data?: Record<string, unknown>;
}

const isMalformedJsonError = (error: unknown): boolean =>
  error instanceof SyntaxError &&
  typeof error === "object" &&
  error !== null &&
  "type" in error &&
  error.type === "entity.parse.failed";

export const normalizeError = (error: unknown): NormalizedError => {
  if (error instanceof AppError) {
    return {
      statusCode: error.statusCode,
      message: error.message,
      errors: error.errors ?? [],
      isOperational: error.isOperational,
      code: error.code,
      data: error.data,
    };
  }

  if (isMalformedJsonError(error)) {
    return {
      statusCode: 400,
      message: "Malformed JSON request body",
      errors: [],
      isOperational: true,
    };
  }

  if (error instanceof ZodError) {
    return {
      statusCode: 400,
      message: "Validation failed",
      errors: error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      })),
      isOperational: true,
    };
  }

  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000
  ) {
    const isProductName = (error as any).keyPattern?.name || (error as any).keyValue?.name;
    if (isProductName) {
      return {
        statusCode: 409,
        message: "A product with this name already exists in the selected category.",
        errors: [],
        isOperational: true,
        code: "PRODUCT_DUPLICATE",
        data: { field: "name" }
      };
    }
    return {
      statusCode: 409,
      message: "Resource already exists",
      errors: [],
      isOperational: true,
    };
  }
  if (error instanceof mongoose.Error.CastError) {
    return {
      statusCode: 400,
      message: "Invalid resource identifier",
      errors: [],
      isOperational: true,
    };
  }

  if (error instanceof mongoose.Error.ValidationError) {
    return {
      statusCode: 400,
      message: "Database validation failed",
      errors: Object.values(error.errors).map((item) => item.message),
      isOperational: true,
    };
  }

  return {
    statusCode: 500,
    message: error instanceof Error ? error.message : "Internal server error",
    errors: [],
    isOperational: false,
  };
};

export const errorHandler: ErrorRequestHandler = (error, req, res, _next) => {
  const normalized = normalizeError(error);
  const hideDetails =
    env.NODE_ENV === "production" &&
    (normalized.statusCode >= 500 || !normalized.isOperational);

  if (normalized.statusCode >= 500) {
    console.error("Request failed", {
      method: req.method,
      path: req.originalUrl,
      statusCode: normalized.statusCode,
      operational: normalized.isOperational,
      errorName: error instanceof Error ? error.name : typeof error,
      message: error instanceof Error ? error.message : String(error),
    });
  }

  return errorResponse(
    res,
    hideDetails ? "Internal server error" : normalized.message,
    hideDetails ? [] : normalized.errors,
    normalized.statusCode,
    hideDetails ? undefined : normalized.code,
    hideDetails ? undefined : normalized.data
  );
};


