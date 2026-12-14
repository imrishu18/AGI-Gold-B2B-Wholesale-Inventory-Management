import { describe, it, expect } from 'vitest';
import { normalizeApiError } from '../api/errors';

describe('normalizeApiError', () => {
  it('handles standard Axios errors', () => {
    const mockAxiosError = {
      isAxiosError: true,
      response: {
        status: 400,
        data: { message: 'Bad Request', errors: [{ field: 'name', message: 'Required' }] },
      },
    };

    const error = normalizeApiError(mockAxiosError);
    expect(error.type).toBe('VALIDATION_ERROR');
    expect(error.message).toBe('Bad Request');
    expect(error.fieldErrors).toEqual([{ field: 'name', message: 'Required' }]);
  });

  it('handles unknown non-Axios errors', () => {
    const error = normalizeApiError(new Error('Unknown'));
    expect(error.type).toBe('UNKNOWN_ERROR');
  });

  it('handles timeout errors', () => {
    const mockAxiosError = {
      isAxiosError: true,
      code: 'ECONNABORTED',
      message: 'timeout of 15000ms exceeded',
    };

    const error = normalizeApiError(mockAxiosError);
    expect(error.type).toBe('TIMEOUT');
  });

  it('handles unauthorized', () => {
    const mockAxiosError = {
      isAxiosError: true,
      response: {
        status: 401,
        data: { message: 'Unauthorized access' },
      },
    };

    const error = normalizeApiError(mockAxiosError);
    expect(error.type).toBe('UNAUTHORIZED');
  });

  it('safely parses field errors avoiding exposure of full body', () => {
    const mockAxiosError = {
      isAxiosError: true,
      response: {
        status: 400,
        data: {
          message: 'Validation Failed',
          errors: [{ field: 'title', message: 'Too short', extra: 'sensitive' }],
        },
      },
    };

    const error = normalizeApiError(mockAxiosError);
    expect(error.fieldErrors).toEqual([{ field: 'title', message: 'Too short' }]);
  });
});
