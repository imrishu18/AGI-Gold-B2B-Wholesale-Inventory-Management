import type { Role } from "../constants/roles";
import type { CustomerCategory } from "../constants/customerCategory";

export interface AuthUser {
  id: string;
  role: Role;
  customerCategory?: CustomerCategory;
}

export interface AccessTokenPayload {
  sub: string;
  role: Role;
}

export interface PasswordResetPayload {
  email: string;
  role: Role;
  purpose: "password_reset";
}

export interface DeviceInfo {
  userAgent?: string;
  ipAddress?: string;
  deviceName?: string;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}
