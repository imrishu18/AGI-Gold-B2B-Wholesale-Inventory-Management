import { TableRow, TableCell } from './Table';
import { Button } from '../common/Button';
import { RefreshCw, SearchX, FileX, AlertTriangle } from 'lucide-react';

export function TableLoadingSkeleton({ colSpan, rows = 5 }: { colSpan: number; rows?: number }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, i) => (
        <TableRow key={i} className="animate-pulse">
          {Array.from({ length: colSpan }).map((_, j) => (
            <TableCell key={j}>
              <div className="h-4 bg-slate-200 rounded w-3/4"></div>
            </TableCell>
          ))}
        </TableRow>
      ))}
    </>
  );
}

export function TableEmptyState({
  colSpan,
  title = 'No records found',
  description = 'Get started by creating a new record.',
}: {
  colSpan: number;
  title?: string;
  description?: string;
}) {
  return (
    <TableRow>
      <TableCell colSpan={colSpan} className="h-64 text-center">
        <div className="flex flex-col items-center justify-center text-text-muted">
          <FileX className="h-12 w-12 mb-4 text-slate-300" />
          <h3 className="text-lg font-medium text-text-primary">{title}</h3>
          <p className="mt-1 text-sm">{description}</p>
        </div>
      </TableCell>
    </TableRow>
  );
}

export function TableNoResultsState({
  colSpan,
  onClearFilters,
}: {
  colSpan: number;
  onClearFilters?: () => void;
}) {
  return (
    <TableRow>
      <TableCell colSpan={colSpan} className="h-64 text-center">
        <div className="flex flex-col items-center justify-center text-text-muted">
          <SearchX className="h-12 w-12 mb-4 text-slate-300" />
          <h3 className="text-lg font-medium text-text-primary">No results found</h3>
          <p className="mt-1 text-sm mb-4">No records match your current search and filters.</p>
          {onClearFilters && (
            <Button variant="outline" onClick={onClearFilters}>
              Clear filters
            </Button>
          )}
        </div>
      </TableCell>
    </TableRow>
  );
}

export function TableErrorState({
  colSpan,
  error,
  onRetry,
}: {
  colSpan: number;
  error?: Error;
  onRetry?: () => void;
}) {
  return (
    <TableRow>
      <TableCell colSpan={colSpan} className="h-64 text-center">
        <div className="flex flex-col items-center justify-center text-danger">
          <AlertTriangle className="h-12 w-12 mb-4 text-red-300" />
          <h3 className="text-lg font-medium text-text-primary">Failed to load data</h3>
          <p className="mt-1 text-sm text-text-muted mb-4">
            {error?.message || 'An unexpected error occurred while fetching records.'}
          </p>
          {onRetry && (
            <Button variant="outline" onClick={onRetry} icon={<RefreshCw className="h-4 w-4" />}>
              Try again
            </Button>
          )}
        </div>
      </TableCell>
    </TableRow>
  );
}
