import type { AppEnv } from "@/shared/constants/env";

export const API_VERSION_PATH = "/api/v1";
export const STANDARD_API_TIMEOUT_MS = 15_000;
export const UPLOAD_API_TIMEOUT_MS = 45_000;

const trimTrailingSlashes = (value: string): string => value.replace(/\/+$/, "");
const trimSlashes = (value: string): string => value.replace(/^\/+|\/+$/g, "");

export function buildApiBaseUrl(appEnv: AppEnv): string {
  const baseUrl = trimTrailingSlashes(appEnv.apiBaseUrl.trim());
  const apiPath = trimSlashes(API_VERSION_PATH);
  return `${baseUrl}/${apiPath}`;
}

export function buildRequestPath(path: string): string {
  const cleanPath = trimSlashes(path);
  return cleanPath ? `/${cleanPath}` : "/";
}
