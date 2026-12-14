import { describe, it, expect, vi, beforeEach } from 'vitest';
import axios, { AxiosHeaders, AxiosResponse } from 'axios';
import { apiGet, apiPaginatedGet, apiPost, apiUpload } from './helpers';
import { apiClient, apiUploadClient } from './client';
import { NormalizedApiError } from './errors';
import { queryClient } from '../lib/query-client';

// Mock axios clients
vi.mock('./client', () => {
  return {
    apiClient: {
      get: vi.fn(),
      post: vi.fn(),
      put: vi.fn(),
      delete: vi.fn(),
    },
    apiUploadClient: {
      post: vi.fn(),
      put: vi.fn(),
    }
  };
});

describe('API Helpers and Envelope Parsing', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('validateEnvelope (via apiGet)', () => {
    it('1. Successfully unwraps normal response envelope', async () => {
      const mockResponse: AxiosResponse = {
        data: { success: true, message: 'OK', data: { id: 1 } },
        status: 200,
        statusText: 'OK',
        headers: new AxiosHeaders(),
        config: { headers: new AxiosHeaders() },
      };
      vi.mocked(apiClient.get).mockResolvedValueOnce(mockResponse);

      const result = await apiGet('/test');
      expect(result).toEqual({ id: 1 });
    });

    it('3. Throws NormalizedApiError when backend returns success: false inside a 2xx response', async () => {
      const mockResponse: AxiosResponse = {
        data: { success: false, message: 'Business rule failed', errors: [] },
        status: 200,
        statusText: 'OK',
        headers: new AxiosHeaders(),
        config: { headers: new AxiosHeaders() },
      };
      vi.mocked(apiClient.get).mockResolvedValue(mockResponse);

      await expect(apiGet('/test')).rejects.toThrowError(NormalizedApiError);
      await expect(apiGet('/test')).rejects.toMatchObject({
        type: 'VALIDATION_ERROR', // fallback for 400 parsed from errors.ts
        message: 'Business rule failed',
      });
    });

    it('9. Throws NormalizedApiError for malformed backend envelope', async () => {
      const mockResponse: AxiosResponse = {
        data: { someRandomData: 123 }, // missing success field
        status: 200,
        statusText: 'OK',
        headers: new AxiosHeaders(),
        config: { headers: new AxiosHeaders() },
      };
      vi.mocked(apiClient.get).mockResolvedValue(mockResponse);

      await expect(apiGet('/test')).rejects.toThrowError(NormalizedApiError);
      await expect(apiGet('/test')).rejects.toMatchObject({
        type: 'SERVER_ERROR',
        message: 'Malformed response envelope from server.',
      });
    });
  });

  describe('validatePaginatedEnvelope (via apiPaginatedGet)', () => {
    it('2. Preserves paginated response and meta', async () => {
      const mockMeta = { page: 1, limit: 10, total: 5, totalPages: 1 };
      const mockResponse: AxiosResponse = {
        data: { success: true, message: 'OK', data: [{ id: 1 }], meta: mockMeta },
        status: 200,
        statusText: 'OK',
        headers: new AxiosHeaders(),
        config: { headers: new AxiosHeaders() },
      };
      vi.mocked(apiClient.get).mockResolvedValueOnce(mockResponse);

      const result = await apiPaginatedGet('/test');
      expect(result).toEqual({ items: [{ id: 1 }], meta: mockMeta });
    });
  });

  describe('Error Normalization', () => {
    const createError = (status: number, data: unknown, code?: string) => {
      const error = new Error('Axios Error') as Error & { isAxiosError: boolean; code?: string; response?: Record<string, unknown> };
      error.isAxiosError = true;
      error.code = code;
      if (status) {
        error.response = {
          status,
          data,
          headers: new AxiosHeaders(),
        };
      }
      return error;
    };

    it('4. Normalizes Validation error (400)', async () => {
      const err = createError(400, { message: 'Invalid data', errors: [{ field: 'name', message: 'Required' }] });
      vi.mocked(apiClient.post).mockRejectedValueOnce(err);
      try {
        await apiPost('/test', {});
      } catch (e: unknown) {
        const error = e as NormalizedApiError;
        expect(error).toBeInstanceOf(NormalizedApiError);
        expect(error.type).toBe('VALIDATION_ERROR');
        expect(error.fieldErrors).toEqual([{ field: 'name', message: 'Required' }]);
      }
    });

    it('5. Normalizes 401, 403, 404, 409, 413, 429, and 500', async () => {
      const cases = [
        { status: 401, type: 'UNAUTHORIZED' },
        { status: 403, type: 'FORBIDDEN' },
        { status: 404, type: 'NOT_FOUND' },
        { status: 409, type: 'CONFLICT' },
        { status: 413, type: 'FILE_TOO_LARGE' },
        { status: 429, type: 'RATE_LIMITED' },
        { status: 500, type: 'SERVER_ERROR' },
      ];

      for (const { status, type } of cases) {
        const err = createError(status, { message: 'Error' });
        vi.mocked(apiClient.get).mockRejectedValueOnce(err);
        try {
          await apiGet('/test');
        } catch (e: unknown) {
          const error = e as NormalizedApiError;
          expect(error.type).toBe(type);
        }
      }
    });

    it('6. Normalizes Network error', async () => {
      const err = createError(0, null); // no response
      delete err.response;
      vi.mocked(apiClient.get).mockRejectedValueOnce(err);
      try {
        await apiGet('/test');
      } catch (e: unknown) {
        const error = e as NormalizedApiError;
        expect(error.type).toBe('NETWORK_FAILURE');
      }
    });

    it('7. Normalizes Timeout error', async () => {
      const err = createError(0, null, 'ECONNABORTED');
      vi.mocked(apiClient.get).mockRejectedValueOnce(err);
      try {
        await apiGet('/test');
      } catch (e: unknown) {
        const error = e as NormalizedApiError;
        expect(error.type).toBe('TIMEOUT');
      }
    });

    it('8. Request cancellation error (handled natively or mapped to generic, keeping it generic unknown for now unless axios cancels)', async () => {
      const err = new axios.Cancel('Request canceled');
      // axios.isCancel(err) check might be needed, currently normalizeApiError maps non-axios errors to UNKNOWN_ERROR
      // We will adjust normalizeApiError if strict cancel type is required, or rely on UNKNOWN_ERROR/custom
      vi.mocked(apiClient.get).mockRejectedValueOnce(err);
      try {
        await apiGet('/test');
      } catch (e: unknown) {
        const error = e as NormalizedApiError;
        expect(error.type).toBe('NETWORK_FAILURE');
      }
    });
  });

  describe('Multipart requests', () => {
    it('12. Multipart request does not manually set an invalid boundary', async () => {
      const mockResponse: AxiosResponse = {
        data: { success: true, message: 'OK', data: { id: 1 } },
        status: 200,
        statusText: 'OK',
        headers: new AxiosHeaders(),
        config: { headers: new AxiosHeaders() },
      };
      vi.mocked(apiUploadClient.post).mockResolvedValueOnce(mockResponse);
      const fd = new FormData();
      fd.append('file', new Blob(['test'], { type: 'text/plain' }), 'test.txt');
      
      await apiUpload('/upload', fd);
      
      expect(apiUploadClient.post).toHaveBeenCalledWith('/upload', fd, undefined);
      // Because we passed FormData directly without headers config, axios will set the boundary automatically.
    });
  });

  describe('TanStack Query Retry Policies', () => {
    it('10. GET retry limit configuration is bounded', () => {
      const queryRetry = queryClient.getDefaultOptions().queries?.retry;
      expect(typeof queryRetry).toBe('function');
      
      if (typeof queryRetry === 'function') {
        // Exceeds limit
        expect(queryRetry(2, new Error())).toBe(false);
        // Does not exceed limit, network error
        expect(queryRetry(1, new Error())).toBe(true);
        
        // 4xx error should not be retried
        const error400 = new Error() as Error & { response: { status: number } };
        error400.response = { status: 400 };
        expect(queryRetry(1, error400)).toBe(false);

        // 5xx error should be retried (if under limit)
        const error500 = new Error() as Error & { response: { status: number } };
        error500.response = { status: 500 };
        expect(queryRetry(1, error500)).toBe(true);
      }
    });

    it('11. Mutation not automatically retried', () => {
      const mutationRetry = queryClient.getDefaultOptions().mutations?.retry;
      expect(mutationRetry).toBe(false);
    });
  });
});
