import { z } from "zod";

import { ROLE_VALUES } from "../constants/roles";

const email = z.string().trim().toLowerCase().email();
const phone = z.string().trim().min(7).max(20);
const password = z.string().min(8).max(128);
const role = z.enum(ROLE_VALUES);

export const adminLoginSchema = z.object({
  body: z
    .object({
      loginId: z.string().trim().min(1).optional(),
      email: email.optional(),
      phone: phone.optional(),
      password,
    })
    .refine((value) => value.loginId || value.email || value.phone, {
      message: "At least one login identifier is required",
      path: ["loginId"],
    }),
});

export const customerSignupSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2).max(100),
    phone,
    email,
    password,
    panOrGst: z.string().trim().min(3).max(30).optional(),
  }),
});

const userLoginBody = z
  .object({
    email: email.optional(),
    phone: phone.optional(),
    password,
  })
  .refine((value) => value.email || value.phone, {
    message: "Email or phone is required",
    path: ["email"],
  });

export const customerLoginSchema = z.object({ body: userLoginBody });

export const salespersonSignupSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2).max(100),
    phone,
    email,
    password,
  }),
});

export const salespersonLoginSchema = z.object({ body: userLoginBody });

export const refreshTokenSchema = z.object({
  body: z.object({ refreshToken: z.string().min(32).optional() }),
});

export const logoutSchema = refreshTokenSchema;

export const sendOtpSchema = z.object({
  body: z.object({ email, role }),
});

export const verifyOtpSchema = z.object({
  body: z.object({
    email,
    role,
    otp: z.string().regex(/^\d{6}$/, "OTP must contain exactly 6 digits"),
  }),
});

export const resetPasswordSchema = z.object({
  body: z.object({
    resetToken: z.string().min(1),
    newPassword: password,
  }),
});

export const requestChangeEmailSchema = z.object({
  body: z.object({
    currentPassword: z.string().min(1, "Current password is required"),
    newEmail: email,
  }),
});

export const verifyChangeEmailSchema = z.object({
  body: z.object({
    otp: z.string().regex(/^\d{6}$/, "OTP must contain exactly 6 digits"),
  }),
});
