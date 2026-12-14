import { useState, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { customerGateway } from './gateway';
import { customerKeys } from './query-keys';
import { CustomerListParams, CustomerSummary, CustomerCategory } from './models';
import { CustomerFilters } from './CustomerFilters';
import { CustomerTable } from './CustomerTable';
import { CustomerDetailDrawer } from './CustomerDetailDrawer';
import { ChangeCategoryDialog } from './ChangeCategoryDialog';

export function CustomerManager() {
  const [searchParams, setSearchParams] = useSearchParams();

  // Parse filters from URL
  const filters: CustomerListParams = useMemo(() => {
    return {
      page: parseInt(searchParams.get('page') || '1', 10),
      limit: parseInt(searchParams.get('limit') || '10', 10),
      search: searchParams.get('search') || undefined,
      category: (searchParams.get('category') as CustomerCategory) || undefined,
    };
  }, [searchParams]);

  const [detailCustomerId, setDetailCustomerId] = useState<string | null>(null);
  const [changeCategoryCustomer, setChangeCategoryCustomer] = useState<CustomerSummary | null>(
    null
  );

  // Fetch data
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: customerKeys.list(filters),
    queryFn: ({ signal }) => customerGateway.listCustomers(filters, signal),
  });

  // Handle URL updates
  const handleFiltersChange = (newFilters: CustomerListParams) => {
    const params = new URLSearchParams();
    if (newFilters.page > 1) params.set('page', newFilters.page.toString());
    if (newFilters.limit !== 10) params.set('limit', newFilters.limit.toString());
    if (newFilters.search) params.set('search', newFilters.search);
    if (newFilters.category) params.set('category', newFilters.category);
    setSearchParams(params, { replace: true }); // replace to avoid huge history stacks
  };

  const handlePageChange = (page: number) => {
    handleFiltersChange({ ...filters, page });
  };

  const handlePageSizeChange = (limit: number) => {
    handleFiltersChange({ ...filters, page: 1, limit });
  };

  return (
    <div className="space-y-6">
      <CustomerFilters filters={filters} onFiltersChange={handleFiltersChange} />

      <CustomerTable
        data={data}
        isLoading={isLoading}
        isError={isError}
        error={error}
        onRetry={() => refetch()}
        onPageChange={handlePageChange}
        onPageSizeChange={handlePageSizeChange}
        onViewDetail={(c) => setDetailCustomerId(c.id)}
        onChangeCategory={setChangeCategoryCustomer}
      />

      <CustomerDetailDrawer
        customerId={detailCustomerId}
        onClose={() => setDetailCustomerId(null)}
      />

      <ChangeCategoryDialog
        customer={changeCategoryCustomer}
        onClose={() => setChangeCategoryCustomer(null)}
      />
    </div>
  );
}
