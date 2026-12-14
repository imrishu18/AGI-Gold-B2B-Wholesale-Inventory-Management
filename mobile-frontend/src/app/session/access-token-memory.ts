let accessToken: string | null = null;

export const accessTokenMemory = {
  get(): string | null {
    return accessToken;
  },

  set(token: string | null): void {
    accessToken = token?.trim() ? token : null;
  },

  clear(): void {
    accessToken = null;
  },
};
