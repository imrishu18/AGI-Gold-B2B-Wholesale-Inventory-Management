import { Loader2, AlertCircle, FileSearch, Inbox } from 'lucide-react';
import { Button } from '../common/Button';

export function Spinner({ className = '' }: { className?: string }) {
  return (
    <Loader2 className={`h-6 w-6 animate-spin text-primary ${className}`} aria-label="Loading" />
  );
}

export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse rounded-md bg-slate-200 ${className}`} />;
}

export function PageLoadingState() {
  return (
    <div
      className="flex min-h-[400px] flex-col items-center justify-center space-y-4"
      aria-busy="true"
    >
      <Spinner className="h-8 w-8" />
      <p className="text-sm text-text-muted">Loading...</p>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex min-h-[400px] flex-col items-center justify-center p-8 text-center bg-surface border border-dashed border-border-default rounded-lg">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 mb-4">
        <Inbox className="h-6 w-6 text-slate-500" />
      </div>
      <h3 className="text-lg font-semibold text-text-primary mb-1">{title}</h3>
      <p className="text-sm text-text-muted max-w-sm mb-6">{description}</p>
      {action}
    </div>
  );
}

export function NoResultsState({ query, onClear }: { query?: string; onClear?: () => void }) {
  return (
    <div className="flex min-h-[400px] flex-col items-center justify-center p-8 text-center bg-surface border border-border-default rounded-lg">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 mb-4">
        <FileSearch className="h-6 w-6 text-slate-500" />
      </div>
      <h3 className="text-lg font-semibold text-text-primary mb-1">No results found</h3>
      <p className="text-sm text-text-muted max-w-sm mb-6">
        {query ? `No items matched your search for "${query}".` : 'Try adjusting your filters.'}
      </p>
      {onClear && (
        <Button variant="outline" onClick={onClear}>
          Clear filters
        </Button>
      )}
    </div>
  );
}

export function ErrorState({
  title = 'Something went wrong',
  message,
  onRetry,
}: {
  title?: string;
  message?: string;
  onRetry?: () => void;
}) {
  return (
    <div
      className="flex min-h-[400px] flex-col items-center justify-center p-8 text-center"
      role="alert"
    >
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-100 mb-4">
        <AlertCircle className="h-6 w-6 text-danger" />
      </div>
      <h3 className="text-lg font-semibold text-text-primary mb-1">{title}</h3>
      <p className="text-sm text-text-muted max-w-sm mb-6">
        {message || 'We encountered an error processing this request.'}
      </p>
      {onRetry && (
        <Button onClick={onRetry} variant="outline">
          Try again
        </Button>
      )}
    </div>
  );
}

export function InlineAlert({
  title,
  message,
  variant = 'info',
}: {
  title?: string;
  message: string;
  variant?: 'info' | 'warning' | 'danger' | 'success';
}) {
  const variants = {
    info: 'bg-sky-50 text-sky-800 border-sky-200',
    warning: 'bg-amber-50 text-amber-800 border-amber-200',
    danger: 'bg-red-50 text-red-800 border-red-200',
    success: 'bg-green-50 text-green-800 border-green-200',
  };

  return (
    <div className={`p-4 border rounded-md ${variants[variant]}`} role="alert">
      {title && <h4 className="text-sm font-semibold mb-1">{title}</h4>}
      <p className="text-sm">{message}</p>
    </div>
  );
}
