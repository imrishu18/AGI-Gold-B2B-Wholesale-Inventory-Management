import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ApiAuthGateway } from './gateway';
import { authApi } from './auth.api';

vi.mock('./auth.api', () => ({
  authApi: {
    loginAdmin: vi.fn(),
    logout: vi.fn(),
    getMe: vi.fn(),
    sendForgotPasswordOtp: vi.fn(),
    verifyForgotPasswordOtp: vi.fn(),
    resetForgottenPassword: vi.fn()
  }
}));

describe('ApiAuthGateway', () => {
  let gateway: ApiAuthGateway;

  beforeEach(() => {
    vi.clearAllMocks();
    gateway = new ApiAuthGateway();
  });

  it('should format email credentials properly', async () => {
    vi.mocked(authApi.loginAdmin).mockResolvedValueOnce({
      user: { id: '1', name: 'A', email: 'a@a.com', role: 'admin' },
      tokens: { accessToken: 'token' }
    });
    
    await gateway.login({ identifier: 'admin@hardware.local', password: 'password123' });
    
    expect(authApi.loginAdmin).toHaveBeenCalledWith({
      email: 'admin@hardware.local',
      password: 'password123'
    });
  });

  it('should format loginId credentials properly', async () => {
    vi.mocked(authApi.loginAdmin).mockResolvedValueOnce({
      user: { id: '1', name: 'A', email: 'a@a.com', role: 'admin' },
      tokens: { accessToken: 'token' }
    });
    
    await gateway.login({ identifier: 'adminuser', password: 'password123' });
    
    expect(authApi.loginAdmin).toHaveBeenCalledWith({
      loginId: 'adminuser',
      password: 'password123'
    });
  });

  it('should enforce role admin in otp methods', async () => {
    vi.mocked(authApi.sendForgotPasswordOtp).mockResolvedValueOnce(undefined);
    await gateway.requestPasswordOtp('admin@hardware.local');
    
    expect(authApi.sendForgotPasswordOtp).toHaveBeenCalledWith({
      email: 'admin@hardware.local',
      role: 'admin'
    });
  });
});
