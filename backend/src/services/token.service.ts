import { randomBytes } from "node:crypto";

import jwt, { type SignOptions } from "jsonwebtoken";
import { Types } from "mongoose";

import { env } from "../config/env";
import { ROLE_VALUES, type Role } from "../constants/roles";
import { RefreshTokenModel } from "../models/RefreshToken.model";
import type {
  DeviceInfo,
  PasswordResetPayload,
  TokenPair,
} from "../types/auth.types";
import { AppError } from "../utils/appError";
import { hashToken } from "../utils/hash";

const requireAccessSecret = (): string => {
  if (!env.JWT_ACCESS_SECRET) {
    throw new AppError("Access token service is not configured", 503);
  }
  return env.JWT_ACCESS_SECRET;
};

const requireResetSecret = (): string => {
  if (!env.PASSWORD_RESET_TOKEN_SECRET) {
    throw new AppError("Password reset service is not configured", 503);
  }
  return env.PASSWORD_RESET_TOKEN_SECRET;
};

const accessTokenOptions: SignOptions = {
  expiresIn: env.JWT_ACCESS_EXPIRES_IN as SignOptions["expiresIn"],
};

const resetTokenOptions: SignOptions = {
  expiresIn:
    env.PASSWORD_RESET_TOKEN_EXPIRES_IN as SignOptions["expiresIn"],
};

export const generateAccessToken = (userId: string, role: Role): string =>
  jwt.sign({ role }, requireAccessSecret(), {
    ...accessTokenOptions,
    subject: userId,
  });

const createRefreshToken = async (
  userId: string,
  userType: Role,
  deviceInfo?: DeviceInfo,
  absoluteExpiresAt?: Date,
): Promise<string> => {
  const rawToken = randomBytes(48).toString("base64url");
  const expiresAt =
    absoluteExpiresAt ??
    new Date(Date.now() + env.REFRESH_TOKEN_EXPIRES_DAYS * 24 * 60 * 60 * 1000);

  await RefreshTokenModel.create({
    userId: new Types.ObjectId(userId),
    userType,
    tokenHash: hashToken(rawToken),
    deviceInfo,
    expiresAt,
  });

  return rawToken;
};

export const issueTokenPair = async (
  userId: string,
  role: Role,
  deviceInfo?: DeviceInfo,
  absoluteExpiresAt?: Date,
): Promise<TokenPair> => ({
  accessToken: generateAccessToken(userId, role),
  refreshToken: await createRefreshToken(userId, role, deviceInfo, absoluteExpiresAt),
});

export const rotateRefreshToken = async (
  rawToken: string,
  deviceInfo?: DeviceInfo,
): Promise<{ tokens: TokenPair; userId: string; role: Role }> => {
  const storedToken = await RefreshTokenModel.findOneAndUpdate(
    {
      tokenHash: hashToken(rawToken),
      isRevoked: false,
      expiresAt: { $gt: new Date() },
    },
    { $set: { isRevoked: true } },
    { returnDocument: "after" },
  );

  if (!storedToken) {
    throw new AppError("Invalid or expired refresh token", 401);
  }

  const userId = storedToken.userId.toString();
  const role = storedToken.userType as Role;
  const tokens = await issueTokenPair(userId, role, deviceInfo, storedToken.expiresAt);

  return { tokens, userId, role };
};

export const revokeRefreshToken = async (rawToken: string): Promise<void> => {
  await RefreshTokenModel.updateOne(
    { tokenHash: hashToken(rawToken), isRevoked: false },
    { $set: { isRevoked: true } },
  );
};

export const revokeAllUserRefreshTokens = async (
  userId: string,
  userType: Role,
): Promise<void> => {
  await RefreshTokenModel.updateMany(
    { userId: new Types.ObjectId(userId), userType, isRevoked: false },
    { $set: { isRevoked: true } },
  );
};

export const generatePasswordResetToken = (
  email: string,
  role: Role,
): string =>
  jwt.sign(
    { email, role, purpose: "password_reset" },
    requireResetSecret(),
    resetTokenOptions,
  );

export const verifyPasswordResetToken = (
  token: string,
): PasswordResetPayload => {
  try {
    const payload = jwt.verify(token, requireResetSecret());
    if (
      typeof payload === "string" ||
      typeof payload.email !== "string" ||
      typeof payload.role !== "string" ||
      !ROLE_VALUES.includes(payload.role as Role) ||
      payload.purpose !== "password_reset"
    ) {
      throw new AppError("Invalid password reset token", 401);
    }
    return {
      email: payload.email,
      role: payload.role as Role,
      purpose: "password_reset",
    };
  } catch (error: unknown) {
    throw error instanceof AppError
      ? error
      : new AppError("Invalid or expired password reset token", 401);
  }
};

