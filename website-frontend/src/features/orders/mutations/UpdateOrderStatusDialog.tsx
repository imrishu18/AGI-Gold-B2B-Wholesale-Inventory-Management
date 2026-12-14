import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Dialog } from '../../../components/feedback/Dialog';
import { Button } from '../../../components/common/Button';
import { orderGateway } from '../gateway';
import { orderKeys } from '../query-keys';
import { productKeys } from '../../products/query-keys';
import { OrderDetail, OrderStatus } from '../models';
import { CheckCircle, Package, Truck, XCircle } from 'lucide-react';
import { Select } from '../../../components/forms/Select';
import { NormalizedApiError, messageForApiCode } from '../../../api/errors';

import { getValidNextStatuses } from '../transitions';

interface Props {
  order: OrderDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function UpdateOrderStatusDialog({ order, open, onOpenChange }: Props) {
  const [selectedStatus, setSelectedStatus] = useState<OrderStatus | ''>('');
  const [adminNote, setAdminNote] = useState('');
  const queryClient = useQueryClient();

  const { mutate, isPending, error, isError, isSuccess, reset } = useMutation({
    mutationFn: (newStatus: OrderStatus) =>
      orderGateway.updateOrderStatus(
        order.businessOrderId,
        newStatus,
        newStatus === 'cancelled' ? adminNote : undefined
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: orderKeys.all });
      queryClient.invalidateQueries({ queryKey: productKeys.all });
      onOpenChange(false);
    },
    onError: (err) => {
      const apiError = err as NormalizedApiError;
      if (apiError.code === 'RESERVATION_EXPIRED' || apiError.code === 'RESERVATION_NOT_ACTIVE') {
        queryClient.invalidateQueries({ queryKey: orderKeys.all });
        queryClient.invalidateQueries({ queryKey: productKeys.all });
      }
    },
  });

  // Reset state when opening
  if (!open && (selectedStatus !== '' || adminNote !== '')) {
    setSelectedStatus('');
    setAdminNote('');
    if (isError || isSuccess) reset();
  }

  const getTransitionLabelAndIcon = (status: OrderStatus) => {
    switch (status) {
      case 'confirmed':
        return { label: 'Confirmed', icon: <CheckCircle className="h-4 w-4" /> };
      case 'shipped':
        return { label: 'Shipped', icon: <Truck className="h-4 w-4" /> };
      case 'delivered':
        return { label: 'Delivered', icon: <Package className="h-4 w-4" /> };
      case 'cancelled':
        return { label: 'Cancelled', icon: <XCircle className="h-4 w-4" /> };
      default:
        return { label: status, icon: null };
    }
  };

  const validNextStatuses = getValidNextStatuses(order.orderStatus);
  const transitions = validNextStatuses.map((status) => ({
    value: status,
    ...getTransitionLabelAndIcon(status),
  }));

  const getWarningMessage = (nextStatus: OrderStatus) => {
    if (order.orderStatus === 'pending' && nextStatus === 'confirmed') {
      return 'Confirming this order will consume the active stock reservation and reduce physical stock.';
    }
    if (order.orderStatus === 'confirmed' && nextStatus === 'cancelled') {
      return 'Cancelling this confirmed order will restore stock for the included items.';
    }
    if (order.orderStatus === 'pending' && nextStatus === 'cancelled') {
      return 'Cancelling this pending order will release its reserved stock.';
    }
    return null;
  };

  const normalizedError = error as NormalizedApiError | null;
  const isReservationConflict =
    normalizedError?.code === 'RESERVATION_EXPIRED' ||
    normalizedError?.code === 'RESERVATION_NOT_ACTIVE';
  const isConflict =
    error &&
    !isReservationConflict &&
    (normalizedError?.type === 'CONFLICT' || (error as { status?: number }).status === 409);
  const refreshAfterConflict = () => {
    queryClient.invalidateQueries({ queryKey: orderKeys.all });
    queryClient.invalidateQueries({ queryKey: productKeys.all });
    onOpenChange(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Update Order Status"
      preventClose={isPending}
    >
      <div className="space-y-4">
        {transitions.length === 0 ? (
          <div className="text-sm text-text-muted bg-slate-50 p-4 rounded-md border border-border-default">
            No further status transitions are available for an order that is currently{' '}
            {order.orderStatus}.
          </div>
        ) : (
          <>
            <div>
              <label className="block text-sm font-medium text-text-primary mb-1">New Status</label>
              <Select
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value as OrderStatus)}
                disabled={isPending}
              >
                <option value="" disabled>
                  Select new status...
                </option>
                {transitions.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </Select>
            </div>

            {selectedStatus && (
              <div className="bg-sky-50 border border-sky-200 p-3 rounded-md text-sm text-sky-800">
                {getWarningMessage(selectedStatus as OrderStatus) ||
                  `The order will be moved to ${selectedStatus}.`}
              </div>
            )}

            {selectedStatus === 'cancelled' && (
              <div>
                <label className="block text-sm font-medium text-text-primary mb-1">
                  Reason for Cancellation (Optional)
                </label>
                <textarea
                  className="w-full rounded-md border border-border-default px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary disabled:opacity-50"
                  rows={3}
                  value={adminNote}
                  onChange={(e) => setAdminNote(e.target.value)}
                  disabled={isPending}
                  placeholder="Enter reason..."
                />
              </div>
            )}

            {error && !isConflict && !isReservationConflict && (
              <div className="text-sm text-danger bg-danger/10 p-3 rounded-md border border-danger/20 flex flex-col gap-2">
                <p>We could not confirm whether the change completed.</p>
                <Button variant="outline" size="sm" onClick={refreshAfterConflict}>
                  Refresh Order
                </Button>
              </div>
            )}

            {isReservationConflict && (
              <div className="text-sm text-danger bg-danger/10 p-3 rounded-md border border-danger/20 flex flex-col gap-2">
                <p>
                  {messageForApiCode(normalizedError?.code, normalizedError?.data) ||
                    normalizedError?.message}
                </p>
                <Button variant="outline" size="sm" onClick={refreshAfterConflict}>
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
                <Button variant="outline" size="sm" onClick={refreshAfterConflict}>
                  Refresh Order
                </Button>
              </div>
            )}

            <div className="flex justify-end gap-3 pt-4">
              <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isPending}>
                Cancel
              </Button>
              <Button
                variant={selectedStatus === 'cancelled' ? 'destructive' : 'primary'}
                onClick={() => selectedStatus && mutate(selectedStatus as OrderStatus)}
                loading={isPending}
                disabled={!selectedStatus || isPending}
              >
                Update Status
              </Button>
            </div>
          </>
        )}
      </div>
    </Dialog>
  );
}
