import * as SecureStore from "expo-secure-store";

import { SECURE_STORE_KEYS, secureRefreshTokenStorage } from "./secure-token-storage";

jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));

const mockedSecureStore = SecureStore as jest.Mocked<typeof SecureStore>;

describe("secureRefreshTokenStorage", () => {
  beforeEach(() => {
    jest.resetAllMocks();
  });

  it("reads, writes, and deletes only the refresh-token key", async () => {
    mockedSecureStore.getItemAsync.mockResolvedValue("refresh-token");
    mockedSecureStore.setItemAsync.mockResolvedValue(undefined);
    mockedSecureStore.deleteItemAsync.mockResolvedValue(undefined);

    await expect(secureRefreshTokenStorage.getRefreshToken()).resolves.toEqual({ ok: true, value: "refresh-token" });
    await expect(secureRefreshTokenStorage.setRefreshToken("rotated-refresh-token")).resolves.toEqual({ ok: true, value: null });
    await expect(secureRefreshTokenStorage.deleteRefreshToken()).resolves.toEqual({ ok: true, value: null });

    expect(mockedSecureStore.getItemAsync).toHaveBeenCalledWith(SECURE_STORE_KEYS.refreshToken);
    expect(mockedSecureStore.setItemAsync).toHaveBeenCalledWith(SECURE_STORE_KEYS.refreshToken, "rotated-refresh-token");
    expect(mockedSecureStore.deleteItemAsync).toHaveBeenCalledWith(SECURE_STORE_KEYS.refreshToken);
  });

  it("normalizes SecureStore failures without exposing token values", async () => {
    mockedSecureStore.getItemAsync.mockRejectedValueOnce(new Error("read failed"));
    mockedSecureStore.setItemAsync.mockRejectedValueOnce(new Error("write failed for secret-token"));
    mockedSecureStore.deleteItemAsync.mockRejectedValueOnce("delete failed");

    await expect(secureRefreshTokenStorage.getRefreshToken()).resolves.toMatchObject({ ok: false, error: expect.any(Error) });
    const setResult = await secureRefreshTokenStorage.setRefreshToken("secret-token");
    await expect(secureRefreshTokenStorage.deleteRefreshToken()).resolves.toMatchObject({ ok: false, error: expect.any(Error) });

    expect(JSON.stringify(setResult)).not.toContain("secret-token");
  });
});
