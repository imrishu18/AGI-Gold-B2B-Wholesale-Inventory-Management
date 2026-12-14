import { renderHook, act, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { useSafeMutation } from '../hooks/useSafeMutation';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

describe('useSafeMutation', () => {
  const queryClient = new QueryClient();
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );

  it('prevents multiple simultaneous mutate calls', async () => {
    const mutationFn = vi.fn().mockImplementation(() => new Promise((resolve) => setTimeout(resolve, 50)));
    
    const { result } = renderHook(() => useSafeMutation({ mutationFn }), { wrapper });

    act(() => {
      result.current.mutate(undefined);
      result.current.mutate(undefined);
      result.current.mutate(undefined);
    });

    await waitFor(() => expect(mutationFn).toHaveBeenCalledTimes(1));
    
    // Wait for the mutation to finish
    await act(async () => {
      await new Promise((r) => setTimeout(r, 100));
    });

    // Should be able to call again after it finishes
    act(() => {
      result.current.mutate(undefined);
    });
    
    await waitFor(() => expect(mutationFn).toHaveBeenCalledTimes(2));
  });

  it('prevents multiple simultaneous mutateAsync calls', async () => {
    const mutationFn = vi.fn().mockImplementation(() => new Promise((resolve) => setTimeout(resolve, 50)));
    
    const { result } = renderHook(() => useSafeMutation({ mutationFn }), { wrapper });

    let firstPromise: Promise<unknown>;
    let secondPromise: Promise<unknown>;

    act(() => {
      firstPromise = result.current.mutateAsync(undefined);
      secondPromise = result.current.mutateAsync(undefined).catch(e => e);
    });

    await waitFor(() => expect(mutationFn).toHaveBeenCalledTimes(1));

    const secondResult = await secondPromise!;
    expect(secondResult).toBeInstanceOf(Error);
    expect((secondResult as Error).message).toBe('Mutation is already in progress.');

    await act(async () => {
      await firstPromise;
    });

    // Should be able to call again after it finishes
    act(() => {
      result.current.mutateAsync(undefined).catch(e => e);
    });

    await waitFor(() => expect(mutationFn).toHaveBeenCalledTimes(2));
  });
});
