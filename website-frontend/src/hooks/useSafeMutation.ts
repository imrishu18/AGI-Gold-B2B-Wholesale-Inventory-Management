import { useMutation, UseMutationOptions, UseMutationResult } from '@tanstack/react-query';
import { useRef, useCallback } from 'react';

/**
 * A wrapper around TanStack useMutation that enforces safe practices for the admin panel:
 * - retry: false (never auto-retry destructive actions)
 * - double-click prevention via synchronous ref locking
 */
export function useSafeMutation<TData, TError = unknown, TVariables = void, TContext = unknown>(
  options: UseMutationOptions<TData, TError, TVariables, TContext>
): UseMutationResult<TData, TError, TVariables, TContext> {
  const isLockedRef = useRef(false);

  const mutation = useMutation<TData, TError, TVariables, TContext>({
    ...options,
    retry: false, // Enforce no automatic retries for mutations
    onSettled: (...args) => {
      isLockedRef.current = false;
      if (options.onSettled) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (options.onSettled as any)(...args);
      }
    },
    onError: (...args) => {
      isLockedRef.current = false;
      if (options.onError) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (options.onError as any)(...args);
      }
    }
  });

  const safeMutate = useCallback(
    (...args: Parameters<typeof mutation.mutate>) => {
      if (isLockedRef.current) return;
      isLockedRef.current = true;
      mutation.mutate(...args);
    },
    [mutation]
  );

  const safeMutateAsync = useCallback(
    async (...args: Parameters<typeof mutation.mutateAsync>) => {
      if (isLockedRef.current) {
        return Promise.reject(new Error('Mutation is already in progress.'));
      }
      isLockedRef.current = true;
      try {
        return await mutation.mutateAsync(...args);
      } catch (err) {
        // onSettled / onError in useMutation configuration handle some ref reset, 
        // but mutateAsync needs explicit finally block since it returns a raw promise that can throw directly.
        isLockedRef.current = false;
        throw err;
      }
    },
    [mutation]
  );

  return {
    ...mutation,
    mutate: safeMutate as typeof mutation.mutate,
    mutateAsync: safeMutateAsync as typeof mutation.mutateAsync,
  };
}
