import { authApi } from './auth.api';
import { User, Role } from './auth.types';
import { setAccessToken } from './token';

export type { User, Role };

export interface LoginCredentials {
  identifier: string;
  password?: string;
}

export interface AuthGateway {
  login(credentials: LoginCredentials): Promise<User>;
  restoreSession(): Promise<User>;
  logout(): Promise<void>;

  // Recovery operations
  requestPasswordOtp(email: string): Promise<void>;
  verifyPasswordOtp(email: string, otp: string): Promise<{ resetToken: string }>;
  resetPassword(resetToken: string, newPassword: string): Promise<void>;
}

export class ApiAuthGateway implements AuthGateway {
  async login(credentials: LoginCredentials): Promise<User> {
    const isEmail = credentials.identifier.includes('@');
    // Basic heuristic: if it looks like an email, send as email, else as loginId
    const payload = isEmail
      ? { email: credentials.identifier, password: credentials.password }
      : { loginId: credentials.identifier, password: credentials.password };

    const response = await authApi.loginAdmin(payload);
    
    // Store the access token securely in memory
    setAccessToken(response.tokens.accessToken);
    
    return response.user;
  }

  async restoreSession(): Promise<User> {
    // First attempt to get the current user with the existing access token
    const response = await authApi.getMe();
    return response.user;
  }

  async logout(): Promise<void> {
    try {
      await authApi.logout();
    } finally {
      // Always clear local token state, even if the backend network call fails
      setAccessToken(null);
    }
  }

  async requestPasswordOtp(email: string): Promise<void> {
    await authApi.sendForgotPasswordOtp({ email, role: 'admin' });
  }

  async verifyPasswordOtp(email: string, otp: string): Promise<{ resetToken: string }> {
    const response = await authApi.verifyForgotPasswordOtp({ email, role: 'admin', otp });
    return { resetToken: response.resetToken };
  }

  async resetPassword(resetToken: string, newPassword: string): Promise<void> {
    await authApi.resetForgottenPassword({ resetToken, newPassword });
  }
}

export const authGateway: AuthGateway = new ApiAuthGateway();
