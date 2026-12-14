import { randomBytes } from "node:crypto";
import type { CookieOptions, Request, Response, RequestHandler } from "express";

import { ROLES, type Role } from "../constants/roles";
import {
  confirmPasswordResetOtp,
  getSafeUserProfile,
  loginAdmin,
  loginCustomer,
  loginSalesperson,
  logout,
  refreshAuthentication,
  requestPasswordResetOtp,
  resetPassword,
  signupCustomer,
  signupSalesperson,
  requestChangeEmail,
  verifyChangeEmail,
} from "../services/auth.service";
import type { DeviceInfo } from "../types/auth.types";
import { successResponse } from "../utils/apiResponse";
import { AppError } from "../utils/appError";
import { asyncHandler } from "../utils/asyncHandler";
import { env } from "../config/env";
import { allowedOrigins } from "../config/cors";

import crypto from "node:crypto";

const ADMIN_REFRESH_COOKIE = "admin_refresh_token";
const CSRF_HEADER = "x-csrf-token";
const CROSS_SITE_ADMIN_ORIGINS = new Set([
  "https://agi-gold-website.vercel.app",
]);

const usesCrossSiteAdminCookie = (req?: Request): boolean => {
  const origin = req?.get("origin");
  return env.NODE_ENV === "production" ||
    (origin !== undefined && CROSS_SITE_ADMIN_ORIGINS.has(origin));
};

const getCookieOptions = (
  isHttpOnly: boolean,
  req?: Request,
): CookieOptions => {
  const crossSiteAdminCookie = usesCrossSiteAdminCookie(req);
  return {
    httpOnly: isHttpOnly,
    secure: crossSiteAdminCookie || env.NODE_ENV === "production",
    sameSite: crossSiteAdminCookie ? "none" : "lax",
    path: "/api/v1/auth",
    maxAge: env.REFRESH_TOKEN_EXPIRES_DAYS * 24 * 60 * 60 * 1000,
  };
};

const setAdminCookies = (req: Request, res: Response, refreshToken: string) => {
  res.cookie(ADMIN_REFRESH_COOKIE, refreshToken, getCookieOptions(true, req));
};

const clearAdminCookies = (req: Request, res: Response) => {
  res.clearCookie(ADMIN_REFRESH_COOKIE, {
    ...getCookieOptions(true, req),
    maxAge: 0,
  });
};

const validateAdminRequest = (req: Request) => {
  const origin = req.get("origin");
  if (origin && !allowedOrigins.has(origin)) {
    throw new AppError("Origin is not allowed", 403);
  }
  
  const secFetchSite = req.get("sec-fetch-site");
  if (
    secFetchSite &&
    secFetchSite !== "same-origin" &&
    secFetchSite !== "same-site" &&
    (!origin || !allowedOrigins.has(origin))
  ) {
    throw new AppError("Cross-origin requests are forbidden", 403);
  }
  
  const adminClient = req.get("x-admin-client");
  if (adminClient !== "true") {
    throw new AppError("Missing or invalid X-Admin-Client header", 403);
  }
};

const getDeviceInfo = (req: Request): DeviceInfo => ({
  userAgent: req.get("user-agent"),
  ipAddress: req.ip,
  deviceName:
    typeof req.body?.deviceName === "string" ? req.body.deviceName : undefined,
});

export const adminLogin: RequestHandler = asyncHandler(async (req, res) => {
  validateAdminRequest(req);
  const result = await loginAdmin(req.body, getDeviceInfo(req));
  setAdminCookies(req, res, result.tokens.refreshToken);
  
  const safeResult = {
    user: result.user,
    tokens: { accessToken: result.tokens.accessToken },
  };
  return successResponse(res, "Admin login successful", safeResult);
});

export const customerSignup: RequestHandler = asyncHandler(async (req, res) => {
  const result = await signupCustomer(req.body, getDeviceInfo(req));
  return successResponse(res, "Customer signup successful", result, 201);
});

