import { AxiosError } from "axios";

import type { RefreshTokenStorage } from "@/shared/storage";

import type { AccessTokenMemory } from "./session-controller.types";
import { SessionController, classifyAuthenticatedUser, type SessionAuthApi } from "./session-controller";
import type { AuthenticatedUser, SessionRestoreResult } from "./session-types";

const customerUser: AuthenticatedUser = {
  id: "customer-1",
  role: "customer",
  isActive: true,
  name: "Customer",
};

const activeSalespersonUser: AuthenticatedUser = {
  id: "salesperson-1",
  role: "salesperson",
  isActive: true,
  status: "active",
};

const pendingSalespersonUser: AuthenticatedUser = {
  id: "salesperson-2",
  role: "salesperson",
  isActive: true,
  status: "pending",
};

const blockedSalespersonUser: AuthenticatedUser = {
  id: "salesperson-3",
  role: "salesperson",
  isActive: false,
  status: "blocked",
};

const authResult = (user: AuthenticatedUser, suffix = "1"): SessionRestoreResult => ({
  user,
  tokens: { accessToken: `access-${suffix}`, refreshToken: `refresh-${suffix}` },
});
const authEnvelopeError = (status: number, message?: string): AxiosError =>
  new AxiosError("Request failed", undefined, undefined, undefined, {
    data: message === undefined ? { unexpected: true } : { success: false, message, errors: [] },
    status,
    statusText: "Auth Error",
    headers: {},
    config: { headers: {} } as never,
  });

type TestHarness = {
  controller: SessionController;
  storage: RefreshTokenStorage;
  memory: AccessTokenMemory;
  authApi: jest.Mocked<SessionAuthApi>;
  cacheClear: jest.Mock;
  getStoredRefresh: () => string | null;
  getMemoryAccess: () => string | null;
};

function createHarness(initialRefreshToken: string | null): TestHarness {
  let storedRefreshToken = initialRefreshToken;
  let memoryAccessToken: string | null = null;

  const storage: RefreshTokenStorage = {
    getRefreshToken: jest.fn(async () => ({ ok: true as const, value: storedRefreshToken })),
    setRefreshToken: jest.fn(async (token: string) => {
      storedRefreshToken = token;
      return { ok: true as const, value: null };
    }),
    deleteRefreshToken: jest.fn(async () => {
      storedRefreshToken = null;
      return { ok: true as const, value: null };
    }),
  };

  const memory: AccessTokenMemory = {
    get: jest.fn(() => memoryAccessToken),
    set: jest.fn((token) => {
      memoryAccessToken = token?.trim() ? token : null;
    }),
    clear: jest.fn(() => {
      memoryAccessToken = null;
    }),
  };

  const authApi: jest.Mocked<SessionAuthApi> = {
    refresh: jest.fn(),
    logout: jest.fn(),
  };
  const cacheClear = jest.fn();

  return {
    storage,
    memory,
    authApi,
    cacheClear,
    getStoredRefresh: () => storedRefreshToken,
    getMemoryAccess: () => memoryAccessToken,
    controller: new SessionController({
      storage,
      tokenMemory: memory,
      authApi,
      clearUserScopedCache: cacheClear,
      clearSelectedSalespersonCustomer: cacheClear,
    }),
  };
}

