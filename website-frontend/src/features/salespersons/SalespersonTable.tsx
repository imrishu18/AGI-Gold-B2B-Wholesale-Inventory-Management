import { SalespersonSummary, PaginatedResult } from './models';
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '../../components/data-table/Table';
import { StatusBadge } from '../../components/common/StatusBadge';
import { Button } from '../../components/common/Button';
import { CheckCircle, Ban, Eye } from 'lucide-react';
import { PageLoadingState, ErrorState, EmptyState } from '../../components/feedback/FeedbackStates';
import { Pagination } from '../../components/data-table/Pagination';

interface SalespersonTableProps {
  data?: PaginatedResult<SalespersonSummary>;
  isLoading: boolean;
  isError: boolean;
  error?: Error | null;
  onRetry: () => void;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  onApprove: (sp: SalespersonSummary) => void;
  onBlock: (sp: SalespersonSummary) => void;
  onUnblock: (sp: SalespersonSummary) => void;
  onShowOrders: (sp: SalespersonSummary) => void;
}

export function SalespersonTable({
  data,
  isLoading,
  isError,
  error,
  onRetry,
  onPageChange,
  onPageSizeChange,
  onApprove,
  onBlock,
  onUnblock,
  onShowOrders,
}: SalespersonTableProps) {
  if (isLoading && !data) return <PageLoadingState />;

  if (isError) {
    return (
      <ErrorState message={error?.message || 'Failed to load salespersons.'} onRetry={onRetry} />
    );
  }

  if (!data || data.items.length === 0) {
    return (
      <EmptyState
        title="No salespersons found"
        description="Try adjusting your filters or wait for a new registration."
      />
    );
  }

  const getStatusConfig = (status: string) => {
    switch (status) {
      case 'pending':
        return { status: 'warning' as const, label: 'Pending' };
      case 'active':
        return { status: 'success' as const, label: 'Active' };
      case 'blocked':
        return { status: 'danger' as const, label: 'Blocked' };
      default:
        return { status: 'neutral' as const, label: status };
    }
  };

  return (
    <div className="flex flex-col space-y-4">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Contact</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-center">Orders</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.items.map((sp) => {
            const statusConfig = getStatusConfig(sp.status);
            return (
              <TableRow key={sp.id}>
                <TableCell>
                  <div className="font-medium text-text-primary">{sp.name}</div>
                </TableCell>
                <TableCell>
                  <div className="text-sm text-text-secondary">{sp.email}</div>
                  <div className="text-sm text-text-muted">{sp.phone}</div>
                </TableCell>
                <TableCell>
                  <StatusBadge status={statusConfig.status}>{statusConfig.label}</StatusBadge>
                </TableCell>
                <TableCell className="text-center">
                  <div className="font-medium">{sp.orderCount}</div>
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex justify-end gap-2 min-w-max">
                    <Button
                      variant="outline"
                      size="sm"
                      icon={<Eye className="h-4 w-4" />}
                      onClick={() => onShowOrders(sp)}
                      aria-label={`Show orders for ${sp.name}`}
                    >
                      Orders
                    </Button>

                    {sp.status === 'pending' && (
                      <Button
                        variant="primary"
                        size="sm"
                        icon={<CheckCircle className="h-4 w-4" />}
                        onClick={() => onApprove(sp)}
                        aria-label={`Approve ${sp.name}`}
                      >
                        Approve
                      </Button>
                    )}

                    {sp.status === 'active' && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="text-red-600 hover:text-red-700 hover:bg-red-50"
                        icon={<Ban className="h-4 w-4" />}
                        onClick={() => onBlock(sp)}
                        aria-label={`Block ${sp.name}`}
                      >
                        Block
                      </Button>
                    )}

                    {sp.status === 'blocked' && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="text-green-600 hover:text-green-700 hover:bg-green-50"
                        icon={<CheckCircle className="h-4 w-4" />}
                        onClick={() => onUnblock(sp)}
                        aria-label={`Unblock ${sp.name}`}
                      >
                        Unblock
                      </Button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>

      <Pagination
        currentPage={data.page}
        pageSize={data.pageSize}
        totalPages={data.totalPages}
        totalCount={data.totalCount}
        itemLabel="salespersons"
        onPageChange={onPageChange}
        onPageSizeChange={onPageSizeChange}
      />
    </div>
  );
}
