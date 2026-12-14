import * as SecureStore from "expo-secure-store";

export const SECURE_STORE_KEYS = {
  refreshToken: "hardware.auth.refreshToken",
} as const;

export type SecureTokenStorageResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: Error };

const toError = (_error: unknown): Error => new Error("Secure storage operation failed");

export type RefreshTokenStorage = {
  getRefreshToken: () => Promise<SecureTokenStorageResult<string | null>>;
  setRefreshToken: (refreshToken: string) => Promise<SecureTokenStorageResult<null>>;
  deleteRefreshToken: () => Promise<SecureTokenStorageResult<null>>;
};

export const secureRefreshTokenStorage: RefreshTokenStorage = {
  async getRefreshToken() {
    try {
      return { ok: true, value: await SecureStore.getItemAsync(SECURE_STORE_KEYS.refreshToken) };
    } catch (error: unknown) {
      return { ok: false, error: toError(error) };
    }
  },

  async setRefreshToken(refreshToken: string) {
    try {
      await SecureStore.setItemAsync(SECURE_STORE_KEYS.refreshToken, refreshToken);
      return { ok: true, value: null };
    } catch (error: unknown) {
      return { ok: false, error: toError(error) };
    }
  },

  async deleteRefreshToken() {
    try {
      await SecureStore.deleteItemAsync(SECURE_STORE_KEYS.refreshToken);
      return { ok: true, value: null };
    } catch (error: unknown) {
      return { ok: false, error: toError(error) };
    }
  },
};
