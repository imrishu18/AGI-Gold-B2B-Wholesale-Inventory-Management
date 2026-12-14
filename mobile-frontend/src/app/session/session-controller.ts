import type { RefreshTokenStorage } from "@/shared/storage";

import type { AccessTokenMemory } from "./session-controller.types";
import type {
  AuthenticatedUser,
  RefreshFailure,
  SessionListener,
  SessionRestoreResult,
  SessionState,
  TokenPair,
} from "./session-types";

export type SessionAuthApi = {
  refresh: (refreshToken: string) => Promise<SessionRestoreResult>;
  logout?: (refreshToken: string) => Promise<void>;
};

export type SessionControllerOptions = {
  storage: RefreshTokenStorage;
  tokenMemory: AccessTokenMemory;
  authApi: SessionAuthApi;
  clearUserScopedCache: () => void | Promise<void>;
  clearSelectedSalespersonCustomer?: () => void | Promise<void>;
};

const bootstrapping = (): SessionState => ({ status: "BOOTSTRAPPING", user: null, isRefreshing: false });
const unauthenticated = (): SessionState => ({ status: "UNAUTHENTICATED", user: null, isRefreshing: false });
const expired = (message?: string): SessionState => ({ status: "SESSION_EXPIRED", user: null, isRefreshing: false, message });

const isRefreshFailure = (error: unknown): error is RefreshFailure =>
  typeof error === "object" && error !== null && "disposition" in error;

const getErrorStatus = (error: unknown): number | undefined => {
  if (typeof error !== "object" || error === null) return undefined;
  const value = error as { status?: number; response?: { status?: number }; kind?: string };
  return value.status ?? value.response?.status;
};

const getEnvelopeMessage = (error: unknown): string | undefined => {
  if (typeof error !== "object" || error === null) return undefined;
  const data = (error as { response?: { data?: unknown } }).response?.data;
  if (typeof data !== "object" || data === null) return undefined;
  const message = (data as { message?: unknown }).message;
  return typeof message === "string" ? message : undefined;
};

const getErrorMessage = (error: unknown): string | undefined => {
  const envelopeMessage = getEnvelopeMessage(error);
  if (envelopeMessage) return envelopeMessage;

  if (typeof error === "object" && error !== null && "message" in error) {
    const message = (error as { message?: unknown }).message;
    return typeof message === "string" ? message : undefined;
  }

  return error instanceof Error ? error.message : undefined;
};

const failureFromError = (error: unknown): RefreshFailure => {
  if (isRefreshFailure(error)) return error;

  const status = getErrorStatus(error);
  const message = getErrorMessage(error);
  const lowered = message?.toLowerCase() ?? "";

  if (status === 403 && lowered.includes("salesperson") && lowered.includes("pending")) {
    return { disposition: "pending", message: "Salesperson account is pending approval." };
  }

  if (
    status === 403 &&
    lowered.includes("salesperson") &&
    (lowered.includes("blocked") || lowered.includes("inactive") || lowered.includes("not active"))
  ) {
    return { disposition: "blocked", message: "Salesperson account is blocked or inactive." };
  }

  if (status === 401) return { disposition: "expired", message: "Session expired." };
  if (status === 403) return { disposition: "expired", message: "Session expired." };
  return { disposition: "fatal", message: "Session expired." };
};

const hasUsableTokens = (tokens: TokenPair): boolean =>
  Boolean(tokens.accessToken.trim() && tokens.refreshToken.trim());

export type ClassifiedSession = {
  state: SessionState;
  protectedSession: boolean;
};

export function classifyAuthenticatedUser(user: AuthenticatedUser): ClassifiedSession {
  if (!user.id.trim()) {
    return { state: expired("Invalid user profile."), protectedSession: false };
  }

  if (user.role === "customer") {
    if (user.isActive === true) {
      return {
        state: { status: "AUTHENTICATED_CUSTOMER", user: { ...user, role: "customer", isActive: true }, isRefreshing: false },
        protectedSession: true,
      };
    }
    return { state: expired("Customer account is inactive."), protectedSession: false };
  }

  if (user.role === "salesperson") {
    if (user.status === "active" && user.isActive === true) {
      return {
        state: {
          status: "AUTHENTICATED_SALESPERSON_ACTIVE",
          user: { ...user, role: "salesperson", status: "active", isActive: true },
          isRefreshing: false,
        },
        protectedSession: true,
      };
    }

    if (user.status === "pending") {
      return {
        state: {
          status: "SALESPERSON_PENDING_INFORMATION",
          user: { ...user, role: "salesperson", status: "pending", isActive: user.isActive === true },
          isRefreshing: false,
        },
        protectedSession: false,
      };
    }

    if (user.status === "blocked") {
      return {
        state: {
          status: "SALESPERSON_BLOCKED",
          user: { ...user, role: "salesperson", status: "blocked", isActive: user.isActive === true },
          isRefreshing: false,
        },
        protectedSession: false,
      };
    }
  }

  return { state: expired("Unsupported account type."), protectedSession: false };
}

export class SessionController {
  private state: SessionState = bootstrapping();
  private refreshPromise: Promise<string> | null = null;
  private listeners = new Set<SessionListener>();

  constructor(private readonly options: SessionControllerOptions) {}

  getState(): SessionState {
    return this.state;
  }

  getAccessToken(): string | null {
    return this.options.tokenMemory.get();
  }

