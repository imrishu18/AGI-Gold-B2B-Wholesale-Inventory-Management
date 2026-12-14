import { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from "axios";

import { SessionController } from "@/app/session";
import type { AuthenticatedUser, SessionRestoreResult } from "@/app/session/session-types";
import { createApiClient, type NormalizedError } from "@/shared/api";
import type { RefreshTokenStorage } from "@/shared/storage";

import { signupCustomer } from "./customer-signup-api";

const appEnv = { apiBaseUrl: "https://api.example.test" };

function successEnvelope() {
  return {
    success: true,
    message: "Customer signup successful",
    data: {
      user: {
        id: "customer-1",
        name: "Sri Ram Hardware",
        email: "owner@example.test",
        phone: "9876543210",
        role: "customer",
        isActive: true,
        category: "C",
      },
      tokens: {
        accessToken: "access-token",
        refreshToken: "refresh-token",
      },
    },
  };
}

function requestData(config: InternalAxiosRequestConfig) {
  return typeof config.data === "string" ? JSON.parse(config.data) : config.data;
}

function createStorage() {
  let storedRefresh: string | null = null;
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

describe("signupCustomer API", () => {
  it("posts the backend customer-signup payload without auth refresh behavior", async () => {
    const apiClient = createApiClient({ appEnv });
    const calls: InternalAxiosRequestConfig[] = [];
    apiClient.raw.defaults.adapter = async (config) => {
      calls.push(config);
      return { data: successEnvelope(), status: 201, statusText: "Created", headers: {}, config };
    };

    const restored = await signupCustomer(apiClient, {
      name: "Sri Ram Hardware",
      phone: "9876543210",
      email: "owner@example.test",
      password: "password123",
      panOrGst: "29ABCDE1234F1Z5",
    });

    expect(restored).toEqual({
      user: expect.objectContaining({ id: "customer-1", role: "customer", isActive: true }),
      tokens: { accessToken: "access-token", refreshToken: "refresh-token" },
    });
    expect(calls[0]?.url).toBe("/auth/customer/signup");
    expect(requestData(calls[0] as InternalAxiosRequestConfig)).toEqual({
      name: "Sri Ram Hardware",
      phone: "9876543210",
      email: "owner@example.test",
      password: "password123",
      panOrGst: "29ABCDE1234F1Z5",
    });
    expect((calls[0] as InternalAxiosRequestConfig & { sessionAuth?: unknown }).sessionAuth).toEqual({
      skipAuthHeader: true,
      skipAuthRefresh: true,
      retryOnUnauthorized: false,
    });
  });

  it("omits empty optional PAN/GST from the backend payload", async () => {
    const apiClient = createApiClient({ appEnv });
    const calls: InternalAxiosRequestConfig[] = [];
    apiClient.raw.defaults.adapter = async (config) => {
      calls.push(config);
      return { data: successEnvelope(), status: 201, statusText: "Created", headers: {}, config };
    };

    await signupCustomer(apiClient, {
      name: "Sri Ram Hardware",
      phone: "9876543210",
      email: "owner@example.test",
      password: "password123",
    });

    expect(requestData(calls[0] as InternalAxiosRequestConfig)).toEqual({
      name: "Sri Ram Hardware",
      phone: "9876543210",
      email: "owner@example.test",
      password: "password123",
    });
  });

  it("normalizes malformed success responses", async () => {
    const apiClient = createApiClient({ appEnv });
    apiClient.raw.defaults.adapter = async (config) => ({ data: { success: true, message: "ok", data: {} }, status: 201, statusText: "Created", headers: {}, config });

    await expect(signupCustomer(apiClient, {
      name: "Sri Ram Hardware",
      phone: "9876543210",
      email: "owner@example.test",
      password: "password123",
    })).rejects.toMatchObject({ kind: "unknown" } satisfies Partial<NormalizedError>);
  });

  it("normalizes backend validation and conflict errors", async () => {
    const apiClient = createApiClient({ appEnv });
    apiClient.raw.defaults.adapter = async () => {
      throw new AxiosError("Request failed", undefined, undefined, undefined, {
        data: { success: false, message: "Customer account already exists", errors: [{ path: "email", message: "Email already exists" }] },
        status: 409,
        statusText: "Conflict",
        headers: {},
        config: { headers: new AxiosHeaders() } as InternalAxiosRequestConfig,
      });
    };

    await expect(signupCustomer(apiClient, {
      name: "Sri Ram Hardware",
      phone: "9876543210",
      email: "owner@example.test",
      password: "password123",
    })).rejects.toMatchObject({
      kind: "conflict",
      status: 409,
      message: "Customer account already exists",
      fieldErrors: [{ path: "email", message: "Email already exists" }],
    } satisfies Partial<NormalizedError>);
  });
});

describe("customer signup session establishment", () => {
  it("stores refresh token through secure storage and keeps access token memory-only", async () => {
    const { storage, getStoredRefresh } = createStorage();
    let memoryAccessToken: string | null = null;
    const user: AuthenticatedUser = { id: "customer-1", role: "customer", isActive: true, name: "Sri Ram Hardware" };
    const restored: SessionRestoreResult = {
      user,
      tokens: { accessToken: "access-token", refreshToken: "refresh-token" },
    };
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
    expect(controller.getState().status).toBe("AUTHENTICATED_CUSTOMER");
  });
});
