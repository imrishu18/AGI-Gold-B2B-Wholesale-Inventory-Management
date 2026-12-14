export type Role = 'admin' | 'customer' | 'salesperson';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
}

export interface AdminLoginRequest {
  loginId?: string;
  email?: string;
  phone?: string;
  password?: string;
}

export interface AuthTokens {
  accessToken: string;
}

export interface AdminLoginResponse {
  user: User;
  tokens: AuthTokens;
}

export interface RefreshResponse {
  user: User;
  tokens: AuthTokens;
}

export interface AuthMeResponse {
  user: User;
}

export interface SendOtpRequest {
  email: string;
  role: Role;
}

export interface VerifyOtpRequest {
  email: string;
  role: Role;
  otp: string;
}

export interface VerifyOtpResponse {
  resetToken: string;
}

export interface ResetPasswordRequest {
  resetToken: string;
  newPassword: string;
}
