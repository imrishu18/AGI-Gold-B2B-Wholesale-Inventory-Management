import { Types } from "mongoose";

import { ROLES, type Role } from "../constants/roles";
import { SALESPERSON_STATUSES } from "../constants/salespersonStatus";
import { AdminModel } from "../models/Admin.model";
import { CustomerModel } from "../models/Customer.model";
import { PasswordOTPModel } from "../models/PasswordOTP.model";
import { SalespersonModel } from "../models/Salesperson.model";
import type { DeviceInfo, TokenPair } from "../types/auth.types";
import { AppError } from "../utils/appError";
import { comparePassword, hashPassword } from "../utils/hash";
import { sendPasswordResetOtp, verifyPasswordResetOtp, sendChangeEmailOtp, verifyChangeEmailOtp } from "./otp.service";
import {
  issueTokenPair,
  revokeAllUserRefreshTokens,
  revokeRefreshToken,
  rotateRefreshToken,
  verifyPasswordResetToken,
} from "./token.service";
import { createAdminNotification } from "./adminNotification.service";
import { ADMIN_NOTIFICATION_TYPES } from "../models/AdminNotification.model";

interface LoginInput {
  email?: string;
  phone?: string;
  password: string;
}

interface AdminLoginInput extends LoginInput {
  loginId?: string;
}

interface CustomerSignupInput {
  name: string;
  phone: string;
  email: string;
  password: string;
  panOrGst?: string;
}

interface SalespersonSignupInput {
  name: string;
  phone: string;
  email: string;
  password: string;
}

export interface AuthResult {
  user: Record<string, unknown>;
  tokens: TokenPair;
}

const ensureObjectId = (id: string): void => {
  if (!Types.ObjectId.isValid(id)) {
    throw new AppError("User not found", 404);
  }
};

export const getSafeUserProfile = async (
  userId: string,
  role: Role,
): Promise<Record<string, unknown>> => {
  ensureObjectId(userId);
  let user: unknown;

  if (role === ROLES.ADMIN) {
    user = await AdminModel.findById(userId)
      .select("name loginId email phone role isActive")
      .lean();
  } else if (role === ROLES.CUSTOMER) {
    user = await CustomerModel.findById(userId)
      .select("name phone email profilePic document panOrGst category role isActive")
      .lean();
  } else {
    user = await SalespersonModel.findById(userId)
      .select("name phone email status role isActive approvedAt")
      .lean();
  }

  if (!user) {
    throw new AppError("User not found", 404);
  }
  return user as Record<string, unknown>;
};

const ensureEmailExistsForRole = async (
  email: string,
  role: Role,
): Promise<void> => {
  const query = { email: email.toLowerCase(), isActive: true };
  const exists =
    role === ROLES.ADMIN
      ? await AdminModel.exists(query)
      : role === ROLES.CUSTOMER
        ? await CustomerModel.exists(query)
        : await SalespersonModel.exists(query);

  if (!exists) {
    throw new AppError("No active account found for that email and role", 404);
  }
};

export const loginAdmin = async (
  input: AdminLoginInput,
  deviceInfo?: DeviceInfo,
): Promise<AuthResult> => {
  const identifiers: Record<string, string>[] = [];
  if (input.loginId) identifiers.push({ loginId: input.loginId });
  if (input.email) identifiers.push({ email: input.email.toLowerCase() });
  if (input.phone) identifiers.push({ phone: input.phone });

  const admin = await AdminModel.findOne({ $or: identifiers }).select("+password");
  if (
    !admin ||
    !admin.isActive ||
    !(await comparePassword(input.password, admin.password))
  ) {
    throw new AppError("Invalid credentials", 401);
  }

  return {
    user: await getSafeUserProfile(admin.id, ROLES.ADMIN),
    tokens: await issueTokenPair(admin.id, ROLES.ADMIN, deviceInfo),
  };
};

