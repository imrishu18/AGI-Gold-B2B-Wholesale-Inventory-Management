import type { HttpMethod, NormalizedError } from "./api-contracts";

export type RequestOperation = "query" | "mutation" | "order_creation" | "upload";

export type RetryDecisionInput = {
  method: HttpMethod;
  operation: RequestOperation;
  error: NormalizedError;
  failureCount: number;
};

const NEVER_RETRY_STATUSES = new Set([400, 401, 403, 404, 409, 413, 422]);
const MAX_SAFE_GET_RETRIES = 2;

export function isSafeGetRequest(method: HttpMethod, operation: RequestOperation): boolean {
  return method === "GET" && operation === "query";
}

export function shouldRetryRequest(input: RetryDecisionInput): boolean {
  const { method, operation, error, failureCount } = input;

  if (typeof error.status === "number" && NEVER_RETRY_STATUSES.has(error.status)) {
    return false;
  }

  if (operation === "order_creation" || operation === "upload" || operation === "mutation") {
    return false;
  }

  if (!isSafeGetRequest(method, operation)) {
    return false;
  }

  return error.retryable && failureCount < MAX_SAFE_GET_RETRIES;
}

export function getRetryDelayMs(failureCount: number): number {
  return Math.min(1000 * 2 ** Math.max(failureCount - 1, 0), 4000);
}
