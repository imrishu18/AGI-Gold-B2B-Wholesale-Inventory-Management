import type { AxiosInstance, AxiosRequestConfig } from "axios";

import { parseSessionRestorePayload } from "./session-contracts";
import type { SessionAuthApi } from "./session-controller";

type SessionAwareConfig = AxiosRequestConfig & {
  sessionAuth?: { skipAuthHeader?: boolean; skipAuthRefresh?: boolean; retryOnUnauthorized?: boolean };
};

const skipRefreshConfig = (config: AxiosRequestConfig): SessionAwareConfig => ({
  ...config,
  sessionAuth: { skipAuthHeader: true, skipAuthRefresh: true, retryOnUnauthorized: false },
});

export function createSessionAuthApi(raw: AxiosInstance): SessionAuthApi {
  return {
    async refresh(refreshToken: string) {
      const response = await raw.request(
        skipRefreshConfig({
          method: "POST",
          url: "/auth/refresh-token",
          data: { refreshToken },
        }),
      );

      return parseSessionRestorePayload(response.data);
    },

    async logout(refreshToken: string) {
      await raw.request(
        skipRefreshConfig({
          method: "POST",
          url: "/auth/logout",
          data: { refreshToken },
        }),
      );
    },
  };
}