export const signupCustomer = async (
  input: CustomerSignupInput,
  deviceInfo?: DeviceInfo,
): Promise<AuthResult> => {
  const duplicate = await CustomerModel.exists({
    $or: [
      { phone: input.phone },
      { email: input.email.toLowerCase() },
      ...(input.panOrGst ? [{ panOrGst: input.panOrGst.toUpperCase() }] : []),
    ],
  });
  if (duplicate) {
    throw new AppError("Customer account already exists", 409);
  }

  const customer = await CustomerModel.create({
    ...input,
    email: input.email.toLowerCase(),
    panOrGst: input.panOrGst?.toUpperCase(),
    password: await hashPassword(input.password),
  });

  return {
    user: await getSafeUserProfile(customer.id, ROLES.CUSTOMER),
    tokens: await issueTokenPair(customer.id, ROLES.CUSTOMER, deviceInfo),
  };
};

export const loginCustomer = async (
  input: LoginInput,
  deviceInfo?: DeviceInfo,
): Promise<AuthResult> => {
  const identifiers = [
    ...(input.email ? [{ email: input.email.toLowerCase() }] : []),
    ...(input.phone ? [{ phone: input.phone }] : []),
  ];
  const customer = await CustomerModel.findOne({ $or: identifiers }).select("+password");
  if (
    !customer ||
    !customer.isActive ||
    !(await comparePassword(input.password, customer.password))
  ) {
    throw new AppError("Invalid credentials", 401);
  }

  return {
    user: await getSafeUserProfile(customer.id, ROLES.CUSTOMER),
    tokens: await issueTokenPair(customer.id, ROLES.CUSTOMER, deviceInfo),
  };
};

export const signupSalesperson = async (
  input: SalespersonSignupInput,
): Promise<Record<string, unknown>> => {
  const duplicate = await SalespersonModel.exists({
    $or: [{ phone: input.phone }, { email: input.email.toLowerCase() }],
  });
  if (duplicate) {
    throw new AppError("Salesperson account already exists", 409);
  }

  const salesperson = await SalespersonModel.create({
    ...input,
    email: input.email.toLowerCase(),
    password: await hashPassword(input.password),
  });

  await createAdminNotification(
    ADMIN_NOTIFICATION_TYPES.SALESPERSON_PENDING,
    "New Salesperson Registration",
    `${salesperson.name} has registered and is pending approval.`,
    String(salesperson._id)
  );

  return getSafeUserProfile(salesperson.id, ROLES.SALESPERSON);
};

export const loginSalesperson = async (
  input: LoginInput,
  deviceInfo?: DeviceInfo,
): Promise<AuthResult> => {
  const identifiers = [
    ...(input.email ? [{ email: input.email.toLowerCase() }] : []),
    ...(input.phone ? [{ phone: input.phone }] : []),
  ];
  const salesperson = await SalespersonModel.findOne({ $or: identifiers }).select(
    "+password",
  );

  if (
    !salesperson ||
    !(await comparePassword(input.password, salesperson.password))
  ) {
    throw new AppError("Invalid credentials", 401);
  }
  if (!salesperson.isActive) {
    throw new AppError("Salesperson account is inactive", 403);
  }
  if (salesperson.status === SALESPERSON_STATUSES.PENDING) {
    throw new AppError("Salesperson account is pending approval", 403);
  }
  if (salesperson.status === SALESPERSON_STATUSES.BLOCKED) {
    throw new AppError("Salesperson account is blocked", 403);
  }

  return {
    user: await getSafeUserProfile(salesperson.id, ROLES.SALESPERSON),
    tokens: await issueTokenPair(
      salesperson.id,
      ROLES.SALESPERSON,
      deviceInfo,
    ),
  };
};

export const refreshAuthentication = async (
  refreshToken: string,
  deviceInfo?: DeviceInfo,
  isAdminCookieAuth?: boolean,
): Promise<AuthResult> => {
  const rotated = await rotateRefreshToken(refreshToken, deviceInfo);
  const user = await getSafeUserProfile(rotated.userId, rotated.role);

  if (rotated.role === ROLES.ADMIN && !isAdminCookieAuth) {
    await revokeRefreshToken(rotated.tokens.refreshToken);
    throw new AppError("Admin refresh token must use secure cookie", 403);
  }

  if (user.isActive !== true) {
    await revokeRefreshToken(rotated.tokens.refreshToken);
    throw new AppError("User account is inactive", 403);
  }
  if (
    rotated.role === ROLES.SALESPERSON &&
    user.status !== SALESPERSON_STATUSES.ACTIVE
  ) {
    await revokeRefreshToken(rotated.tokens.refreshToken);
    throw new AppError("Salesperson account is not active", 403);
  }
  return { user, tokens: rotated.tokens };
};

