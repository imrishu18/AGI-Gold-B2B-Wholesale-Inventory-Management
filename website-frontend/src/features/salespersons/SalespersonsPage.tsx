import { useState, useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { PageHeader } from '../../components/layout/PageHeader';
import { salespersonGateway } from './gateway';
import { salespersonKeys } from './query-keys';
import { SalespersonListParams, SalespersonSummary } from './models';
import { SalespersonFilters } from './SalespersonFilters';
import { SalespersonTable } from './SalespersonTable';
import { ApproveSalespersonDialog } from './mutations/ApproveSalespersonDialog';
import { BlockSalespersonDialog } from './mutations/BlockSalespersonDialog';
import { UnblockSalespersonDialog } from './mutations/UnblockSalespersonDialog';
import { SalespersonOrdersDialog } from './SalespersonOrdersDialog';
import { useSearchParams } from 'react-router-dom';
import { useMemo } from 'react';

export function SalespersonsPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const params: SalespersonListParams = useMemo(() => {
    return {
      page: parseInt(searchParams.get('page') || '1', 10),
      limit: parseInt(searchParams.get('limit') || '10', 10),
      search: searchParams.get('search') || undefined,
      status: (searchParams.get('status') as SalespersonListParams['status']) || undefined,
    };
  }, [searchParams]);

  const setParams = useCallback(
    (newParams: Partial<SalespersonListParams>) => {
      const nextParams = new URLSearchParams(searchParams);

      if (newParams.page !== undefined) nextParams.set('page', newParams.page.toString());
      if (newParams.limit !== undefined) nextParams.set('limit', newParams.limit.toString());

      if (newParams.search !== undefined) {
        if (newParams.search) nextParams.set('search', newParams.search);
        else nextParams.delete('search');
      }

      if (newParams.status !== undefined) {
        if (newParams.status) nextParams.set('status', newParams.status);
        else nextParams.delete('status');
      }

      setSearchParams(nextParams);
    },
    [searchParams, setSearchParams]
  );

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: salespersonKeys.list(params),
    queryFn: ({ signal }) => salespersonGateway.listSalespersons(params, signal),
  });

  const [approveDialogOpen, setApproveDialogOpen] = useState(false);
  const [blockDialogOpen, setBlockDialogOpen] = useState(false);
  const [unblockDialogOpen, setUnblockDialogOpen] = useState(false);
  const [ordersDialogOpen, setOrdersDialogOpen] = useState(false);

  const [selectedSalesperson, setSelectedSalesperson] = useState<SalespersonSummary | null>(null);

  const handleApprove = useCallback((sp: SalespersonSummary) => {
    setSelectedSalesperson(sp);
    setApproveDialogOpen(true);
  }, []);

  const handleBlock = useCallback((sp: SalespersonSummary) => {
    setSelectedSalesperson(sp);
    setBlockDialogOpen(true);
  }, []);

  const handleUnblock = useCallback((sp: SalespersonSummary) => {
    setSelectedSalesperson(sp);
    setUnblockDialogOpen(true);
  }, []);

  const handleShowOrders = useCallback((sp: SalespersonSummary) => {
    setSelectedSalesperson(sp);
    setOrdersDialogOpen(true);
  }, []);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Salespersons"
        description="Manage salespersons, approve access, and view their placed orders."
      />

      <SalespersonFilters
        filters={params}
        onFiltersChange={(newParams) => setParams(newParams)}
      />

      <SalespersonTable
        data={data}
        isLoading={isLoading}
        isError={isError}
        error={error}
        onRetry={refetch}
        onPageChange={(page) => setParams({ ...params, page })}
        onPageSizeChange={(limit) => setParams({ ...params, limit, page: 1 })}
        onApprove={handleApprove}
        onBlock={handleBlock}
        onUnblock={handleUnblock}
        onShowOrders={handleShowOrders}
      />

      <ApproveSalespersonDialog
        salesperson={selectedSalesperson}
        open={approveDialogOpen}
        onOpenChange={setApproveDialogOpen}
      />

      <BlockSalespersonDialog
        salesperson={selectedSalesperson}
        open={blockDialogOpen}
        onOpenChange={setBlockDialogOpen}
      />

      <UnblockSalespersonDialog
        salesperson={selectedSalesperson}
        open={unblockDialogOpen}
        onOpenChange={setUnblockDialogOpen}
      />

      <SalespersonOrdersDialog
        salesperson={selectedSalesperson}
        open={ordersDialogOpen}
        onOpenChange={setOrdersDialogOpen}
      />
    </div>
  );
}