describe("SessionController bootstrap", () => {
  it("enters unauthenticated state when no refresh token exists", async () => {
    const harness = createHarness(null);

    await harness.controller.bootstrap();

    expect(harness.controller.getState()).toMatchObject({ status: "UNAUTHENTICATED", user: null });
    expect(harness.authApi.refresh).not.toHaveBeenCalled();
    expect(harness.getMemoryAccess()).toBeNull();
  });

  it("restores a customer session and stores only the rotated refresh token", async () => {
    const harness = createHarness("old-refresh");
    harness.authApi.refresh.mockResolvedValue(authResult(customerUser, "customer"));

    await harness.controller.bootstrap();

    expect(harness.authApi.refresh).toHaveBeenCalledWith("old-refresh");
    expect(harness.controller.getState()).toMatchObject({ status: "AUTHENTICATED_CUSTOMER", user: customerUser });
    expect(harness.getMemoryAccess()).toBe("access-customer");
    expect(harness.getStoredRefresh()).toBe("refresh-customer");
    expect(harness.getStoredRefresh()).not.toBe("access-customer");
  });

  it("restores an active salesperson session", async () => {
    const harness = createHarness("old-refresh");
    harness.authApi.refresh.mockResolvedValue(authResult(activeSalespersonUser, "salesperson"));

    await harness.controller.bootstrap();

    expect(harness.controller.getState()).toMatchObject({
      status: "AUTHENTICATED_SALESPERSON_ACTIVE",
      user: activeSalespersonUser,
    });
  });

  it("replaces rotated refresh tokens", async () => {
    const harness = createHarness("old-refresh");
    harness.authApi.refresh.mockResolvedValue(authResult(customerUser, "rotated"));

    await harness.controller.bootstrap();

    expect(harness.storage.setRefreshToken).toHaveBeenCalledWith("refresh-rotated");
    expect(harness.getStoredRefresh()).toBe("refresh-rotated");
  });

  it("restricts pending and blocked salespersons to hard-stop states", () => {
    expect(classifyAuthenticatedUser(pendingSalespersonUser).state).toMatchObject({
      status: "SALESPERSON_PENDING_INFORMATION",
    });
    expect(classifyAuthenticatedUser(blockedSalespersonUser).state).toMatchObject({
      status: "SALESPERSON_BLOCKED",
    });
  });

  it("cleans local session after invalid refresh", async () => {
    const harness = createHarness("invalid-refresh");
    harness.authApi.refresh.mockRejectedValue({ disposition: "expired", message: "Invalid refresh token" });

    await harness.controller.bootstrap();

    expect(harness.controller.getState()).toMatchObject({ status: "SESSION_EXPIRED" });
    expect(harness.getMemoryAccess()).toBeNull();
    expect(harness.getStoredRefresh()).toBeNull();
    expect(harness.cacheClear).toHaveBeenCalledTimes(2);
  });


  it("maps Axios-shaped pending salesperson refresh responses to the pending state", async () => {
    const harness = createHarness("refresh");
    harness.authApi.refresh.mockRejectedValue(authEnvelopeError(403, "Salesperson account is pending approval"));

    await harness.controller.bootstrap();

    expect(harness.controller.getState()).toMatchObject({
      status: "SALESPERSON_PENDING_INFORMATION",
      message: "Salesperson account is pending approval.",
    });
    expect(harness.getMemoryAccess()).toBeNull();
    expect(harness.getStoredRefresh()).toBeNull();
  });

  it("maps Axios-shaped blocked or inactive salesperson refresh responses to the blocked state", async () => {
    const harness = createHarness("refresh");
    harness.authApi.refresh.mockRejectedValue(authEnvelopeError(403, "Salesperson account is blocked"));

    await harness.controller.bootstrap();

    expect(harness.controller.getState()).toMatchObject({
      status: "SALESPERSON_BLOCKED",
      message: "Salesperson account is blocked or inactive.",
    });
    expect(harness.getMemoryAccess()).toBeNull();
    expect(harness.getStoredRefresh()).toBeNull();
  });

  it("does not overwrite pending or blocked hard-stop states with generic expiry", async () => {
    const pending = createHarness("refresh");
    pending.authApi.refresh.mockRejectedValue(authEnvelopeError(403, "Salesperson account is pending approval"));

    await pending.controller.refreshAccessToken().catch(() => undefined);
    await pending.controller.clearExpired("Session expired.");

    expect(pending.controller.getState()).toMatchObject({ status: "SALESPERSON_PENDING_INFORMATION" });
    expect(pending.getStoredRefresh()).toBeNull();
    expect(pending.getMemoryAccess()).toBeNull();

    const blocked = createHarness("refresh");
    blocked.authApi.refresh.mockRejectedValue(authEnvelopeError(403, "Salesperson account is blocked"));

    await blocked.controller.refreshAccessToken().catch(() => undefined);
    await blocked.controller.clearExpired("Session expired.");

    expect(blocked.controller.getState()).toMatchObject({ status: "SALESPERSON_BLOCKED" });
    expect(blocked.getStoredRefresh()).toBeNull();
    expect(blocked.getMemoryAccess()).toBeNull();
  });

  it("maps expired refresh responses to session expired without raw server detail", async () => {
    const harness = createHarness("refresh");
    harness.authApi.refresh.mockRejectedValue(authEnvelopeError(401, "Refresh token has expired at sensitive timestamp"));

    await harness.controller.bootstrap();

    expect(harness.controller.getState()).toMatchObject({
      status: "SESSION_EXPIRED",
      message: "Session expired.",
    });
    expect(JSON.stringify(harness.controller.getState())).not.toContain("sensitive timestamp");
  });

  it("fails closed for malformed authorization failures", async () => {
    const harness = createHarness("refresh");
    harness.authApi.refresh.mockRejectedValue(authEnvelopeError(403));

    await harness.controller.bootstrap();

    expect(harness.controller.getState()).toMatchObject({
      status: "SESSION_EXPIRED",
      message: "Session expired.",
    });
    expect(harness.getMemoryAccess()).toBeNull();
    expect(harness.getStoredRefresh()).toBeNull();
  });

  it("does not classify unknown salesperson authorization failures as blocked", async () => {
    const harness = createHarness("refresh");
    harness.authApi.refresh.mockRejectedValue(authEnvelopeError(403, "Salesperson authorization failed"));

    await harness.controller.bootstrap();

    expect(harness.controller.getState()).toMatchObject({
      status: "SESSION_EXPIRED",
      message: "Session expired.",
    });
    expect(harness.controller.getState()).not.toMatchObject({ status: "SALESPERSON_BLOCKED" });
    expect(harness.getMemoryAccess()).toBeNull();
    expect(harness.getStoredRefresh()).toBeNull();
  });

  it("clears tokens, query cache and selected customer state when entering blocked state", async () => {
    let storedRefreshToken: string | null = "stale-refresh";
    let memoryAccessToken: string | null = "stale-access";
    const clearUserScopedCache = jest.fn();
    const clearSelectedSalespersonCustomer = jest.fn();
    const storage: RefreshTokenStorage = {
      getRefreshToken: jest.fn(async () => ({ ok: true as const, value: storedRefreshToken })),
      setRefreshToken: jest.fn(async (token: string) => {
        storedRefreshToken = token;
        return { ok: true as const, value: null };
      }),
      deleteRefreshToken: jest.fn(async () => {
        storedRefreshToken = null;
        return { ok: true as const, value: null };
      }),
    };
    const controller = new SessionController({
      storage,
      tokenMemory: {
        get: () => memoryAccessToken,
        set: (token) => { memoryAccessToken = token; },
        clear: () => { memoryAccessToken = null; },
      },
      authApi: { refresh: jest.fn(), logout: jest.fn() },
      clearUserScopedCache,
      clearSelectedSalespersonCustomer,
    });

    await controller.enterSalespersonBlocked("Salesperson account is blocked or inactive.");

    expect(controller.getState()).toMatchObject({ status: "SALESPERSON_BLOCKED", user: null });
    expect(memoryAccessToken).toBeNull();
    expect(storedRefreshToken).toBeNull();
    expect(storage.deleteRefreshToken).toHaveBeenCalledTimes(1);
    expect(clearUserScopedCache).toHaveBeenCalledTimes(1);
    expect(clearSelectedSalespersonCustomer).toHaveBeenCalledTimes(1);
  });
  it("handles SecureStore read failure safely", async () => {
    const harness = createHarness("refresh");
    jest.mocked(harness.storage.getRefreshToken).mockResolvedValueOnce({ ok: false, error: new Error("denied") });

    await harness.controller.bootstrap();

    expect(harness.controller.getState()).toMatchObject({ status: "UNAUTHENTICATED" });
    expect(harness.authApi.refresh).not.toHaveBeenCalled();
  });

  it("fails closed and clears storage for unknown roles", async () => {
    const harness = createHarness("refresh");
    harness.authApi.refresh.mockResolvedValue(authResult({ id: "admin-1", role: "admin", isActive: true }, "admin"));

    await harness.controller.bootstrap();

    expect(harness.controller.getState()).toMatchObject({ status: "SESSION_EXPIRED" });
    expect(harness.getStoredRefresh()).toBeNull();
    expect(harness.getMemoryAccess()).toBeNull();
  });
});