export const logout = (refreshToken: string): Promise<void> =>
  revokeRefreshToken(refreshToken);

export const requestPasswordResetOtp = async (
  email: string,
  role: Role,
): Promise<void> => {
  try {
    await ensureEmailExistsForRole(email, role);
  } catch (error: unknown) {
    if (error instanceof AppError && error.statusCode === 404) return;
    throw error;
  }
  await sendPasswordResetOtp(email, role);
};

export const confirmPasswordResetOtp = (
  email: string,
  role: Role,
  otp: string,
): Promise<string> => verifyPasswordResetOtp(email, role, otp);

export const resetPassword = async (
  resetToken: string,
  newPassword: string,
): Promise<void> => {
  const payload = verifyPasswordResetToken(resetToken);
  const verifiedOtp = await PasswordOTPModel.findOne({
    email: payload.email.toLowerCase(),
    role: payload.role,
    verified: true,
    expiresAt: { $gt: new Date() },
  }).sort({ updatedAt: -1 });
  if (!verifiedOtp) {
    throw new AppError("OTP verification is required", 400);
  }

  const password = await hashPassword(newPassword);
  const user =
    payload.role === ROLES.ADMIN
      ? await AdminModel.findOneAndUpdate(
          { email: payload.email.toLowerCase(), isActive: true },
          { $set: { password } },
        )
      : payload.role === ROLES.CUSTOMER
        ? await CustomerModel.findOneAndUpdate(
            { email: payload.email.toLowerCase(), isActive: true },
            { $set: { password } },
          )
        : await SalespersonModel.findOneAndUpdate(
            { email: payload.email.toLowerCase(), isActive: true },
            { $set: { password } },
          );
  if (!user) {
    throw new AppError("User not found", 404);
  }

  await Promise.all([
    revokeAllUserRefreshTokens(user.id, payload.role),
    PasswordOTPModel.deleteMany({
      email: payload.email.toLowerCase(),
      role: payload.role,
    }),
  ]);
};

export const requestChangeEmail = async (
  adminId: string,
  currentPasswordInput: string,
  newEmail: string,
): Promise<void> => {
  const admin = await AdminModel.findById(adminId).select("+password");
  if (!admin || !admin.isActive) {
    throw new AppError("Admin account not found or inactive", 404);
  }

  const isMatch = await comparePassword(currentPasswordInput, admin.password);
  if (!isMatch) {
    throw new AppError("Invalid current password", 401);
  }

  if (admin.email === newEmail.toLowerCase()) {
    throw new AppError("New email must be different from current email", 400);
  }

  const exists = await AdminModel.exists({ email: newEmail.toLowerCase() });
  if (exists) {
    throw new AppError("Email is already in use", 409);
  }

  // Use the admin's current email if they have one, otherwise fallback to their loginId (for the OTP record)
  const currentEmailOrId = admin.email || admin.loginId || adminId;
  await sendChangeEmailOtp(currentEmailOrId, ROLES.ADMIN, newEmail);
};

export const verifyChangeEmail = async (
  adminId: string,
  otp: string,
): Promise<void> => {
  const admin = await AdminModel.findById(adminId);
  if (!admin || !admin.isActive) {
    throw new AppError("Admin account not found or inactive", 404);
  }

  const currentEmailOrId = admin.email || admin.loginId || adminId;
  const verifiedNewEmail = await verifyChangeEmailOtp(currentEmailOrId, ROLES.ADMIN, otp);

  const oldEmail = admin.email;
  admin.email = verifiedNewEmail;
  await admin.save();

  await Promise.all([
    revokeAllUserRefreshTokens(admin.id, ROLES.ADMIN),
    PasswordOTPModel.deleteMany({
      email: currentEmailOrId.toLowerCase(),
      role: ROLES.ADMIN,
      purpose: "CHANGE_EMAIL",
    }),
  ]);

  if (oldEmail) {
    // We would send a security notification to the old email here.
    // In production, this should use a proper email queue.
    console.log(`Security Alert: Admin email changed from ${oldEmail} to ${verifiedNewEmail}`);
  }
};
