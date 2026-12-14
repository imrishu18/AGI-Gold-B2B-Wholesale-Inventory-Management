import type { Role } from "../constants/roles";
import { PasswordOTPModel } from "../models/PasswordOTP.model";
import { AppError } from "../utils/appError";
import { generateOtp } from "../utils/generateOtp";
import { compareOtp, hashOtp } from "../utils/hash";
import { sendPasswordResetOtpEmail, sendChangeEmailOtpEmail } from "./email.service";
import { generatePasswordResetToken } from "./token.service";

const OTP_EXPIRY_MS = 10 * 60 * 1000;
const OTP_COOLDOWN_MS = 60 * 1000;
const MAX_ATTEMPTS = 5;

export const sendPasswordResetOtp = async (
  email: string,
  role: Role,
): Promise<void> => {
  const normalizedEmail = email.toLowerCase();
  const cooldownBoundary = new Date(Date.now() - OTP_COOLDOWN_MS);
  const recentOtp = await PasswordOTPModel.exists({
    email: normalizedEmail,
    role,
    purpose: "PASSWORD_RESET",
    createdAt: { $gt: cooldownBoundary },
  });

  if (recentOtp) {
    throw new AppError(
      "Please wait before requesting another password reset code",
      429,
    );
  }

  const otp = generateOtp();
  const otpHash = await hashOtp(otp);
  const record = await PasswordOTPModel.create({
    email: normalizedEmail,
    role,
    otpHash,
    purpose: "PASSWORD_RESET",
    expiresAt: new Date(Date.now() + OTP_EXPIRY_MS),
  });

  try {
    await sendPasswordResetOtpEmail(normalizedEmail, otp);
  } catch (error: unknown) {
    await PasswordOTPModel.deleteOne({ _id: record._id });
    throw error;
  }
};

export const verifyPasswordResetOtp = async (
  email: string,
  role: Role,
  otp: string,
): Promise<string> => {
  const record = await PasswordOTPModel.findOne({
    email: email.toLowerCase(),
    role,
    purpose: "PASSWORD_RESET",
    verified: false,
  })
    .sort({ createdAt: -1 })
    .select("+otpHash");

  if (!record) {
    throw new AppError("Password reset code not found", 400);
  }
  if (record.expiresAt.getTime() <= Date.now()) {
    throw new AppError("Password reset code has expired", 400);
  }
  if (record.attempts >= MAX_ATTEMPTS) {
    throw new AppError("Maximum OTP attempts exceeded", 429);
  }

  const matches = await compareOtp(otp, record.otpHash);
  if (!matches) {
    record.attempts += 1;
    await record.save();
    throw new AppError(
      record.attempts >= MAX_ATTEMPTS
        ? "Maximum OTP attempts exceeded"
        : "Invalid password reset code",
      record.attempts >= MAX_ATTEMPTS ? 429 : 400,
    );
  }

  record.verified = true;
  await record.save();
  return generatePasswordResetToken(record.email, role);
};

export const sendChangeEmailOtp = async (
  email: string,
  role: Role,
  newEmail: string,
): Promise<void> => {
  const normalizedEmail = email.toLowerCase();
  const normalizedNewEmail = newEmail.toLowerCase();
  const cooldownBoundary = new Date(Date.now() - OTP_COOLDOWN_MS);
  const recentOtp = await PasswordOTPModel.exists({
    email: normalizedEmail,
    role,
    purpose: "CHANGE_EMAIL",
    createdAt: { $gt: cooldownBoundary },
  });

  if (recentOtp) {
    throw new AppError(
      "Please wait before requesting another verification code",
      429,
    );
  }

  const otp = generateOtp();
  const otpHash = await hashOtp(otp);
  const record = await PasswordOTPModel.create({
    email: normalizedEmail,
    role,
    otpHash,
    purpose: "CHANGE_EMAIL",
    pendingEmail: normalizedNewEmail,
    expiresAt: new Date(Date.now() + OTP_EXPIRY_MS),
  });

  try {
    await sendChangeEmailOtpEmail(normalizedNewEmail, otp);
  } catch (error: unknown) {
    await PasswordOTPModel.deleteOne({ _id: record._id });
    throw error;
  }
};

export const verifyChangeEmailOtp = async (
  email: string,
  role: Role,
  otp: string,
): Promise<string> => {
  const record = await PasswordOTPModel.findOne({
    email: email.toLowerCase(),
    role,
    purpose: "CHANGE_EMAIL",
    verified: false,
  })
    .sort({ createdAt: -1 })
    .select("+otpHash");

  if (!record) {
    throw new AppError("Verification code not found", 400);
  }
  if (record.expiresAt.getTime() <= Date.now()) {
    throw new AppError("Verification code has expired", 400);
  }
  if (record.attempts >= MAX_ATTEMPTS) {
    throw new AppError("Maximum OTP attempts exceeded", 429);
  }

  const matches = await compareOtp(otp, record.otpHash);
  if (!matches) {
    record.attempts += 1;
    await record.save();
    throw new AppError(
      record.attempts >= MAX_ATTEMPTS
        ? "Maximum OTP attempts exceeded"
        : "Invalid verification code",
      record.attempts >= MAX_ATTEMPTS ? 429 : 400,
    );
  }

  record.verified = true;
  await record.save();
  return record.pendingEmail!;
};
