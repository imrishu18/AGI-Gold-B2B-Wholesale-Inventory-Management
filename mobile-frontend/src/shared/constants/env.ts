export type AppEnv = {
  apiBaseUrl: string;
};

export type EnvValidationResult =
  | { ok: true; value: AppEnv }
  | { ok: false; message: string };

type EnvSource = {
  EXPO_PUBLIC_API_BASE_URL?: string;
  NODE_ENV?: string;
};

const parseUrl = (value: string): URL | null => {
  try {
    return new URL(value);
  } catch {
    return null;
  }
};

const isValidUrl = (value: string): boolean => {
  const parsed = parseUrl(value);
  return parsed?.protocol === "http:" || parsed?.protocol === "https:";
};

const hasEmbeddedCredentials = (value: string): boolean => {
  const parsed = parseUrl(value);
  return Boolean(parsed?.username || parsed?.password);
};

const isHttpsUrl = (value: string): boolean => {
  const parsed = parseUrl(value);
  return parsed?.protocol === "https:";
};

export function validateEnv(source: EnvSource = process.env): EnvValidationResult {
  const apiBaseUrl = source.EXPO_PUBLIC_API_BASE_URL?.trim() ?? "";

  if (!apiBaseUrl) {
    return {
      ok: false,
      message: "API base URL is not configured.",
    };
  }

  if (!isValidUrl(apiBaseUrl)) {
    return {
      ok: false,
      message: "API base URL must be a valid HTTP or HTTPS URL.",
    };
  }

  if (hasEmbeddedCredentials(apiBaseUrl)) {
    return {
      ok: false,
      message: "API base URL must not contain credentials.",
    };
  }

  if (source.NODE_ENV === "production" && !isHttpsUrl(apiBaseUrl)) {
    return {
      ok: false,
      message: "Production API base URL must use HTTPS.",
    };
  }

  return { ok: true, value: { apiBaseUrl } };
}

export const env = validateEnv();
