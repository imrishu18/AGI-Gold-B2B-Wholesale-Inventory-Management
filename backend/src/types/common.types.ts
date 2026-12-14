export type NodeEnv = "development" | "test" | "production";

export interface ApiSuccessResponse<T> {
  success: true;
  message: string;
  data: T;
  meta?: unknown;
}

export interface ApiErrorResponse {
  success: false;
  message: string;
  errors: unknown[];
}
