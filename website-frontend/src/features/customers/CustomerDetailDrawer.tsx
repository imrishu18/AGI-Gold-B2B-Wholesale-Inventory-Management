import { useQuery } from '@tanstack/react-query';
import { customerGateway } from './gateway';
import { customerKeys } from './query-keys';
import { Dialog } from '../../components/feedback/Dialog';
import { Button } from '../../components/common/Button';
import { AlertCircle, User, FileText } from 'lucide-react';

interface CustomerDetailDrawerProps {
  customerId: string | null;
  onClose: () => void;
}

export function CustomerDetailDrawer({ customerId, onClose }: CustomerDetailDrawerProps) {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: customerKeys.detail(customerId || ''),
    queryFn: ({ signal }) => customerGateway.getCustomer(customerId as string, signal),
    enabled: !!customerId,
  });

  return (
    <Dialog
      open={!!customerId}
      onOpenChange={(open) => !open && onClose()}
      title="Customer Details"
    >
      <div className="p-1">
        {isLoading && (
          <div className="py-8 text-center text-text-secondary animate-pulse">
            Loading details...
          </div>
        )}

        {isError && !isLoading && (
          <div className="bg-red-50 border border-red-200 rounded p-4 flex flex-col items-center justify-center text-center">
            <AlertCircle className="h-6 w-6 text-red-500 mb-2" />
            <p className="text-sm text-red-700 mb-4">
              {error instanceof Error ? error.message : 'Failed to load details'}
            </p>
            <Button variant="outline" onClick={() => refetch()}>
              Retry
            </Button>
          </div>
        )}

        {data && !isLoading && !isError && (
          <div className="space-y-6">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-full bg-slate-100 flex items-center justify-center overflow-hidden border border-border-default shrink-0">
                {data.profileImage ? (
                  <img
                    src={data.profileImage}
                    alt={data.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <User className="h-8 w-8 text-slate-400" />
                )}
              </div>
              <div>
                <h3 className="text-lg font-semibold text-text-primary">{data.name}</h3>
                <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-slate-100 text-slate-700 mt-1">
                  Category {data.category}
                </span>
                {data.activeState === false && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-red-100 text-red-700 mt-1 ml-2">
                    Inactive
                  </span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="bg-surface border border-border-default p-3 rounded">
                <span className="block text-xs text-text-muted mb-1">Phone</span>
                <span className="text-sm font-medium text-text-primary">{data.phone}</span>
              </div>
              <div className="bg-surface border border-border-default p-3 rounded">
                <span className="block text-xs text-text-muted mb-1">Email</span>
                <span className="text-sm font-medium text-text-primary">{data.email || '—'}</span>
              </div>
              <div className="bg-surface border border-border-default p-3 rounded">
                <span className="block text-xs text-text-muted mb-1">PAN / GST</span>
                <span className="text-sm font-mono text-text-primary">{data.panGst || '—'}</span>
              </div>
              <div className="bg-surface border border-border-default p-3 rounded">
                <span className="block text-xs text-text-muted mb-1">Created Date</span>
                <span className="text-sm font-medium text-text-primary">
                  {data.createdDate ? new Date(data.createdDate).toLocaleDateString() : '—'}
                </span>
              </div>
            </div>

            <div className="bg-surface border border-border-default p-4 rounded flex items-center justify-between">
              <div>
                <span className="block text-sm font-medium text-text-primary mb-1">
                  Verification Document
                </span>
                <span className="text-xs text-text-secondary">
                  Uploaded identity or business registration.
                </span>
              </div>
              {data.document ? (
                <a
                  href={data.document}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
                >
                  <FileText className="h-4 w-4" />
                  View Document
                </a>
              ) : (
                <span className="text-sm text-text-muted">Not provided</span>
              )}
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
}