export const customerLogin: RequestHandler = asyncHandler(async (req, res) => {
  const result = await loginCustomer(req.body, getDeviceInfo(req));
  return successResponse(res, "Customer login successful", result);
});

export const salespersonSignup: RequestHandler = asyncHandler(
  async (req, res) => {
    const user = await signupSalesperson(req.body);
    return successResponse(
      res,
      "Salesperson signup successful; account is pending approval",
      { user },
      201,
    );
  },
);

export const salespersonLogin: RequestHandler = asyncHandler(
  async (req, res) => {
    const result = await loginSalesperson(req.body, getDeviceInfo(req));
    return successResponse(res, "Salesperson login successful", result);
  },
);

export const refreshToken: RequestHandler = asyncHandler(async (req, res) => {
  let token = req.body.refreshToken;
  let isAdminCookieAuth = false;

  if (!token && req.cookies?.[ADMIN_REFRESH_COOKIE]) {
    token = req.cookies[ADMIN_REFRESH_COOKIE];
    isAdminCookieAuth = true;
    validateAdminRequest(req);
  }

  if (!token) {
    throw new AppError("Refresh token is required", 400);
  }

  const result = await refreshAuthentication(
    token,
    getDeviceInfo(req),
    isAdminCookieAuth,
  );

  if (isAdminCookieAuth) {
    setAdminCookies(req, res, result.tokens.refreshToken);
    return successResponse(res, "Tokens refreshed successfully", {
      user: result.user,
      tokens: { accessToken: result.tokens.accessToken },
    });
  }

  return successResponse(res, "Tokens refreshed successfully", result);
});

export const logoutUser: RequestHandler = asyncHandler(async (req, res) => {
  let token = req.body.refreshToken;
  let isAdminCookieAuth = false;

  if (req.cookies?.[ADMIN_REFRESH_COOKIE]) {
    token = req.cookies[ADMIN_REFRESH_COOKIE];
    isAdminCookieAuth = true;
    validateAdminRequest(req);
  }

  if (!token) {
    throw new AppError("Refresh token is required", 400);
  }

  await logout(token);

  if (isAdminCookieAuth) {
    clearAdminCookies(req, res);
  }
  
  return successResponse(res, "Logout successful", {});
});

export const getMe: RequestHandler = asyncHandler(async (req, res) => {
  if (!req.user) {
    throw new AppError("Authentication required", 401);
  }
  const user = await getSafeUserProfile(req.user.id, req.user.role);
  return successResponse(res, "Current user retrieved successfully", { user });
});

export const sendForgotPasswordOtp: RequestHandler = asyncHandler(
  async (req, res) => {
    await requestPasswordResetOtp(req.body.email, req.body.role as Role);
    return successResponse(res, "Password reset code sent successfully", {});
  },
);

export const verifyForgotPasswordOtp: RequestHandler = asyncHandler(
  async (req, res) => {
    const resetToken = await confirmPasswordResetOtp(
      req.body.email,
      req.body.role as Role,
      req.body.otp,
    );
    return successResponse(res, "Password reset code verified", { resetToken });
  },
);

export const resetForgottenPassword: RequestHandler = asyncHandler(
  async (req, res) => {
    await resetPassword(req.body.resetToken, req.body.newPassword);
    clearAdminCookies(req, res);
    return successResponse(res, "Password reset successful", {});
  },
);

export const requestAdminChangeEmail: RequestHandler = asyncHandler(
  async (req, res) => {
    if (!req.user || req.user.role !== ROLES.ADMIN) {
      throw new AppError("Forbidden", 403);
    }
    await requestChangeEmail(req.user.id, req.body.currentPassword, req.body.newEmail);
    return successResponse(res, "Verification code sent to new email", {});
  },
);

export const verifyAdminChangeEmail: RequestHandler = asyncHandler(
  async (req, res) => {
    if (!req.user || req.user.role !== ROLES.ADMIN) {
      throw new AppError("Forbidden", 403);
    }
    await verifyChangeEmail(req.user.id, req.body.otp);
    clearAdminCookies(req, res);
    return successResponse(res, "Email successfully changed", {});
  },
);
