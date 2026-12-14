import axios from 'axios';

export type ErrorType =
  | 'VALIDATION_ERROR'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'FILE_TOO_LARGE'
  | 'UNSUPPORTED_FILE_TYPE'
  | 'RATE_LIMITED'
  | 'SERVER_ERROR'
  | 'NETWORK_FAILURE'
  | 'TIMEOUT'
  | 'UNKNOWN_ERROR';

export interface FieldError {
  field: string;
  message: string;
}

export class NormalizedApiError extends Error {
  public type: ErrorType;
  public fieldErrors?: FieldError[];
  public requestId?: string;
  public code?: string;
  public data?: Record<string, unknown>;

  constructor(
    type: ErrorType,
    message: string,
    fieldErrors?: FieldError[],
    requestId?: string,
    code?: string,
    data?: Record<string, unknown>
  ) {
    super(message);
    this.name = 'NormalizedApiError';
    this.type = type;
    this.fieldErrors = fieldErrors;
    this.requestId = requestId;
    this.code = code;
    this.data = data;
    this.stack = undefined;
  }
}

export function messageForApiCode(
  code?: string,
  data?: Record<string, unknown>
): string | undefined {
  switch (code) {
    case 'QUANTITY_BELOW_RESERVED_STOCK': {
      const reservedQuantity = Number(data?.reservedQuantity);
      if (Number.isFinite(reservedQuantity)) {
        return `Physical stock cannot be reduced below the reserved quantity of ${reservedQuantity}.`;
      }
      return 'Physical stock cannot be reduced below the reserved quantity.';
    }
    case 'PRODUCT_HAS_ACTIVE_RESERVATIONS':
      return 'This product cannot be deleted while pending orders reserve its stock. Resolve or cancel the affected pending orders first.';
    case 'INSUFFICIENT_AVAILABLE_STOCK': {
      const product = typeof data?.productName === 'string' ? data.productName : 'Affected product';
      const requested = Number(data?.requestedQuantity);
      const available = Number(data?.availableQuantity);
      const parts = [product];
      if (Number.isFinite(requested)) parts.push(`Requested quantity: ${requested}`);
      if (Number.isFinite(available)) parts.push(`Available quantity: ${available}`);
      return parts.join('. ');
    }
    case 'RESERVATION_EXPIRED':
      return 'This reservation has expired and its stock was released.';
    case 'RESERVATION_NOT_ACTIVE':
      return 'This order no longer has an active stock reservation.';
    default:
      return undefined;
  }
}
function parseFieldErrors(data: unknown): FieldError[] | undefined {
  if (typeof data !== 'object' || data === null) return undefined;

  const errors = (data as Record<string, unknown>).errors;
  if (!Array.isArray(errors)) return undefined;

  const validErrors = errors
    .filter(
      (err): err is FieldError =>
        typeof err === 'object' &&
        err !== null &&
        typeof (err as Record<string, unknown>).field === 'string' &&
        typeof (err as Record<string, unknown>).message === 'string'
    )
    .map((err) => ({
      field: err.field,
      message: err.message,
    }));

  return validErrors.length > 0 ? validErrors : undefined;
}

export function normalizeApiError(error: unknown): NormalizedApiError {
  if (
    error instanceof NormalizedApiError ||
    (typeof error === 'object' &&
      error !== null &&
      (error as Record<string, unknown>).name === 'NormalizedApiError')
  ) {
    return error as NormalizedApiError;
  }
  if (!axios.isAxiosError(error)) {
    return new NormalizedApiError('UNKNOWN_ERROR', 'An unexpected error occurred.');
  }

  const requestId =
    typeof error.response?.headers?.['x-request-id'] === 'string'
      ? error.response.headers['x-request-id']
      : undefined;

  if (error.code === 'ECONNABORTED' || error.message?.toLowerCase().includes('timeout')) {
    return new NormalizedApiError('TIMEOUT', 'The request timed out.', undefined, requestId);
  }

  if (!error.response) {
    return new NormalizedApiError(
      'NETWORK_FAILURE',
      'Network request failed.',
      undefined,
      requestId
    );
  }

  const status = error.response.status;
  const responseData = error.response.data;

  let safeMessage = 'An error occurred processing your request.';
  if (
    typeof responseData === 'object' &&
    responseData !== null &&
    typeof (responseData as Record<string, unknown>).message === 'string'
  ) {
    safeMessage = (responseData as Record<string, unknown>).message as string;
  }

  const fieldErrors = parseFieldErrors(responseData);

  const code = (responseData as Record<string, unknown>).code as string | undefined;
  const data = (responseData as Record<string, unknown>).data as
    Record<string, unknown> | undefined;
  const mappedMessage = messageForApiCode(code, data);
  if (mappedMessage) safeMessage = mappedMessage;

  switch (status) {
    case 400:
      return new NormalizedApiError(
        'VALIDATION_ERROR',
        safeMessage,
        fieldErrors,
        requestId,
        code,
        data
      );
    case 401:
      return new NormalizedApiError('UNAUTHORIZED', safeMessage, undefined, requestId, code, data);
    case 403:
      return new NormalizedApiError('FORBIDDEN', safeMessage, undefined, requestId, code, data);
    case 404:
      return new NormalizedApiError('NOT_FOUND', safeMessage, undefined, requestId, code, data);
    case 409:
      return new NormalizedApiError('CONFLICT', safeMessage, fieldErrors, requestId, code, data);
    case 413:
      return new NormalizedApiError(
        'FILE_TOO_LARGE',
        safeMessage,
        undefined,
        requestId,
        code,
        data
      );
    case 415:
      return new NormalizedApiError(
        'UNSUPPORTED_FILE_TYPE',
        safeMessage,
        undefined,
        requestId,
        code,
        data
      );
    case 429:
      return new NormalizedApiError(
        'RATE_LIMITED',
        'Too many requests. Please try again later.',
        undefined,
        requestId
      );
    case 500:
    case 502:
    case 503:
    case 504:
      return new NormalizedApiError(
        'SERVER_ERROR',
        'A server error occurred.',
        undefined,
        requestId
      );
    default:
      return new NormalizedApiError('UNKNOWN_ERROR', safeMessage, undefined, requestId);
  }
}
