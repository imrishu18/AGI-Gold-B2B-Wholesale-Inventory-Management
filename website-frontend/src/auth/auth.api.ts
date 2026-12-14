import { apiGet, apiPost } from '../api/helpers';
import {
  AdminLoginRequest,
  AdminLoginResponse,
  AuthMeResponse,
  RefreshResponse,
  ResetPasswordRequest,
  SendOtpRequest,
  VerifyOtpRequest,
  VerifyOtpResponse,
} from './auth.types';

export const authApi = {
  loginAdmin: (data: AdminLoginRequest) =>
    apiPost<AdminLoginRequest, AdminLoginResponse>('/auth/admin/login', data),

  refreshToken: () =>
    // The backend checks for the refresh token in the admin_refresh_token HTTP-only cookie
    // Since we're omitting the body { refreshToken } here, the backend falls back to checking cookies
    apiPost<Record<string, never>, RefreshResponse>('/auth/refresh-token', {}),

  logout: () =>
    // Same for logout, we omit body to let it fall back to the cookie
    apiPost<Record<string, never>, void>('/auth/logout', {}),

  getMe: () => apiGet<AuthMeResponse>('/auth/me'),

  sendForgotPasswordOtp: (data: SendOtpRequest) =>
    apiPost<SendOtpRequest, void>('/auth/forgot-password/send-otp', data),

  verifyForgotPasswordOtp: (data: VerifyOtpRequest) =>
    apiPost<VerifyOtpRequest, VerifyOtpResponse>('/auth/forgot-password/verify-otp', data),

  resetForgottenPassword: (data: ResetPasswordRequest) =>
    apiPost<ResetPasswordRequest, void>('/auth/forgot-password/reset-password', data),
};
