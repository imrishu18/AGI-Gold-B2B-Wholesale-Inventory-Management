import { CustomerSummary, PaginatedResult } from './models';
import { NormalizedApiError } from '../../api/errors';
import { User, FileText } from 'lucide-react';
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '../../components/data-table/Table';
import { Pagination } from '../../components/data-table/Pagination';
import { PageLoadingState, ErrorState, EmptyState } from '../../components/feedback/FeedbackStates';

interface CustomerTableProps {
  data?: PaginatedResult<CustomerSummary>;
  isLoading: boolean;
  isError: boolean;
  error: Error | NormalizedApiError | null;
  onRetry: () => void;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  onViewDetail: (customer: CustomerSummary) => void;
  onChangeCategory: (customer: CustomerSummary) => void;
}

export function CustomerTable({
  data,
  isLoading,
  isError,
  error,
  onRetry,
  onPageChange,
  onPageSizeChange,
  onViewDetail,
  onChangeCategory,
}: CustomerTableProps) {
  if (isLoading && !data) {
    return <PageLoadingState />;
  }

  if (isError) {
    return <ErrorState message={error?.message || 'Failed to load customers.'} onRetry={onRetry} />;
  }

  if (!data || data.items.length === 0) {
    return (
      <EmptyState
        title="No customers found"
        description="Adjust your filters or try a different search term."
      />
    );
  }

  const renderDocumentLink = (url?: string) => {
    if (!url) return <span className="text-text-muted text-sm">—</span>;
    return (
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
        onClick={(e) => e.stopPropagation()}
        title="View Document"
      >
        <FileText className="h-4 w-4" />
        Doc
      </a>
    );
  };

  return (
    <div className="flex flex-col space-y-4">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-16">Profile</TableHead>
            <TableHead>Name</TableHead>
            <TableHead>Phone</TableHead>
            <TableHead>Email</TableHead>
            <TableHead>Document</TableHead>
            <TableHead>PAN/GST</TableHead>
            <TableHead>Category</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.items.map((row) => (
            <TableRow key={row.id}>
              <TableCell>
                <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center overflow-hidden border border-border-default shrink-0">
                  {row.profileImage ? (
                    <img
                      src={row.profileImage}
                      alt={row.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <User className="h-5 w-5 text-slate-400" />
                  )}
                </div>
              </TableCell>
              <TableCell className="font-medium text-text-primary">{row.name}</TableCell>
              <TableCell className="text-sm text-text-secondary">{row.phone}</TableCell>
              <TableCell className="text-sm text-text-secondary">{row.email || '—'}</TableCell>
              <TableCell>{renderDocumentLink(row.document)}</TableCell>
              <TableCell className="text-sm font-mono text-text-secondary">
                {row.panGst || '—'}
              </TableCell>
              <TableCell>
                <span className="inline-flex items-center justify-center px-2 py-1 rounded text-xs font-semibold bg-slate-100 text-slate-700">
                  Cat {row.category}
                </span>
              </TableCell>
              <TableCell className="text-right align-middle">
                <div className="flex justify-end gap-2 min-w-max">
                  <button
                    className="text-sm font-medium text-primary hover:underline"
                    onClick={() => onViewDetail(row)}
                  >
                    View
                  </button>
                  <button
                    className="text-sm font-medium text-primary hover:underline"
                    onClick={() => onChangeCategory(row)}
                  >
                    Change Category
                  </button>
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <Pagination
        currentPage={data.page}
        pageSize={data.pageSize}
        totalPages={data.totalPages || 1}
        totalCount={data.totalCount}
        itemLabel="customers"
        onPageChange={onPageChange}
        onPageSizeChange={onPageSizeChange}
      />
    </div>
  );
}