describe("SessionController refresh and logout", () => {
  it("runs refresh as a single flight", async () => {
    const harness = createHarness("refresh");
    harness.authApi.refresh.mockResolvedValue(authResult(customerUser, "single"));

    const [first, second] = await Promise.all([
      harness.controller.refreshAccessToken(),
      harness.controller.refreshAccessToken(),
    ]);

    expect(first).toBe("access-single");
    expect(second).toBe("access-single");
    expect(harness.authApi.refresh).toHaveBeenCalledTimes(1);
  });

  it("rejects queued refresh callers and clears session when refresh fails", async () => {
    const harness = createHarness("refresh");
    harness.authApi.refresh.mockRejectedValue({ disposition: "expired", message: "Expired" });

    await expect(Promise.all([
      harness.controller.refreshAccessToken(),
      harness.controller.refreshAccessToken(),
    ])).rejects.toMatchObject({ disposition: "expired" });

    expect(harness.authApi.refresh).toHaveBeenCalledTimes(1);
    expect(harness.controller.getState()).toMatchObject({ status: "SESSION_EXPIRED" });
    expect(harness.getStoredRefresh()).toBeNull();
  });

  it("clears local session, query cache and selected customer state after logout even if remote logout fails", async () => {
    const harness = createHarness("refresh");
    harness.authApi.refresh.mockResolvedValue(authResult(customerUser, "logout"));
    jest.mocked(harness.authApi.logout!).mockRejectedValue(new Error("network"));

    await harness.controller.bootstrap();
    await harness.controller.logout();

    expect(harness.controller.getState()).toMatchObject({ status: "UNAUTHENTICATED" });
    expect(harness.getMemoryAccess()).toBeNull();
    expect(harness.getStoredRefresh()).toBeNull();
    expect(harness.cacheClear).toHaveBeenCalledTimes(2);
  });
});



