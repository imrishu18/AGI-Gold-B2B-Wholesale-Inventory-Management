import { QueryClient } from "@tanstack/react-query";

import type { NormalizedError } from "@/shared/api";
import { getRetryDelayMs, shouldRetryRequest } from "@/shared/api/request-policy";

export type QueryRetryError = Partial<NormalizedError> & {
  status?: number;
  response?: {
    status?: number;
  };
};

export const getErrorStatus = (error: unknown): number | undefined => {
  if (typeof error !== "object" || error === null) return undefined;
  const maybeError = error as QueryRetryError;
  return maybeError.status ?? maybeError.response?.status;
};

const normalizeQueryRetryError = (error: unknown): NormalizedError => {
  if (typeof error === "object" && error !== null && "kind" in error && "message" in error && "retryable" in error) {
    return error as NormalizedError;
  }

  const status = getErrorStatus(error);
  return {
    kind: status && status >= 500 ? "server" : "unknown",
    status,
    message: "Request failed.",
    fieldErrors: [],
    retryable: status === 408 || status === 429 || (typeof status === "number" && status >= 500),
  };
};

export const shouldRetryQuery = (failureCount: number, error: unknown): boolean =>
  shouldRetryRequest({
    method: "GET",
    operation: "query",
    error: normalizeQueryRetryError(error),
    failureCount,
  });

export const createAppQueryClient = (): QueryClient =>
  new QueryClient({
    defaultOptions: {
      queries: {
        retry: shouldRetryQuery,
        retryDelay: getRetryDelayMs,
        refetchOnMount: false,
        refetchOnReconnect: true,
        refetchOnWindowFocus: false,
        staleTime: 30_000,
      },
      mutations: {
        retry: false,
      },
    },
  });