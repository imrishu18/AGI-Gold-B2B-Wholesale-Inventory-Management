export type AccessTokenMemory = {
  get: () => string | null;
  set: (token: string | null) => void;
  clear: () => void;
};
