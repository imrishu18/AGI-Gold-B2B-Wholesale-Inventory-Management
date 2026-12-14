import { createContext, PropsWithChildren, useContext, useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";

import { createApiClient, type ApiClient } from "@/shared/api";
import type { AppEnv } from "@/shared/constants/env";
import { secureRefreshTokenStorage, type RefreshTokenStorage } from "@/shared/storage";

import { accessTokenMemory } from "./access-token-memory";
import { createSessionAuthApi } from "./session-api";
import { SessionController, type SessionAuthApi } from "./session-controller";
import type { SessionState } from "./session-types";

export type SessionContextValue = {
  state: SessionState;
  apiClient: ApiClient;
  logout: () => Promise<void>;
  refreshAccessToken: () => Promise<string>;
  establishSession: (restored: import("./session-types").SessionRestoreResult) => Promise<void>;
  updateCurrentUser?: (patch: Partial<import("./session-types").AuthenticatedUser>) => void;
  enterSalespersonPending: (message?: string) => Promise<void>;
  enterSalespersonBlocked: (message?: string) => Promise<void>;
  getAccessToken: () => string | null;
};

type SessionProviderProps = PropsWithChildren<{
  appEnv: AppEnv;
  storage?: RefreshTokenStorage;
  authApi?: SessionAuthApi;
  apiClient?: ApiClient;
  clearSelectedSalespersonCustomer?: () => void | Promise<void>;
}>;

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({
  appEnv,
  storage = secureRefreshTokenStorage,
  authApi,
  apiClient: apiClientOverride,
  clearSelectedSalespersonCustomer,
  children,
}: SessionProviderProps) {
  const queryClient = useQueryClient();

  const sessionObjects = useMemo(() => {
    let controller: SessionController;
    const apiClient = apiClientOverride ?? createApiClient({
      appEnv,
      getAccessToken: () => accessTokenMemory.get(),
      refreshAccessToken: () => controller.refreshAccessToken(),
      onSessionExpired: () => controller.clearExpired("Session expired."),
    });

    controller = new SessionController({
      storage,
      tokenMemory: accessTokenMemory,
      authApi: authApi ?? createSessionAuthApi(apiClient.raw),
      clearUserScopedCache: async () => {
        await queryClient.cancelQueries();
        queryClient.clear();
      },
      clearSelectedSalespersonCustomer,
    });

    return { controller, apiClient };
  }, [appEnv, apiClientOverride, authApi, clearSelectedSalespersonCustomer, queryClient, storage]);

  const [state, setState] = useState<SessionState>(() => sessionObjects.controller.getState());

  useEffect(() => sessionObjects.controller.subscribe(setState), [sessionObjects.controller]);

  useEffect(() => {
    void sessionObjects.controller.bootstrap();
  }, [sessionObjects.controller]);

  const value = useMemo<SessionContextValue>(
    () => ({
      state,
      apiClient: sessionObjects.apiClient,
      logout: () => sessionObjects.controller.logout(),
      refreshAccessToken: () => sessionObjects.controller.refreshAccessToken(),
      establishSession: (restored) => sessionObjects.controller.establishSession(restored),
      updateCurrentUser: (patch) => sessionObjects.controller.updateCurrentUser(patch),
      enterSalespersonPending: (message) => sessionObjects.controller.enterSalespersonPending(message),
      enterSalespersonBlocked: (message) => sessionObjects.controller.enterSalespersonBlocked(message),
      getAccessToken: () => sessionObjects.controller.getAccessToken(),
    }),
    [sessionObjects.apiClient, sessionObjects.controller, state],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const value = useContext(SessionContext);

  if (!value) {
    throw new Error("useSession must be used within SessionProvider");
  }

  return value;
}
