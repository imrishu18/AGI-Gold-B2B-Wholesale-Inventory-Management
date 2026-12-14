import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ConfirmDialog } from '../../../components/feedback/ConfirmDialog';
import { salespersonGateway } from '../gateway';
import { salespersonKeys } from '../query-keys';
import { SalespersonSummary } from '../models';

interface Props {
  salesperson: SalespersonSummary | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function BlockSalespersonDialog({ salesperson, open, onOpenChange }: Props) {
  const queryClient = useQueryClient();

  const { mutate, isPending, error, isSuccess, reset } = useMutation({
    mutationFn: () => salespersonGateway.blockSalesperson(salesperson!.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: salespersonKeys.all });
      onOpenChange(false);
    },
  });

  const handleOpenChange = (newOpen: boolean) => {
    if (!newOpen) reset();
    onOpenChange(newOpen);
  };

  const apiError = error as { type?: string } | null;
  const isConflict = apiError?.type === 'CONFLICT';
  const isNetworkError = apiError?.type === 'NETWORK_FAILURE' || apiError?.type === 'TIMEOUT' || apiError?.type === 'SERVER_ERROR';

  let errorMessage = error instanceof Error ? error.message : 'An error occurred while blocking.';
  if (isConflict) {
    errorMessage =
      'This salesperson has already been blocked or their status changed. Please refresh the list.';
  } else if (isNetworkError) {
    errorMessage = 'We could not confirm whether the change completed. Please refresh the list.';
  }

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={handleOpenChange}
      title="Block Salesperson"
      description={`Block ${salesperson?.name}? They will lose access to protected salesperson features. Existing sessions and refresh tokens are handled by the backend.`}
      confirmLabel="Block Salesperson"
      isDestructive={true}
      onConfirm={() => mutate()}
      isPending={isPending || isSuccess}
    >
      {error && (
        <div className="mt-4 p-3 bg-red-50 text-red-700 rounded-md text-sm">{errorMessage}</div>
      )}
    </ConfirmDialog>
  );
}
