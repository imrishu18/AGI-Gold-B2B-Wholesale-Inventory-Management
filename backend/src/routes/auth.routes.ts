import { Router } from "express";

import {
  adminLogin,
  customerLogin,
  customerSignup,
  getMe,
  logoutUser,
  refreshToken,
  resetForgottenPassword,
  salespersonLogin,
  salespersonSignup,
  sendForgotPasswordOtp,
  verifyForgotPasswordOtp,
  requestAdminChangeEmail,
  verifyAdminChangeEmail,
} from "../controllers/auth.controller";
import { authenticate } from "../middleware/auth.middleware";
import {
  loginRateLimiter,
  passwordResetOtpRequestRateLimiter,
  passwordResetOtpVerifyRateLimiter,
} from "../middleware/rateLimit.middleware";
import { ensureSalespersonActive } from "../middleware/salespersonStatus.middleware";
import { validate } from "../middleware/validate.middleware";
import {
  adminLoginSchema,
  customerLoginSchema,
  customerSignupSchema,
  logoutSchema,
  refreshTokenSchema,
  resetPasswordSchema,
  salespersonLoginSchema,
  salespersonSignupSchema,
  sendOtpSchema,
  verifyOtpSchema,
  requestChangeEmailSchema,
  verifyChangeEmailSchema,
} from "../validators/auth.validator";

export const authRouter = Router();

authRouter.post("/admin/login", loginRateLimiter, validate(adminLoginSchema), adminLogin);
authRouter.post("/customer/signup", validate(customerSignupSchema), customerSignup);
authRouter.post("/customer/login", loginRateLimiter, validate(customerLoginSchema), customerLogin);
authRouter.post(
  "/salesperson/signup",
  validate(salespersonSignupSchema),
  salespersonSignup,
);
authRouter.post(
  "/salesperson/login",
  loginRateLimiter,
  validate(salespersonLoginSchema),
  salespersonLogin,
);
authRouter.post("/refresh-token", validate(refreshTokenSchema), refreshToken);
authRouter.post("/logout", validate(logoutSchema), logoutUser);
authRouter.get("/me", authenticate, ensureSalespersonActive, getMe);
authRouter.post(
  "/forgot-password/send-otp",
  passwordResetOtpRequestRateLimiter,
  validate(sendOtpSchema),
  sendForgotPasswordOtp,
);
authRouter.post(
  "/forgot-password/verify-otp",
  passwordResetOtpVerifyRateLimiter,
  validate(verifyOtpSchema),
  verifyForgotPasswordOtp,
);
authRouter.post(
  "/forgot-password/reset-password",
  passwordResetOtpVerifyRateLimiter,
  validate(resetPasswordSchema),
  resetForgottenPassword,
);
authRouter.post(
  "/admin/change-email/request",
  authenticate,
  passwordResetOtpRequestRateLimiter,
  validate(requestChangeEmailSchema),
  requestAdminChangeEmail,
);
authRouter.post(
  "/admin/change-email/verify",
  authenticate,
  passwordResetOtpVerifyRateLimiter,
  validate(verifyChangeEmailSchema),
  verifyAdminChangeEmail,
);

