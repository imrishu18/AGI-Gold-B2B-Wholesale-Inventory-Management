import { useState } from 'react';
import { ConfirmDialog } from '../../components/feedback/ConfirmDialog';
import { CategoryItem, categoryGateway } from './gateway';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { categoriesKeys } from './query-keys';
import { normalizeApiError } from '../../api/errors';

interface DeleteCategoryDialogProps {
  category: CategoryItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export const DeleteCategoryDialog = ({
  category,
  open,
  onOpenChange,
}: DeleteCategoryDialogProps) => {
  const [localError, setLocalError] = useState<string | null>(null);
  const queryClient = useQueryClient();

  const deleteMutation = useMutation({
    mutationFn: (id: string) => categoryGateway.deleteCategory(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: categoriesKeys.lists() });
      setLocalError(null);
      onOpenChange(false);
    },
    onError: (err) => {
      const apiError = normalizeApiError(err);
      setLocalError(apiError.message);
    },
  });

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(isOpen) => {
        if (!isOpen) setLocalError(null);
        onOpenChange(isOpen);
      }}
      title="Delete Category"
      description={`Are you sure you want to delete "${category?.name}"? This hides the category from future browsing. It will not be optimistically removed.`}
      onConfirm={() => {
        if (category) deleteMutation.mutate(category.id);
      }}
      confirmLabel="Delete Category"
      isPending={deleteMutation.isPending}
    >
      {category && (
        <div className="flex items-center gap-4 mt-2 p-3 bg-slate-50 border border-border-default rounded-md">
          <img
            src={category.imageUrl}
            alt={category.name}
            className="w-12 h-12 object-cover rounded-md"
          />
          <span className="font-medium text-text-primary">{category.name}</span>
        </div>
      )}
      {localError && (
        <div
          role="alert"
          className="mt-4 p-3 bg-red-50 text-danger text-sm rounded-md border border-red-200"
        >
          {localError}
        </div>
      )}
    </ConfirmDialog>
  );
};
