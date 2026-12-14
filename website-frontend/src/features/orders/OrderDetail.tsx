import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import { orderKeys } from './query-keys';
import { orderGateway } from './gateway';
import { salespersonGateway } from '../salespersons/gateway';
import { PageLoadingState, ErrorState, EmptyState } from '../../components/feedback/FeedbackStates';
import { OrderDetailContent } from './OrderDetailContent';

interface OrderDetailProps {
  orderId?: string;
  salespersonId?: string;
  isReadOnly?: boolean;
  onBack?: () => void;
}

export function OrderDetail({
  orderId: propOrderId,
  salespersonId,
  isReadOnly = false,
  onBack,
}: OrderDetailProps = {}) {
  const params = useParams<{ orderId: string }>();
  const activeOrderId = propOrderId || params.orderId;

  const {
    data: order,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: salespersonId
      ? ['salespersonOrder', salespersonId, activeOrderId]
      : orderKeys.detail(activeOrderId!),
    queryFn: ({ signal }) =>
      salespersonId
        ? salespersonGateway.getSalespersonOrder(salespersonId, activeOrderId!, signal)
        : orderGateway.getOrder(activeOrderId!, signal),
    enabled: !!activeOrderId,
  });

  if (isLoading) {
    return <PageLoadingState />;
  }

  if (isError) {
    return (
      <ErrorState
        message={error instanceof Error ? error.message : undefined}
        onRetry={() => refetch()}
      />
    );
  }

  if (!order) {
    return <EmptyState title="Not Found" description="Order not found." />;
  }

  return (
    <OrderDetailContent
      order={order}
      variant={salespersonId ? 'dialog' : 'page'}
      isReadOnly={isReadOnly}
      onBack={onBack}
    />
  );
}
