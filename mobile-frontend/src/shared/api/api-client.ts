import { AxiosHeaders, create, isAxiosError, type AxiosInstance, type AxiosRequestConfig } from "axios";
import type { z } from "zod";

import type { AppEnv } from "@/shared/constants/env";

import type {
  AccessTokenGetter,
  ApiRequestAuthPolicy,
  ApiRequestConfig,
  ApiResponse,
  ApiUploadConfig,
  NormalizedError,
} from "./api-contracts";
import {
  buildApiBaseUrl,
  buildRequestPath,
  STANDARD_API_TIMEOUT_MS,
  UPLOAD_API_TIMEOUT_MS,
} from "./api-config";
import { normalizeApiError } from "./api-errors";
import { parseApiSuccess } from "./api-parsing";

export type ApiClientOptions = {
  appEnv: AppEnv;
  getAccessToken?: AccessTokenGetter;
  refreshAccessToken?: () => Promise<string>;
  onSessionExpired?: () => void | Promise<void>;
};

export type ApiClient = {
  raw: AxiosInstance;
  request: <T>(config: ApiRequestConfig, dataSchema: z.ZodType<T>) => Promise<ApiResponse<T>>;
  upload: <T>(config: ApiUploadConfig, dataSchema: z.ZodType<T>) => Promise<ApiResponse<T>>;
};

type SessionAxiosRequestConfig = AxiosRequestConfig & {
  sessionAuth?: ApiRequestAuthPolicy & { hasRetriedAfterRefresh?: boolean };
};

const createHeaders = (headers?: Record<string, string>): AxiosHeaders => {
  const axiosHeaders = new AxiosHeaders({
    Accept: "application/json",
    "Content-Type": "application/json",
  });

  Object.entries(headers ?? {}).forEach(([key, value]) => {
    axiosHeaders.set(key, value);
  });

  return axiosHeaders;
};

const toAxiosConfig = (config: ApiRequestConfig, timeout: number): SessionAxiosRequestConfig => ({
  method: config.method,
  url: buildRequestPath(config.url),
  params: config.params,
  data: config.data,
  signal: config.signal,
  timeout: config.timeoutMs ?? timeout,
  headers: createHeaders(config.headers),
  sessionAuth: config.auth,
});

const isEligibleUnauthorized = (config: SessionAxiosRequestConfig | undefined): config is SessionAxiosRequestConfig => {
  if (!config) return false;
  if (config.sessionAuth?.skipAuthRefresh) return false;
  if (config.sessionAuth?.hasRetriedAfterRefresh) return false;
  return config.sessionAuth?.retryOnUnauthorized !== false;
};

const inFlightRequestCounts = new Map<string, number>();

const requestDiagnosticKey = (config: ApiRequestConfig): string => {
  let params = "";
  try {
    params = config.params ? JSON.stringify(config.params) : "";
  } catch {
    params = "[unserializable]";
  }
  return `${config.method}:${config.url}:${params}`;
};

const beginRequestDiagnostic = (key: string): boolean => {
  const currentCount = inFlightRequestCounts.get(key) ?? 0;
  inFlightRequestCounts.set(key, currentCount + 1);
  return currentCount > 0;
};

const endRequestDiagnostic = (key: string): void => {
  const currentCount = inFlightRequestCounts.get(key) ?? 0;
  if (currentCount <= 1) {
    inFlightRequestCounts.delete(key);
    return;
  }
  inFlightRequestCounts.set(key, currentCount - 1);
};

const logApiFailureDiagnostic = ({
  authRefreshRetried,
  config,
  duplicateInFlight,
  durationMs,
  error,
  parsingReached,
}: {
  authRefreshRetried: boolean;
  config: ApiRequestConfig;
  duplicateInFlight: boolean;
  durationMs: number;
  error: NormalizedError;
  parsingReached: boolean;
}): void => {
  if (typeof __DEV__ === "undefined" || !__DEV__) return;
  console.log("API request failed", {
    authRefreshRetried,
    duplicateInFlight,
    durationMs,
    endpoint: config.url,
    failureCategory: error.kind,
    method: config.method,
    parsingReached,
    retryable: error.retryable,
    status: error.status,
  });
};

