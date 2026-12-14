import { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from "axios";

import { SessionController } from "@/app/session";
import type { AuthenticatedUser, SessionRestoreResult } from "@/app/session/session-types";
import { createApiClient, type NormalizedError } from "@/shared/api";
import type { RefreshTokenStorage } from "@/shared/storage";

import { loginSalesperson } from "./salesperson-login-api";

const appEnv = { apiBaseUrl: "https://api.example.test" };

function successEnvelope() {
  return {
    success: true,
    message: "Salesperson login successful",
    data: {
      user: {
        id: "salesperson-1",
        name: "Rakesh",
        email: "sales@example.test",
        role: "salesperson",
        status: "active",
        isActive: true,
      },
      tokens: { accessToken: "access-token", refreshToken: "refresh-token" },
    },
  };
}

function requestData(config: InternalAxiosRequestConfig) {
  return typeof config.data === "string" ? JSON.parse(config.data) : config.data;
}

function createStorage(initialRefresh: string | null = null) {
  let storedRefresh = initialRefresh;
  const storage: RefreshTokenStorage = {
    getRefreshToken: jest.fn(async () => ({ ok: true as const, value: storedRefresh })),
    setRefreshToken: jest.fn(async (token: string) => {
      storedRefresh = token;
      return { ok: true as const, value: null };
    }),
    deleteRefreshToken: jest.fn(async () => {
      storedRefresh = null;
      return { ok: true as const, value: null };
    }),
  };
  return { storage, getStoredRefresh: () => storedRefresh };
}

describe("loginSalesperson API", () => {
  it("posts email login payload without auth header refresh behavior", async () => {
    const apiClient = createApiClient({ appEnv });
    const calls: InternalAxiosRequestConfig[] = [];
    apiClient.raw.defaults.adapter = async (config) => {
      calls.push(config);
      return { data: successEnvelope(), status: 200, statusText: "OK", headers: {}, config };
    };

    const restored = await loginSalesperson(apiClient, { email: "sales@example.test", password: "password123" });

    expect(restored).toEqual({
      user: expect.objectContaining({ id: "salesperson-1", role: "salesperson", status: "active", isActive: true }),
      tokens: { accessToken: "access-token", refreshToken: "refresh-token" },
    });
    expect(calls[0]?.url).toBe("/auth/salesperson/login");
    expect(requestData(calls[0] as InternalAxiosRequestConfig)).toEqual({ email: "sales@example.test", password: "password123" });
    expect((calls[0] as InternalAxiosRequestConfig & { sessionAuth?: unknown }).sessionAuth).toEqual({
      skipAuthHeader: true,
      skipAuthRefresh: true,
      retryOnUnauthorized: false,
    });
  });

  it("posts phone login payload", async () => {
    const apiClient = createApiClient({ appEnv });
    const calls: InternalAxiosRequestConfig[] = [];
    apiClient.raw.defaults.adapter = async (config) => {
      calls.push(config);
      return { data: successEnvelope(), status: 200, statusText: "OK", headers: {}, config };
    };

    await loginSalesperson(apiClient, { phone: "9876543210", password: "password123" });

    expect(requestData(calls[0] as InternalAxiosRequestConfig)).toEqual({ phone: "9876543210", password: "password123" });
  });

  it("normalizes pending and blocked backend responses as authorization errors", async () => {
    const apiClient = createApiClient({ appEnv });
    apiClient.raw.defaults.adapter = async () => {
      throw new AxiosError("Request failed", undefined, undefined, undefined, {
        data: { success: false, message: "Salesperson account is pending approval", errors: [] },
        status: 403,
        statusText: "Forbidden",
        headers: {},
        config: { headers: new AxiosHeaders() } as InternalAxiosRequestConfig,
      });
    };

    await expect(loginSalesperson(apiClient, { email: "sales@example.test", password: "password123" })).rejects.toMatchObject({
      kind: "authorization",
      status: 403,
      message: "Salesperson account is pending approval",
    } satisfies Partial<NormalizedError>);
  });

  it("normalizes malformed success responses", async () => {
    const apiClient = createApiClient({ appEnv });
    apiClient.raw.defaults.adapter = async (config) => ({ data: { success: true, message: "ok", data: {} }, status: 200, statusText: "OK", headers: {}, config });

    await expect(loginSalesperson(apiClient, { email: "sales@example.test", password: "password123" })).rejects.toMatchObject({ kind: "unknown" } satisfies Partial<NormalizedError>);
  });
});

describe("salesperson login session behavior", () => {
  it("stores refresh token through secure storage and keeps access token memory-only for active salespersons", async () => {
    const { storage, getStoredRefresh } = createStorage();
    let memoryAccessToken: string | null = null;
    const user: AuthenticatedUser = { id: "salesperson-1", role: "salesperson", status: "active", isActive: true, name: "Rakesh" };
    const restored: SessionRestoreResult = { user, tokens: { accessToken: "access-token", refreshToken: "refresh-token" } };
    const controller = new SessionController({
      storage,
      tokenMemory: {
        get: () => memoryAccessToken,
        set: (token) => { memoryAccessToken = token; },
        clear: () => { memoryAccessToken = null; },
      },
      authApi: { refresh: jest.fn(), logout: jest.fn() },
      clearUserScopedCache: jest.fn(),
    });

    await controller.establishSession(restored);

    expect(getStoredRefresh()).toBe("refresh-token");
    expect(getStoredRefresh()).not.toBe("access-token");
    expect(controller.getAccessToken()).toBe("access-token");
    expect(controller.getState().status).toBe("AUTHENTICATED_SALESPERSON_ACTIVE");
  });

  it("clears stale local auth when entering pending or blocked salesperson states", async () => {
    const { storage, getStoredRefresh } = createStorage("stale-refresh");
    let memoryAccessToken: string | null = "stale-access";
    const clearUserScopedCache = jest.fn();
    const controller = new SessionController({
      storage,
      tokenMemory: {
        get: () => memoryAccessToken,
        set: (token) => { memoryAccessToken = token; },
        clear: () => { memoryAccessToken = null; },
      },
      authApi: { refresh: jest.fn(), logout: jest.fn() },
      clearUserScopedCache,
    });

    await controller.enterSalespersonPending();
    expect(controller.getState().status).toBe("SALESPERSON_PENDING_INFORMATION");
    expect(getStoredRefresh()).toBeNull();
    expect(memoryAccessToken).toBeNull();
    expect(clearUserScopedCache).toHaveBeenCalled();

    await controller.enterSalespersonBlocked();
    expect(controller.getState().status).toBe("SALESPERSON_BLOCKED");
    expect(getStoredRefresh()).toBeNull();
    expect(memoryAccessToken).toBeNull();
  });
});
