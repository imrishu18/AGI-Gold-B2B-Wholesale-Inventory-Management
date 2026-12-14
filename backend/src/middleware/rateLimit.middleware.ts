import rateLimit from "express-rate-limit";
import type { Request, Response } from "express";

import { env } from "../config/env";
import { errorResponse } from "../utils/apiResponse";

export const apiRateLimiter = rateLimit({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  limit: env.RATE_LIMIT_MAX,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skip: () => env.NODE_ENV === "test",
  handler: (_req, res) =>
    errorResponse(res, "Too many requests; please try again later", [], 429),
});

const skipSensitiveAuthRateLimit = (): boolean =>
  env.NODE_ENV === "test" && process.env.ENABLE_AUTH_RATE_LIMIT_TESTS !== "true";

const authLimitHandler = (_req: Request, res: Response) =>
  errorResponse(res, "Too many authentication attempts; please try again later", [], 429);

export const loginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skip: skipSensitiveAuthRateLimit,
  handler: authLimitHandler,
});

export const passwordResetOtpRequestRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skip: skipSensitiveAuthRateLimit,
  handler: authLimitHandler,
});

export const passwordResetOtpVerifyRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skip: skipSensitiveAuthRateLimit,
  handler: authLimitHandler,
});