export function createApiClient(options: ApiClientOptions): ApiClient {
  let sessionExpiredNotification: Promise<void> | null = null;
  const notifySessionExpired = async () => {
    if (!sessionExpiredNotification) {
      sessionExpiredNotification = Promise.resolve(options.onSessionExpired?.()).finally(() => {
        sessionExpiredNotification = null;
      });
    }

    await sessionExpiredNotification;
  };

  const raw = create({
    baseURL: buildApiBaseUrl(options.appEnv),
    timeout: STANDARD_API_TIMEOUT_MS,
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
  });

  raw.interceptors.request.use(async (config) => {
    const token = await options.getAccessToken?.();

    const sessionConfig = config as SessionAxiosRequestConfig;

    if (!sessionConfig.sessionAuth?.skipAuthHeader && token?.trim()) {
      const headers = AxiosHeaders.from(config.headers as Record<string, string> | AxiosHeaders | undefined);
      if (!headers.has("Authorization")) {
        headers.set("Authorization", `Bearer ${token.trim()}`);
      }
      config.headers = headers;
    }

    return config;
  });

  raw.interceptors.response.use(undefined, async (error: unknown) => {
    if (!isAxiosError(error) || error.response?.status !== 401) {
      throw error;
    }

    const config = error.config as SessionAxiosRequestConfig | undefined;

    if (!options.refreshAccessToken || !isEligibleUnauthorized(config)) {
      throw error;
    }

    try {
      const token = await options.refreshAccessToken();
      const headers = AxiosHeaders.from(config.headers as Record<string, string> | AxiosHeaders | undefined);
      headers.set("Authorization", `Bearer ${token}`);
      config.headers = headers;
      config.sessionAuth = { ...config.sessionAuth, hasRetriedAfterRefresh: true };
      return raw.request(config);
    } catch (refreshError: unknown) {
      await notifySessionExpired();
      throw refreshError;
    }
  });

  const request = async <T>(config: ApiRequestConfig, dataSchema: z.ZodType<T>): Promise<ApiResponse<T>> => {
    const startedAt = Date.now();
    const diagnosticKey = requestDiagnosticKey(config);
    const duplicateInFlight = beginRequestDiagnostic(diagnosticKey);
    let parsingReached = false;

    try {
      const response = await raw.request(toAxiosConfig(config, STANDARD_API_TIMEOUT_MS));
      parsingReached = true;
      return parseApiSuccess(response.data, dataSchema);
    } catch (error: unknown) {
      const normalizedError = normalizeApiError(error);
      const authRefreshRetried = isAxiosError(error) && Boolean((error.config as SessionAxiosRequestConfig | undefined)?.sessionAuth?.hasRetriedAfterRefresh);
      logApiFailureDiagnostic({
        authRefreshRetried,
        config,
        duplicateInFlight,
        durationMs: Date.now() - startedAt,
        error: normalizedError,
        parsingReached,
      });
      throw normalizedError;
    } finally {
      endRequestDiagnostic(diagnosticKey);
    }
  };

  const upload = async <T>(config: ApiUploadConfig, dataSchema: z.ZodType<T>): Promise<ApiResponse<T>> => {
    const contentType = config.contentType ?? "multipart/form-data";

    try {
      const response = await raw.request(
        toAxiosConfig(
          {
            ...config,
            headers: {
              ...config.headers,
              "Content-Type": contentType,
            },
          },
          UPLOAD_API_TIMEOUT_MS,
        ),
      );
      return parseApiSuccess(response.data, dataSchema);
    } catch (error: unknown) {
      throw normalizeApiError(error);
    }
  };

  return { raw, request, upload };
}