describe("SessionController logout cleanup", () => {
  it("attempts server logout once and always clears local session when server logout fails", async () => {
    const harness = createHarness("refresh-token");
    jest
      .mocked(harness.authApi.logout!)
      .mockRejectedValue(new Error("network"));

    await harness.controller.logout();

    expect(harness.authApi.logout).toHaveBeenCalledTimes(1);
    expect(harness.authApi.logout).toHaveBeenCalledWith("refresh-token");
    expect(harness.controller.getState()).toMatchObject({ status: "UNAUTHENTICATED" });
    expect(harness.getMemoryAccess()).toBeNull();
    expect(harness.getStoredRefresh()).toBeNull();
    expect(harness.cacheClear).toHaveBeenCalled();
  });

  it("clears memory, cache, selected customer, and state when refresh-token deletion rejects", async () => {
    let storedRefreshToken: string | null = "refresh-token";
    let memoryAccessToken: string | null = "access-token";
    const storage: RefreshTokenStorage = {
      getRefreshToken: jest.fn(async () => ({ ok: true as const, value: storedRefreshToken })),
      setRefreshToken: jest.fn(async (token: string) => { storedRefreshToken = token; return { ok: true as const, value: null }; }),
      deleteRefreshToken: jest.fn(async () => { throw new Error("secure-store unavailable"); }),
    };
    const memory: AccessTokenMemory = {
      get: jest.fn(() => memoryAccessToken),
      set: jest.fn((token) => { memoryAccessToken = token?.trim() ? token : null; }),
      clear: jest.fn(() => { memoryAccessToken = null; }),
    };
    const authApi: jest.Mocked<SessionAuthApi> = { refresh: jest.fn(), logout: jest.fn() };
    const clearUserScopedCache = jest.fn();
    const clearSelectedSalespersonCustomer = jest.fn();
    const controller = new SessionController({ storage, tokenMemory: memory, authApi, clearUserScopedCache, clearSelectedSalespersonCustomer });

    await controller.logout();

    expect(storage.deleteRefreshToken).toHaveBeenCalledTimes(1);
    expect(memoryAccessToken).toBeNull();
    expect(clearUserScopedCache).toHaveBeenCalledTimes(1);
    expect(clearSelectedSalespersonCustomer).toHaveBeenCalledTimes(1);
    expect(controller.getState()).toMatchObject({ status: "UNAUTHENTICATED" });
    expect(storedRefreshToken).toBe("refresh-token");
  });
});
