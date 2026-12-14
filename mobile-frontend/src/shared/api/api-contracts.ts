export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export type PrimitiveQueryValue = string | number | boolean | null | undefined;

export type QueryParams = Record<string, PrimitiveQueryValue | PrimitiveQueryValue[]>;

export type ValidationErrorItem = {
  path?: string;
  message: string;
  code?: string | null;
};

export type PaginationMeta = {
  page?: number;
  limit?: number;
  total?: number;
  totalPages?: number;
  hasNextPage?: boolean;
  hasPreviousPage?: boolean;
};

export type ApiMeta = PaginationMeta & Record<string, unknown>;

export type ApiResponse<T> = {
  success: true;
  message: string;
  data: T;
  meta?: ApiMeta | null;
};

export type ApiErrorResponse = {
  success: false;
  message: string;
  errors: ValidationErrorItem[];
  statusCode?: number | null;
  code?: string | null;
  details?: unknown;
};

export type NormalizedErrorKind =
  | "validation"
  | "authentication"
  | "authorization"
  | "not_found"
  | "conflict"
  | "rate_limit"
  | "upload_too_large"
  | "external_service"
  | "network"
  | "timeout"
  | "server"
  | "unknown";

export type DiagnosticCause = {
  code?: string;
  status?: number;
  message?: string;
};

export type NormalizedError = {
  kind: NormalizedErrorKind;
  status?: number;
  message: string;
  fieldErrors: ValidationErrorItem[];
  retryable: boolean;
  code?: string;
  details?: unknown;
  diagnosticCause?: DiagnosticCause;
};

export type ApiRequestAuthPolicy = {
  skipAuthHeader?: boolean;
  skipAuthRefresh?: boolean;
  retryOnUnauthorized?: boolean;
};

export type ApiRequestConfig = {
  method: HttpMethod;
  url: string;
  params?: QueryParams;
  data?: unknown;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  timeoutMs?: number;
  auth?: ApiRequestAuthPolicy;
};

export type ApiUploadConfig = Omit<ApiRequestConfig, "timeoutMs"> & {
  timeoutMs?: number;
  contentType?: string;
};

export type AccessTokenGetter = () => string | null | undefined | Promise<string | null | undefined>;
