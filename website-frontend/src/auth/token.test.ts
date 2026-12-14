import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { InternalAxiosRequestConfig } from 'axios';
import { setupAuthInterceptors, setAccessToken, getAccessToken } from './token';
import { apiClient } from '../api/client';

// Mock dependencies
vi.mock('../api/client', () => ({
  apiClient: {
    interceptors: {
      request: { use: vi.fn() },
      response: { use: vi.fn() }
    },
    // We also mock the function call to apiClient
    default: vi.fn()
  },
  apiUploadClient: {
    interceptors: {
      request: { use: vi.fn() },
      response: { use: vi.fn() }
    }
  }
}));

vi.mock('./auth.api', () => ({
  authApi: {
    refreshToken: vi.fn()
  }
}));

describe('Auth Interceptors and Token Manager', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setAccessToken(null);
  });

  afterEach(() => {
    setAccessToken(null);
  });

  it('should store and retrieve access tokens', () => {
    expect(getAccessToken()).toBeNull();
    setAccessToken('fake-token');
    expect(getAccessToken()).toBe('fake-token');
  });

  it('should register interceptors on setup', () => {
    setupAuthInterceptors(vi.fn());
    expect(apiClient.interceptors.request.use).toHaveBeenCalled();
    expect(apiClient.interceptors.response.use).toHaveBeenCalled();
  });
  
  // A bit complex to fully mock Axios interceptor mechanics here,
  it('should inject token into headers if available', () => {
    setupAuthInterceptors(vi.fn());
    
    // Extract the registered request interceptor
    const requestInterceptor = vi.mocked(apiClient.interceptors.request.use).mock.calls[0][0] as unknown as (config: InternalAxiosRequestConfig) => InternalAxiosRequestConfig;
    
    setAccessToken('test-token');
    const config = { headers: {} } as unknown as InternalAxiosRequestConfig;
    const modifiedConfig = requestInterceptor(config);
    
    expect(modifiedConfig.headers.Authorization).toBe('Bearer test-token');
  });
});
