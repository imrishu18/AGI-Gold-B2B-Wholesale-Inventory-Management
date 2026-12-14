import type { Response } from "express";

import type {
  ApiErrorResponse,
  ApiSuccessResponse,
} from "../types/common.types";

export const successResponse = <T>(
  res: Response,
  message: string,
  data: T,
  statusCode = 200,
  meta?: unknown,
): Response<ApiSuccessResponse<T>> =>
  res.status(statusCode).json({
    success: true,
    message,
    data,
    ...(meta !== undefined ? { meta } : {}),
  });

export const errorResponse = (
  res: Response,
  message: string,
  errors: unknown[] = [],
  statusCode = 500,
  code?: string,
  data?: Record<string, unknown>
): Response<ApiErrorResponse> => {
  const payload: any = {
    success: false,
    message,
    errors,
  };
  if (code) payload.code = code;
  if (data) payload.data = data;
  return res.status(statusCode).json(payload);
};
