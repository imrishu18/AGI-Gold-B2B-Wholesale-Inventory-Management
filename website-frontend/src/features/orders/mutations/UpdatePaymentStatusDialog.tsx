import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Dialog } from '../../../components/feedback/Dialog';
import { Button } from '../../../components/common/Button';
import { OrderDetail, PaymentStatus } from '../models';
import { orderGateway } from '../gateway';
import { orderKeys } from '../query-keys';
import { Select } from '../../../components/forms/Select';

interface Props {
  order: OrderDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function UpdatePaymentStatusDialog({ order, open, onOpenChange }: Props) {
  const [selectedStatus, setSelectedStatus] = useState<PaymentStatus | ''>('');
  const queryClient = useQueryClient();

  const { mutate, isPending, error, isError, isSuccess, reset } = useMutation({
    mutationFn: (newStatus: PaymentStatus) => orderGateway.updatePaymentStatus(order.businessOrderId, newStatus),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: orderKeys.all });
      onOpenChange(false);
    },
  });

  if (!open && selectedStatus !== '') {
    setSelectedStatus('');
    if (isError || isSuccess) reset();
  }

  const isConflict = error && (error as { status?: number }).status === 409;
  const isSameStatus = selectedStatus === order.paymentStatus;

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Update Payment Status"
      preventClose={isPending}
    >
      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-text-primary mb-1">
            New Payment Status
          </label>
          <Select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value as PaymentStatus)}
            disabled={isPending}
          >
            <option value="" disabled>
              Select new status...
            </option>
            <option value="pending">Pending</option>
            <option value="partially_paid">Partially Paid</option>
            <option value="paid">Paid</option>
          </Select>
        </div>

        {selectedStatus === 'paid' && !isSameStatus && (
          <div className="bg-amber-50 border border-amber-200 p-3 rounded-md text-sm text-amber-800">
            Please confirm that the full payment has been received and verified.
          </div>
        )}

        {isSameStatus && (
          <div className="text-sm text-text-muted">This is the current payment status.</div>
        )}

        {error && !isConflict && (
          <div className="text-sm text-danger bg-danger/10 p-3 rounded-md border border-danger/20 flex flex-col gap-2">
            <p>We could not confirm whether the change completed.</p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                queryClient.invalidateQueries({ queryKey: orderKeys.detail(order.id) });
                onOpenChange(false);
              }}
            >
              Refresh Order
            </Button>
          </div>
        )}

        {isConflict && (
          <div className="text-sm text-danger bg-danger/10 p-3 rounded-md border border-danger/20 flex flex-col gap-2">
            <p>
              This order has been modified by someone else. Please refresh to see the latest
              changes.
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                queryClient.invalidateQueries({ queryKey: orderKeys.detail(order.id) });
                onOpenChange(false);
              }}
            >
              Refresh Order
            </Button>
          </div>
        )}

        <div className="flex justify-end gap-3 pt-4">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isPending}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={() => selectedStatus && mutate(selectedStatus as PaymentStatus)}
            loading={isPending}
            disabled={!selectedStatus || isSameStatus}
          >
            Update Payment
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
