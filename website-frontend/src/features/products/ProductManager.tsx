import { useCallback, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { productGateway } from './gateway';
import { productKeys } from './query-keys';
import { ProductFilters as ProductFiltersModel, ProductSummary, ProductFormValues } from './models';
import { ProductTable } from './ProductTable';
import { ProductFilters } from './ProductFilters';
import { ProductForm } from './ProductForm';
import { DeleteProductDialog } from './DeleteProductDialog';
import { Dialog } from '../../components/feedback/Dialog';
import { Button } from '../../components/common/Button';
import { Plus } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { messageForApiCode } from '../../api/errors';

export const ProductManager = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [editingProductSummary, setEditingProductSummary] = useState<ProductSummary | null>(null);
  const [deletingProduct, setDeletingProduct] = useState<ProductSummary | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const filters: ProductFiltersModel = useMemo(
    () => ({
      page: Number(searchParams.get('page')) || 1,
      limit: Number(searchParams.get('limit')) || 10,
      search: searchParams.get('search') || undefined,
      categoryId: searchParams.get('categoryId') || undefined,
      minPrice: searchParams.has('minPrice') ? Number(searchParams.get('minPrice')) : undefined,
      maxPrice: searchParams.has('maxPrice') ? Number(searchParams.get('maxPrice')) : undefined,
      minQuantity: searchParams.has('minQuantity')
        ? Number(searchParams.get('minQuantity'))
        : undefined,
      lowStock: searchParams.get('lowStock') === 'true' ? true : undefined,
    }),
    [searchParams]
  );

  const setFilters = useCallback((newFilters: ProductFiltersModel) => {
    const params = new URLSearchParams();
    if (newFilters.page > 1) params.set('page', newFilters.page.toString());
    if (newFilters.limit !== 10) params.set('limit', newFilters.limit.toString());
    if (newFilters.search) params.set('search', newFilters.search);
    if (newFilters.categoryId) params.set('categoryId', newFilters.categoryId);
    if (newFilters.minPrice !== undefined) params.set('minPrice', newFilters.minPrice.toString());
    if (newFilters.maxPrice !== undefined) params.set('maxPrice', newFilters.maxPrice.toString());
    if (newFilters.minQuantity !== undefined)
      params.set('minQuantity', newFilters.minQuantity.toString());
    if (newFilters.lowStock) params.set('lowStock', 'true');
    setSearchParams(params);
  }, [setSearchParams]);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: productKeys.list(filters),
    queryFn: ({ signal }) => productGateway.listProducts(filters, signal),
  });

  const {
    data: detailData,
    isLoading: isDetailLoading,
    error: detailError,
    refetch: refetchDetail,
  } = useQuery({
    queryKey: productKeys.detail(editingProductSummary?.id || ''),
    queryFn: ({ signal }) => productGateway.getProduct(editingProductSummary!.id, signal),
    enabled: !!editingProductSummary,
    retry: 1, // Only retry once as requested for stale handling
  });

  const createMutation = useMutation({
    mutationFn: (values: ProductFormValues) => productGateway.createProduct(values),
    onSuccess: () => {
      toast.success('Product created successfully');
      setIsAddOpen(false);
      queryClient.invalidateQueries({ queryKey: productKeys.lists() });
    },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    onError: (err: any) => {
      if (
        err?.type === 'CONFLICT' ||
        err?.status === 409 ||
        (err?.message && err?.message.toLowerCase().includes('already exists'))
      ) {
        return;
      }
      if (
        err?.type === 'TIMEOUT' ||
        err?.message?.toLowerCase().includes('time out') ||
        err?.message?.toLowerCase().includes('timed out')
      ) {
        return;
      }
      toast.error(err.message || 'Failed to create product');
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, values }: { id: string; values: ProductFormValues }) =>
      productGateway.updateProduct(id, values),
    onSuccess: () => {
      toast.success('Product updated successfully');
      setEditingProductSummary(null);
      queryClient.invalidateQueries({ queryKey: productKeys.lists() });
      if (editingProductSummary) {
        queryClient.invalidateQueries({ queryKey: productKeys.detail(editingProductSummary.id) });
      }
    },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    onError: (err: any) => {
      if (
        err?.type === 'CONFLICT' ||
        err?.status === 409 ||
        (err?.message && err?.message.toLowerCase().includes('already exists'))
      ) {
        return;
      }
      if (
        err?.type === 'TIMEOUT' ||
        err?.message?.toLowerCase().includes('time out') ||
        err?.message?.toLowerCase().includes('timed out')
      ) {
        return;
      }
      toast.error(err.message || 'Failed to update product');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => productGateway.deleteProduct(id),
    onSuccess: () => {
      toast.success('Product deleted successfully');
      setDeletingProduct(null);
      setDeleteError(null);
      queryClient.invalidateQueries({ queryKey: productKeys.lists() });
    },
    onError: (err) => {
      const apiError = err as { code?: string; data?: Record<string, unknown>; message?: string };
      const message =
        messageForApiCode(apiError.code, apiError.data) ||
        apiError.message ||
        'Failed to delete product';
      setDeleteError(message);
      toast.error(message);
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div className="flex items-center gap-3">
          <h2 className="text-lg font-semibold text-text-primary">Product Catalog</h2>
          {data && (
            <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
              {data.total ?? data.totalCount ?? 0}{' '}
              {(data.total ?? data.totalCount ?? 0) === 1 ? 'record' : 'records'}
            </span>
          )}
        </div>
        <Button onClick={() => setIsAddOpen(true)} icon={<Plus className="h-4 w-4" />}>
          Add Product
        </Button>
      </div>

      <ProductFilters filters={filters} onFiltersChange={setFilters} />

      <ProductTable
        data={data}
        isLoading={isLoading}
        isError={isError}
        error={error}
        onRetry={refetch}
        onPageChange={(page) => setFilters({ ...filters, page })}
        onPageSizeChange={(limit) => setFilters({ ...filters, limit, page: 1 })}
        onEdit={(product) => setEditingProductSummary(product)}
        onDelete={(product) => {
          setDeleteError(null);
          setDeletingProduct(product);
        }}
      />

      <Dialog
        open={isAddOpen}
        onOpenChange={(open) => {
          if (!open) setIsAddOpen(false);
        }}
        title="Add Product"
      >
        <ProductForm
          onSubmit={(values) => createMutation.mutateAsync(values)}
          isSubmitting={createMutation.isPending}
          onCancel={() => setIsAddOpen(false)}
        />
      </Dialog>

      <Dialog
        open={!!editingProductSummary}
        onOpenChange={(open) => {
          if (!open) setEditingProductSummary(null);
        }}
        title="Edit Product"
      >
        {isDetailLoading ? (
          <div className="py-8 text-center text-text-muted">Loading fresh product details...</div>
        ) : detailError ? (
          <div className="py-8 text-center">
            <p className="text-red-600 mb-4">
              {detailError.message || 'Failed to load product details.'}
            </p>
            <div className="flex justify-center gap-2">
              <Button variant="outline" onClick={() => setEditingProductSummary(null)}>
                Cancel
              </Button>
              <Button onClick={() => refetchDetail()}>Retry</Button>
            </div>
          </div>
        ) : detailData ? (
          <ProductForm
            initialData={detailData}
            onSubmit={(values) =>
              updateMutation.mutateAsync({ id: editingProductSummary!.id, values })
            }
            isSubmitting={updateMutation.isPending}
            onCancel={() => setEditingProductSummary(null)}
          />
        ) : null}
      </Dialog>

      <DeleteProductDialog
        product={deletingProduct}
        open={!!deletingProduct}
        onOpenChange={(open) => {
          if (!open) {
            setDeletingProduct(null);
            setDeleteError(null);
          }
        }}
        onConfirm={() => {
          if (deletingProduct) deleteMutation.mutate(deletingProduct.id);
        }}
        isDeleting={deleteMutation.isPending}
        errorMessage={deleteError}
      />
    </div>
  );
};
