import { QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'react-hot-toast';
import { queryClient } from '../lib/query-client';
import { GlobalErrorBoundary } from './error-boundary';
import { AuthProvider } from '../auth/AuthProvider';

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <GlobalErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>{children}</AuthProvider>
        <Toaster position="top-right" />
      </QueryClientProvider>
    </GlobalErrorBoundary>
  );
}
