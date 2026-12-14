import { createHash } from "node:crypto";

import bcrypt from "bcrypt";

import { env } from "../config/env";

export const hashPassword = (password: string): Promise<string> =>
  bcrypt.hash(password, env.BCRYPT_SALT_ROUNDS);

export const comparePassword = (
  password: string,
  passwordHash: string,
): Promise<boolean> => bcrypt.compare(password, passwordHash);

export const hashOtp = (otp: string): Promise<string> =>
  bcrypt.hash(otp, env.BCRYPT_SALT_ROUNDS);

export const compareOtp = (otp: string, otpHash: string): Promise<boolean> =>
  bcrypt.compare(otp, otpHash);

export const hashToken = (token: string): string =>
  createHash("sha256").update(token).digest("hex");
