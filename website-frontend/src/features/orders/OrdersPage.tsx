import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { useMemo } from 'react';
import { PageHeader } from '../../components/layout/PageHeader';
import { Pagination } from '../../components/data-table/Pagination';
import { OrderFilters } from './OrderFilters';
import { OrderTable } from './OrderTable';
import {
  PageLoadingState,
  ErrorState,
  EmptyState,
  NoResultsState,
} from '../../components/feedback/FeedbackStates';
import { orderGateway } from './gateway';
import { orderKeys } from './query-keys';
import { OrderListParams, OrderStatus, PaymentStatus, PlacedBy } from './models';

export function OrdersPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const params: OrderListParams = useMemo(() => {
    return {
      page: parseInt(searchParams.get('page') || '1', 10),
      limit: parseInt(searchParams.get('limit') || '10', 10),
      search: searchParams.get('search') || undefined,
      orderStatus: (searchParams.get('orderStatus') as OrderStatus) || undefined,
      paymentStatus: (searchParams.get('paymentStatus') as PaymentStatus) || undefined,
      placedBy: (searchParams.get('placedBy') as PlacedBy) || undefined,
    };
  }, [searchParams]);

  const setParams = (newParams: Partial<OrderListParams>) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(newParams).forEach(([k, v]) => {
      if (v === undefined || v === null || v === '') {
        next.delete(k);
      } else {
        next.set(k, String(v));
      }
    });
    setSearchParams(next);
  };

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: orderKeys.list(params),
    queryFn: ({ signal }) => orderGateway.listOrders(params, signal),
  });

  const showEmpty =
    data?.items.length === 0 &&
    !params.search &&
    !params.orderStatus &&
    !params.paymentStatus &&
    !params.placedBy;
  const showNoResults =
    data?.items.length === 0 &&
    (!!params.search || !!params.orderStatus || !!params.paymentStatus || !!params.placedBy);

  return (
    <div className="space-y-6">
      <PageHeader title="Orders" description="View and manage customer orders." />

      <OrderFilters />

      {isLoading ? (
        <PageLoadingState />
      ) : isError ? (
        <ErrorState
          message={error instanceof Error ? error.message : undefined}
          onRetry={() => refetch()}
        />
      ) : showEmpty ? (
        <EmptyState title="No orders" description="No orders have been placed yet." />
      ) : showNoResults ? (
        <NoResultsState
          query={params.search}
          onClear={() => setSearchParams(new URLSearchParams())}
        />
      ) : (
        <>
          <OrderTable data={data?.items || []} />
          {data && (
            <div className="mt-4">
              <Pagination
                currentPage={data.page}
                totalPages={data.totalPages}
                pageSize={data.pageSize}
                totalCount={data.totalCount}
                itemLabel="orders"
                onPageChange={(page) => setParams({ page })}
                onPageSizeChange={(limit) => setParams({ limit, page: 1 })}
              />
            </div>
          )}
        </>
      )}
    </div>
  );
}
