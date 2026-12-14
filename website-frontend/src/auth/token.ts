import { InternalAxiosRequestConfig, AxiosError } from 'axios';
import { apiClient, apiUploadClient } from '../api/client';
import { authApi } from './auth.api';

// Memory-only storage for the access token
let currentAccessToken: string | null = null;

export const setAccessToken = (token: string | null) => {
  currentAccessToken = token;
};

export const getAccessToken = () => currentAccessToken;

// Refresh token concurrency queue
let isRefreshing = false;
let failedQueue: Array<{
  resolve: (value?: unknown) => void;
  reject: (reason?: unknown) => void;
}> = [];

const processQueue = (error: Error | null, token: string | null = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

/**
 * Setup Axios interceptors to:
 * 1. Inject the Bearer token into all requests.
 * 2. Handle 401 Unauthorized errors by refreshing the session (single-flight).
 */
export const setupAuthInterceptors = (onLogout: () => void) => {
  // Request interceptor to inject the token
  const requestInterceptor = (config: InternalAxiosRequestConfig) => {
    if (currentAccessToken && config.headers) {
      config.headers.Authorization = `Bearer ${currentAccessToken}`;
    }
    return config;
  };

  apiClient.interceptors.request.use(requestInterceptor);
  apiUploadClient.interceptors.request.use(requestInterceptor);

  // Response interceptor to handle 401s
  const responseErrorInterceptor = async (error: AxiosError) => {
    const originalRequest = error.config as InternalAxiosRequestConfig & { _retry?: boolean };

    // We only care about 401s, and only retry once.
    // We also skip refresh logic for the refresh endpoint itself to prevent infinite loops.
    if (
      error.response?.status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !originalRequest.url?.includes('/auth/refresh-token') &&
      !originalRequest.url?.includes('/auth/admin/login')
    ) {
      if (isRefreshing) {
        // If a refresh is already in progress, queue this request
        try {
          await new Promise((resolve, reject) => {
            failedQueue.push({ resolve, reject });
          });
          // Once the queue resolves successfully, retry the original request
          originalRequest._retry = true;
          return apiClient(originalRequest);
        } catch (err) {
          // If the queue rejects, reject this request as well
          return Promise.reject(err);
        }
      }

      // We are the first 401 to trigger a refresh
      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const response = await authApi.refreshToken();
        const newAccessToken = response.tokens.accessToken;
        
        setAccessToken(newAccessToken);
        processQueue(null, newAccessToken);
        
        // Retry the original request that triggered the refresh
        return apiClient(originalRequest);
      } catch (refreshError: unknown) {
        processQueue(refreshError instanceof Error ? refreshError : new Error(String(refreshError)), null);
        setAccessToken(null);
        onLogout();
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  };

  apiClient.interceptors.response.use((res) => res, responseErrorInterceptor);
  apiUploadClient.interceptors.response.use((res) => res, responseErrorInterceptor);
};
