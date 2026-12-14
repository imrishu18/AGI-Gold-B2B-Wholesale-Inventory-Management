import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Dialog } from '../../components/feedback/Dialog';
import { salespersonGateway } from './gateway';
import { salespersonKeys } from './query-keys';
import { SalespersonSummary } from './models';
import { PageLoadingState, ErrorState, EmptyState } from '../../components/feedback/FeedbackStates';
import { OrderDetail } from '../orders/OrderDetail';

interface Props {
  salesperson: SalespersonSummary | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function SalespersonOrdersDialog({ salesperson, open, onOpenChange }: Props) {
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);

  const {
    data: orderIds,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: salesperson ? salespersonKeys.orderIds(salesperson.id) : [],
    queryFn: ({ signal }) => salespersonGateway.listSalespersonOrderIds(salesperson!.id, signal),
    enabled: open && !!salesperson && !selectedOrderId,
  });

  const handleOpenChange = (newOpen: boolean) => {
    if (!newOpen) {
      setSelectedOrderId(null);
    }
    onOpenChange(newOpen);
  };

  const renderContent = () => {
    if (selectedOrderId && salesperson) {
      return (
        <div className="pt-2">
          <OrderDetail
            orderId={selectedOrderId}
            salespersonId={salesperson.id}
            isReadOnly={true}
            onBack={() => setSelectedOrderId(null)}
          />
        </div>
      );
    }

    if (isLoading) {
      return (
        <div className="py-12">
          <PageLoadingState />
        </div>
      );
    }

    if (isError) {
      return (
        <div className="py-12">
          <ErrorState
            message={error instanceof Error ? error.message : 'Failed to load order IDs'}
            onRetry={() => refetch()}
          />
        </div>
      );
    }

    if (!orderIds || orderIds.length === 0) {
      return (
        <div className="py-12">
          <EmptyState
            title="No orders placed yet."
            description="This salesperson hasn't placed any orders."
          />
        </div>
      );
    }

    return (
      <div className="mt-4">
        <ul className="space-y-2">
          {orderIds.map((id) => (
            <li key={id}>
              <button
                onClick={() => setSelectedOrderId(id)}
                className="w-full text-left p-4 rounded-lg border border-border-default hover:border-primary hover:bg-surface-hover focus:outline-none focus:ring-2 focus:ring-primary transition-colors"
                aria-label={`View details for order ${id}`}
              >
                <div className="font-medium text-text-primary">Order ID: {id}</div>
                <div className="text-sm text-text-secondary mt-1">Click to view details</div>
              </button>
            </li>
          ))}
        </ul>
      </div>
    );
  };

  return (
    <Dialog
      open={open}
      onOpenChange={handleOpenChange}
      title={selectedOrderId ? `Order Details` : `Orders for ${salesperson?.name}`}
      maxWidth={selectedOrderId ? 'max-w-[1100px]' : 'max-w-lg'}
    >
      {renderContent()}
    </Dialog>
  );
}
