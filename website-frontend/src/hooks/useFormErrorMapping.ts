import { UseFormSetError, FieldValues, Path } from 'react-hook-form';
import { NormalizedApiError } from '../api/errors';

export function useFormErrorMapping<TFieldValues extends FieldValues>(
  setError: UseFormSetError<TFieldValues>
) {
  /**
   * Processes an unknown error from a mutation or API call.
   * Maps field-specific validation errors to React Hook Form fields.
   * Returns a global error string if the error is not fully field-specific or is a general error.
   */
  return (error: unknown): string => {
    if (
      typeof error === 'object' &&
      error !== null &&
      (error as Record<string, unknown>).name === 'NormalizedApiError'
    ) {
      const apiError = error as NormalizedApiError;
      
      if (apiError.type === 'VALIDATION_ERROR' && apiError.fieldErrors && apiError.fieldErrors.length > 0) {
        apiError.fieldErrors.forEach((fieldError) => {
          // Cast the field name to Path<TFieldValues>
          // RHF will attach the error to the field if it exists.
          setError(fieldError.field as Path<TFieldValues>, {
            type: 'server',
            message: fieldError.message,
          });
        });
        // We still return the main message (e.g. "Validation failed") so it can be shown at the form level if desired.
        return apiError.message;
      }
      return apiError.message;
    }

    if (error instanceof Error) {
      return error.message;
    }

    return 'An unexpected error occurred.';
  };
}
