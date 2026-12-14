import { AxiosError, CanceledError, isAxiosError, isCancel } from "axios";

import type {
  NormalizedError,
  NormalizedErrorKind,
  ValidationErrorItem,
} from "./api-contracts";
import { ApiParseError, parseApiError, parseValidationErrors } from "./api-parsing";

const NON_RETRYABLE_STATUSES = new Set([400, 401, 403, 404, 409, 413, 422]);

const defaultMessageByKind: Record<NormalizedErrorKind, string> = {
  validation: "Please check the highlighted fields.",
  authentication: "Please sign in again.",
  authorization: "You do not have permission to perform this action.",
  not_found: "The requested resource was not found.",
  conflict: "This request conflicts with the current server state.",
  rate_limit: "Too many requests. Please try again later.",
  upload_too_large: "The selected file is too large.",
  external_service: "A required service is temporarily unavailable.",
  network: "Network connection failed. Please check your internet connection.",
  timeout: "The request timed out. Please try again.",
  server: "Server error. Please try again later.",
  unknown: "Something went wrong. Please try again.",
};

const kindForStatus = (status?: number): NormalizedErrorKind => {
  switch (status) {
    case 400:
    case 422:
      return "validation";
    case 401:
      return "authentication";
    case 403:
      return "authorization";
    case 404:
      return "not_found";
    case 409:
      return "conflict";
    case 413:
      return "upload_too_large";
    case 429:
      return "rate_limit";
    case 502:
    case 503:
    case 504:
      return "external_service";
    default:
      if (typeof status === "number" && status >= 500) {
        return "server";
      }
      return "unknown";
  }
};

const isSafeServerMessage = (kind: NormalizedErrorKind): boolean =>
  kind !== "server" && kind !== "external_service" && kind !== "unknown";

const isRetryable = (kind: NormalizedErrorKind, status?: number): boolean => {
  if (typeof status === "number" && NON_RETRYABLE_STATUSES.has(status)) {
    return false;
  }

  return kind === "network" || kind === "timeout" || kind === "rate_limit" || kind === "external_service" || kind === "server";
};

const diagnosticMessage = (error: unknown): string | undefined => {
  if (error instanceof Error) {
    return error.message;
  }

  if (typeof error === "string") {
    return error;
  }

  return undefined;
};

const toDiagnosticCause = (error: unknown, status?: number): NormalizedError["diagnosticCause"] => {
  if (typeof __DEV__ !== "boolean" || !__DEV__) {
    return undefined;
  }

  const code = isAxiosError(error) && typeof error.code === "string" ? error.code : undefined;
  const message = diagnosticMessage(error);

  return {
    ...(code ? { code } : {}),
    ...(typeof status === "number" ? { status } : {}),
    ...(message ? { message } : {}),
  };
};

const normalized = (
  kind: NormalizedErrorKind,
  options: {
    status?: number;
    message?: string;
    fieldErrors?: ValidationErrorItem[];
    cause?: unknown;
    retryable?: boolean;
    code?: string | null;
    details?: unknown;
  } = {},
): NormalizedError => {
  const diagnosticCause = toDiagnosticCause(options.cause, options.status);

  return {
    kind,
    ...(typeof options.status === "number" ? { status: options.status } : {}),
    message: options.message ?? defaultMessageByKind[kind],
    fieldErrors: options.fieldErrors ?? [],
    retryable: options.retryable ?? isRetryable(kind, options.status),
    ...(options.code ? { code: options.code } : {}),
    ...(options.details !== undefined ? { details: options.details } : {}),
    ...(diagnosticCause ? { diagnosticCause } : {}),
  };
};

export function isRequestCanceled(error: unknown): boolean {
  return isCancel(error) || error instanceof CanceledError;
}

export function normalizeApiError(error: unknown): NormalizedError {
  if (isRequestCanceled(error)) {
    return normalized("network", {
      message: "Request was cancelled.",
      cause: error,
      retryable: false,
    });
  }

  if (error instanceof ApiParseError) {
    return normalized("unknown", { cause: error });
  }

  if (!isAxiosError(error)) {
    return normalized("unknown", { cause: error });
  }

  if (error.code === AxiosError.ETIMEDOUT || error.code === "ECONNABORTED") {
    return normalized("timeout", { cause: error });
  }

  if (!error.response) {
    return normalized("network", { cause: error });
  }

  const status = error.response.status;
  const kind = kindForStatus(status);
  const parsed = parseApiError(error.response.data);
  const fieldErrors = parsed?.errors ?? parseValidationErrors(error.response.data);
  const safeServerMessage = parsed?.message && isSafeServerMessage(kind) ? parsed.message : undefined;

  return normalized(kind, {
    status,
    message: safeServerMessage,
    fieldErrors,
    cause: error,
    code: parsed?.code,
    details: parsed?.details,
  });
}
