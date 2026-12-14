import { NormalizedApiError } from '../../api/errors';
import { ProductSummary, PaginatedResult } from './models';
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from '../../components/data-table/Table';
import { Pagination } from '../../components/data-table/Pagination';
import { StatusBadge } from '../../components/common/StatusBadge';
import { Button } from '../../components/common/Button';
import { Edit2, Trash2, ImageOff } from 'lucide-react';
import { PageLoadingState, ErrorState, EmptyState } from '../../components/feedback/FeedbackStates';
import { PRODUCT_INVENTORY_CONTRACT_MISSING } from './gateway';

interface ProductTableProps {
  data?: PaginatedResult<ProductSummary>;
  isLoading: boolean;
  isError: boolean;
  error?: Error | null;
  onRetry: () => void;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  onEdit: (product: ProductSummary) => void;
  onDelete: (product: ProductSummary) => void;
}

function isInventoryContractError(error?: Error | null): boolean {
  return (error as NormalizedApiError | null | undefined)?.code === PRODUCT_INVENTORY_CONTRACT_MISSING;
}

export const ProductTable = ({
  data,
  isLoading,
  isError,
  error,
  onRetry,
  onPageChange,
  onPageSizeChange,
  onEdit,
  onDelete,
}: ProductTableProps) => {
  if (isLoading && !data) {
    return <PageLoadingState />;
  }

  if (isError) {
    if (isInventoryContractError(error)) {
      return (
        <ErrorState
          title="Backend upgrade required"
          message="This admin version requires reservation-aware inventory data. The connected backend does not yet provide reservedQuantity and availableQuantity."
          onRetry={onRetry}
        />
      );
    }

    return <ErrorState message={error?.message || 'Failed to load products.'} onRetry={onRetry} />;
  }

  if (!data || data.items.length === 0) {
    return (
      <EmptyState
        title="No products found"
        description="Adjust your filters or add a new product."
      />
    );
  }

  const formatPrice = (val: number) => '₹' + val.toFixed(2);

  return (
    <div className="flex flex-col space-y-4">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-16">Image</TableHead>
            <TableHead>Product</TableHead>
            <TableHead>Category</TableHead>
            <TableHead>Inventory</TableHead>
            <TableHead>Pricing</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.items.map((product) => (
            <TableRow key={product.id}>
              <TableCell>
                {product.firstImageUrl ? (
                  <img
                    src={product.firstImageUrl}
                    alt={product.name}
                    className="h-10 w-10 rounded-md object-cover border border-border-default bg-slate-100"
                    onError={(e) => {
                      (e.target as HTMLImageElement).style.display = 'none';
                      (e.target as HTMLImageElement).nextElementSibling?.classList.remove('hidden');
                    }}
                  />
                ) : null}
                <div
                  className={`${
                    product.firstImageUrl ? 'hidden' : 'flex'
                  } h-10 w-10 items-center justify-center rounded-md border border-border-default bg-slate-100 text-slate-400`}
                >
                  <ImageOff className="h-5 w-5" />
                </div>
              </TableCell>
              <TableCell className="font-medium text-text-primary">
                <div className="line-clamp-2" title={product.name}>
                  {product.name}
                </div>
              </TableCell>
              <TableCell className="text-text-secondary whitespace-nowrap">
                {product.categoryName}
              </TableCell>
              <TableCell>
                <div className="flex flex-col items-start gap-1">
                  <span className="text-sm font-medium">Physical: {product.quantity}</span>
                  <span className="text-xs text-text-muted">
                    Reserved: {product.reservedQuantity}
                  </span>
                  <span className="text-xs text-text-muted">
                    Available: {product.availableQuantity}
                  </span>
                  {product.availableQuantity === 0 ? (
                    <StatusBadge status="danger">Out of stock</StatusBadge>
                  ) : product.availableQuantity < 20 ? (
                    <StatusBadge status="warning">Low available stock</StatusBadge>
                  ) : null}
                </div>
              </TableCell>
              <TableCell>
                <div className="flex flex-col text-sm whitespace-nowrap">
                  <span className="text-text-muted capitalize mb-1">{product.pricingMode}</span>
                  <span>A: {formatPrice(product.priceA)}</span>
                  <span className="text-text-secondary text-xs">
                    B: {formatPrice(product.priceB)} | C: {formatPrice(product.priceC)}
                  </span>
                </div>
              </TableCell>
              <TableCell className="text-right align-top">
                <div className="flex justify-end gap-2 min-w-max">
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={<Edit2 className="h-4 w-4" />}
                    onClick={() => onEdit(product)}
                    aria-label="Edit product"
                  />
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-red-600 hover:text-red-700 hover:bg-red-50"
                    icon={<Trash2 className="h-4 w-4" />}
                    onClick={() => onDelete(product)}
                    aria-label="Delete product"
                  />
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <Pagination
        currentPage={data.page}
        pageSize={data.pageSize}
        totalPages={data.totalPages}
        totalCount={data.totalCount}
        itemLabel="products"
        onPageChange={onPageChange}
        onPageSizeChange={onPageSizeChange}
      />
    </div>
  );
};
