import { AxiosRequestConfig, AxiosResponse } from 'axios';
import { apiClient, apiUploadClient } from './client';
import { ApiSuccessResponse, ApiPaginatedResponse, PaginatedData } from './contracts';
import { normalizeApiError, NormalizedApiError, FieldError } from './errors';

/**
 * Validates the backend response envelope.
 */
function validateEnvelope<T>(response: AxiosResponse<ApiSuccessResponse<T>>): T {
  // If the backend returns HTTP 2xx but success: false, treat it as an error
  if (response.data && response.data.success === false) {
    const errorData = response.data as unknown as Record<string, unknown>;
    throw new NormalizedApiError(
      'VALIDATION_ERROR',
      (errorData.message as string) || 'An error occurred processing your request.',
      errorData.errors as FieldError[]
    );
  }

  // If the backend doesn't return the expected envelope, this is a malformed response
  if (!response.data || response.data.success === undefined) {
    throw new NormalizedApiError(
      'SERVER_ERROR',
      'Malformed response envelope from server.'
    );
  }

  const data = response.data.data;
  const meta = (response.data as unknown as { meta?: unknown; pagination?: unknown }).meta || 
               (response.data as unknown as { meta?: unknown; pagination?: unknown }).pagination;
  if (meta !== undefined && data && typeof data === 'object' && !Array.isArray(data)) {
    return { ...data, meta, pagination: meta };
  }

  return data;
}

/**
 * Validates a paginated backend response envelope.
 */
function validatePaginatedEnvelope<T>(
  response: AxiosResponse<ApiPaginatedResponse<T>>
): PaginatedData<T> {
  if (response.data && response.data.success === false) {
    const errorData = response.data as unknown as Record<string, unknown>;
    throw new NormalizedApiError(
      'VALIDATION_ERROR',
      (errorData.message as string) || 'An error occurred processing your request.',
      errorData.errors as FieldError[]
    );
  }

  if (!response.data || response.data.success === undefined || !response.data.meta) {
    throw new NormalizedApiError(
      'SERVER_ERROR',
      'Malformed paginated response envelope from server.'
    );
  }

  return {
    items: response.data.data,
    meta: response.data.meta,
  };
}

export function extractPaginationMeta(
  meta?: { page?: number; limit?: number; total?: number; totalPages?: number },
  fallbackLength: number = 0,
  fallbackLimit: number = 10
): { page: number; limit: number; total: number; totalPages: number; pageSize: number; totalCount: number } {
  if (!meta || typeof meta.page !== 'number' || typeof meta.limit !== 'number' || typeof meta.total !== 'number') {
    if (import.meta.env.DEV || import.meta.env.MODE === 'test') {
      console.error('Invalid or missing pagination metadata from server:', meta);
      throw new NormalizedApiError('SERVER_ERROR', 'Invalid or missing pagination metadata from server.');
    }
  }
  const page = meta?.page ?? 1;
  const limit = meta?.limit ?? fallbackLimit;
  const total = meta?.total ?? fallbackLength;
  const totalPages = meta?.totalPages ?? (Math.ceil(total / limit) || 1);
  return { page, limit, total, totalPages, pageSize: limit, totalCount: total };
}

export async function apiGet<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
  try {
    const response = await apiClient.get<ApiSuccessResponse<T>>(url, config);
    return validateEnvelope(response);
  } catch (error) {
    if (typeof error === 'object' && error !== null && (error as Record<string, unknown>).name === 'NormalizedApiError') throw error;
    throw normalizeApiError(error);
  }
}

export async function apiPaginatedGet<T>(
  url: string,
  config?: AxiosRequestConfig
): Promise<PaginatedData<T>> {
  try {
    const response = await apiClient.get<ApiPaginatedResponse<T>>(url, config);
    return validatePaginatedEnvelope(response);
  } catch (error) {
    if (typeof error === 'object' && error !== null && (error as Record<string, unknown>).name === 'NormalizedApiError') throw error;
    throw normalizeApiError(error);
  }
}

export async function apiPost<TRequest, TResponse>(
  url: string,
  data?: TRequest,
  config?: AxiosRequestConfig
): Promise<TResponse> {
  try {
    const response = await apiClient.post<ApiSuccessResponse<TResponse>>(url, data, config);
    return validateEnvelope(response);
  } catch (error) {
    if (typeof error === 'object' && error !== null && (error as Record<string, unknown>).name === 'NormalizedApiError') throw error;
    throw normalizeApiError(error);
  }
}

export async function apiPut<TRequest, TResponse>(
  url: string,
  data?: TRequest,
  config?: AxiosRequestConfig
): Promise<TResponse> {
  try {
    const response = await apiClient.put<ApiSuccessResponse<TResponse>>(url, data, config);
    return validateEnvelope(response);
  } catch (error) {
    if (typeof error === 'object' && error !== null && (error as Record<string, unknown>).name === 'NormalizedApiError') throw error;
    throw normalizeApiError(error);
  }
}

export async function apiDelete<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
  try {
    const response = await apiClient.delete<ApiSuccessResponse<T>>(url, config);
    return validateEnvelope(response);
  } catch (error) {
    if (typeof error === 'object' && error !== null && (error as Record<string, unknown>).name === 'NormalizedApiError') throw error;
    throw normalizeApiError(error);
  }
}

export async function apiUpload<TResponse>(
  url: string,
  data: FormData,
  config?: AxiosRequestConfig
): Promise<TResponse> {
  try {
    // We use apiUploadClient which has longer timeouts
    const response = await apiUploadClient.post<ApiSuccessResponse<TResponse>>(url, data, config);
    return validateEnvelope(response);
  } catch (error) {
    if (typeof error === 'object' && error !== null && (error as Record<string, unknown>).name === 'NormalizedApiError') throw error;
    throw normalizeApiError(error);
  }
}

export async function apiUploadPut<TResponse>(
  url: string,
  data: FormData,
  config?: AxiosRequestConfig
): Promise<TResponse> {
  try {
    const response = await apiUploadClient.put<ApiSuccessResponse<TResponse>>(url, data, config);
    return validateEnvelope(response);
  } catch (error) {
    if (typeof error === 'object' && error !== null && (error as Record<string, unknown>).name === 'NormalizedApiError') throw error;
    throw normalizeApiError(error);
  }
}