  subscribe(listener: SessionListener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => this.listeners.delete(listener);
  }

  async bootstrap(): Promise<void> {
    this.setState(bootstrapping());
    const stored = await this.options.storage.getRefreshToken();

    if (!stored.ok) {
      await this.clearLocalSession(unauthenticated());
      return;
    }

    if (!stored.value) {
      this.options.tokenMemory.clear();
      this.setState(unauthenticated());
      return;
    }

    try {
      await this.restoreWithRefreshToken(stored.value);
    } catch (error: unknown) {
      await this.applyRefreshFailure(failureFromError(error));
    }
  }

  async refreshAccessToken(): Promise<string> {
    if (this.refreshPromise) return this.refreshPromise;

    this.refreshPromise = this.runRefresh().finally(() => {
      this.refreshPromise = null;
    });

    return this.refreshPromise;
  }

  async establishSession(restored: SessionRestoreResult): Promise<void> {
    await this.applyRestoredSession(restored);
  }

  updateCurrentUser(patch: Partial<AuthenticatedUser>): void {
    if (this.state.user === null) return;

    this.setState({
      ...this.state,
      user: { ...this.state.user, ...patch, id: this.state.user.id, role: this.state.user.role },
    } as SessionState);
  }

  async logout(): Promise<void> {
    const stored = await this.options.storage.getRefreshToken();

    try {
      if (stored.ok && stored.value && this.options.authApi.logout) {
        await this.options.authApi.logout(stored.value);
      }
    } catch {
      // Local cleanup is authoritative even if remote logout fails.
    }

    await this.clearLocalSession(unauthenticated());
  }

  async clearExpired(message?: string): Promise<void> {
    if (
      this.state.status === "SESSION_EXPIRED" ||
      this.state.status === "SALESPERSON_PENDING_INFORMATION" ||
      this.state.status === "SALESPERSON_BLOCKED"
    ) {
      return;
    }

    await this.clearLocalSession(expired(message));
  }

  async enterSalespersonPending(message = "Salesperson account is pending approval."): Promise<void> {
    await this.clearLocalSession({ status: "SALESPERSON_PENDING_INFORMATION", user: null, isRefreshing: false, message });
  }

  async enterSalespersonBlocked(message = "Salesperson account is blocked or inactive."): Promise<void> {
    await this.clearLocalSession({ status: "SALESPERSON_BLOCKED", user: null, isRefreshing: false, message });
  }

  private async runRefresh(): Promise<string> {
    this.setState({ ...this.state, isRefreshing: true } as SessionState);
    const stored = await this.options.storage.getRefreshToken();

    if (!stored.ok || !stored.value) {
      await this.clearLocalSession(expired("Session expired."));
      throw { disposition: "expired", message: "Refresh token missing." } satisfies RefreshFailure;
    }

    try {
      const restored = await this.restoreWithRefreshToken(stored.value);
      return restored.tokens.accessToken;
    } catch (error: unknown) {
      await this.applyRefreshFailure(failureFromError(error));
      throw error;
    }
  }

  private async restoreWithRefreshToken(refreshToken: string): Promise<SessionRestoreResult> {
    const restored = await this.options.authApi.refresh(refreshToken);
    await this.applyRestoredSession(restored);
    return restored;
  }

  private async applyRestoredSession(restored: SessionRestoreResult): Promise<void> {
    if (!hasUsableTokens(restored.tokens)) {
      throw { disposition: "expired", message: "Invalid token response." } satisfies RefreshFailure;
    }

    const classified = classifyAuthenticatedUser(restored.user);

    if (!classified.protectedSession) {
      this.options.tokenMemory.clear();
      await this.options.storage.deleteRefreshToken();
      await this.clearUserState();
      this.setState(classified.state);
      return;
    }

    const stored = await this.options.storage.setRefreshToken(restored.tokens.refreshToken);

    if (!stored.ok) {
      await this.clearLocalSession(expired("Secure storage is unavailable."));
      throw { disposition: "fatal", message: "Unable to store refresh token." } satisfies RefreshFailure;
    }

    this.options.tokenMemory.set(restored.tokens.accessToken);
    this.setState(classified.state);
  }

  private async applyRefreshFailure(failure: RefreshFailure): Promise<void> {
    if (failure.disposition === "blocked") {
      await this.clearLocalSession({
        status: "SALESPERSON_BLOCKED",
        user: null,
        isRefreshing: false,
        message: failure.message,
      });
      return;
    }

    if (failure.disposition === "pending") {
      await this.clearLocalSession({
        status: "SALESPERSON_PENDING_INFORMATION",
        user: null,
        isRefreshing: false,
        message: failure.message,
      });
      return;
    }

    await this.clearLocalSession(expired(failure.message));
  }

  private async clearLocalSession(nextState: SessionState): Promise<void> {
    this.options.tokenMemory.clear();
    try {
      await this.options.storage.deleteRefreshToken();
    } catch {
      // Local memory, cache, selected customer, and navigation state still clear below.
    }
    await this.clearUserState();
    this.setState(nextState);
  }

  private async clearUserState(): Promise<void> {
    await this.options.clearUserScopedCache();
    await this.options.clearSelectedSalespersonCustomer?.();
  }

  private setState(state: SessionState): void {
    this.state = state;
    this.listeners.forEach((listener) => listener(state));
  }
}
