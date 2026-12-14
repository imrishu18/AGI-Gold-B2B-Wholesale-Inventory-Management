import { ConfirmDialog } from '../../components/feedback/ConfirmDialog';
import { ProductSummary } from './models';

interface DeleteProductDialogProps {
  product: ProductSummary | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  isDeleting: boolean;
  errorMessage?: string | null;
}

export const DeleteProductDialog = ({
  product,
  open,
  onOpenChange,
  onConfirm,
  isDeleting,
  errorMessage,
}: DeleteProductDialogProps) => {
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Delete Product"
      description={`Are you sure you want to delete ${product?.name}? This product will disappear from new browsing and orders, but may remain in historical order snapshots. This action cannot be undone.`}
      confirmLabel="Delete Product"
      cancelLabel="Cancel"
      onConfirm={onConfirm}
      isPending={isDeleting}
      isDestructive={true}
    >
      {errorMessage ? (
        <div className="rounded-md border border-danger/20 bg-danger/10 p-3 text-sm text-danger">
          {errorMessage}
        </div>
      ) : (
        <div className="text-sm text-text-primary">
          Are you sure you want to proceed? This action cannot be undone.
        </div>
      )}
    </ConfirmDialog>
  );
};
