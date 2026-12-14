import { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from "axios";

import { SessionController } from "@/app/session";
import { createApiClient, type NormalizedError } from "@/shared/api";
import type { RefreshTokenStorage } from "@/shared/storage";

import { signupSalesperson } from "./salesperson-signup-api";

const appEnv = { apiBaseUrl: "https://api.example.test" };

function successEnvelope() {
  return {
    success: true,
    message: "Salesperson signup successful; account is pending approval",
    data: {
      user: {
        id: "salesperson-1",
        name: "Rakesh Sharma",
        email: "sales@example.test",
        phone: "9876543210",
        role: "salesperson",
        status: "pending",
        isActive: true,
      },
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

describe("signupSalesperson API", () => {
  it("posts the backend salesperson-signup payload without auth header refresh behavior", async () => {
    const apiClient = createApiClient({ appEnv });
    const calls: InternalAxiosRequestConfig[] = [];
    apiClient.raw.defaults.adapter = async (config) => {
      calls.push(config);
      return { data: successEnvelope(), status: 201, statusText: "Created", headers: {}, config };
    };

    const result = await signupSalesperson(apiClient, {
      name: "Rakesh Sharma",
      phone: "9876543210",
      email: "sales@example.test",
      password: "password123",
    });

    expect(result).toEqual({
      user: expect.objectContaining({ id: "salesperson-1", role: "salesperson", status: "pending", isActive: true }),
    });
    expect(calls[0]?.url).toBe("/auth/salesperson/signup");
    expect(requestData(calls[0] as InternalAxiosRequestConfig)).toEqual({
      name: "Rakesh Sharma",
      phone: "9876543210",
      email: "sales@example.test",
      password: "password123",
    });
    expect((calls[0] as InternalAxiosRequestConfig & { sessionAuth?: unknown }).sessionAuth).toEqual({
      skipAuthHeader: true,
      skipAuthRefresh: true,
      retryOnUnauthorized: false,
    });
  });

  it("normalizes malformed no-token success responses", async () => {
    const apiClient = createApiClient({ appEnv });
    apiClient.raw.defaults.adapter = async (config) => ({ data: { success: true, message: "ok", data: {} }, status: 201, statusText: "Created", headers: {}, config });

    await expect(signupSalesperson(apiClient, {
      name: "Rakesh Sharma",
      phone: "9876543210",
      email: "sales@example.test",
      password: "password123",
    })).rejects.toMatchObject({ kind: "unknown" } satisfies Partial<NormalizedError>);
  });

  it("normalizes backend validation and conflict errors", async () => {
    const apiClient = createApiClient({ appEnv });
    apiClient.raw.defaults.adapter = async () => {
      throw new AxiosError("Request failed", undefined, undefined, undefined, {
        data: { success: false, message: "Salesperson account already exists", errors: [{ path: "email", message: "Email already exists" }] },
        status: 409,
        statusText: "Conflict",
        headers: {},
        config: { headers: new AxiosHeaders() } as InternalAxiosRequestConfig,
      });
    };

    await expect(signupSalesperson(apiClient, {
      name: "Rakesh Sharma",
      phone: "9876543210",
      email: "sales@example.test",
      password: "password123",
    })).rejects.toMatchObject({
      kind: "conflict",
      status: 409,
      message: "Salesperson account already exists",
      fieldErrors: [{ path: "email", message: "Email already exists" }],
    } satisfies Partial<NormalizedError>);
  });
});

describe("salesperson signup pending session behavior", () => {
  it("clears stale tokens and keeps protected session unavailable after signup", async () => {
    const { storage, getStoredRefresh } = createStorage("stale-refresh");
    let memoryAccessToken: string | null = "stale-access";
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

    await controller.enterSalespersonPending("Your salesperson account request has been submitted. You can login after admin approval.");

    expect(controller.getState()).toMatchObject({
      status: "SALESPERSON_PENDING_INFORMATION",
      user: null,
      message: "Your salesperson account request has been submitted. You can login after admin approval.",
    });
    expect(controller.getAccessToken()).toBeNull();
    expect(memoryAccessToken).toBeNull();
    expect(getStoredRefresh()).toBeNull();
  });
});