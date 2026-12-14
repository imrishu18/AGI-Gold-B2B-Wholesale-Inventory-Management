import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Dialog } from '../../../components/feedback/Dialog';
import { Button } from '../../../components/common/Button';
import { salespersonGateway } from '../gateway';
import { salespersonKeys } from '../query-keys';
import { SalespersonSummary } from '../models';

interface Props {
  salesperson: SalespersonSummary | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ApproveSalespersonDialog({ salesperson, open, onOpenChange }: Props) {
  const queryClient = useQueryClient();

  const { mutate, isPending, error, isError, isSuccess, reset } = useMutation({
    mutationFn: () => salespersonGateway.approveSalesperson(salesperson!.id),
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

  return (
    <Dialog open={open} onOpenChange={handleOpenChange} title="Approve Salesperson">
      <div className="space-y-4">
        <p className="text-sm text-text-secondary">
          Approve {salesperson?.name} as a salesperson? After approval, they can access protected
          salesperson features according to backend authorization.
        </p>

        {isError && (
          <div className="p-3 bg-red-50 text-red-700 rounded-md text-sm">
            {isConflict
              ? 'This salesperson has already been approved or blocked. Please refresh the list.'
              : isNetworkError
                ? 'We could not confirm whether the change completed. Please refresh the list.'
                : error instanceof Error
                  ? error.message
                  : 'An error occurred during approval.'}
          </div>
        )}

        <div className="flex justify-end gap-3 pt-4 border-t border-border-default">
          <Button
            variant="outline"
            onClick={() => handleOpenChange(false)}
            disabled={isPending || isSuccess}
          >
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={() => mutate()}
            loading={isPending}
            disabled={isPending || isSuccess}
          >
            Confirm Approval
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
