import { useState, useEffect, useRef } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Dialog } from '../../../components/feedback/Dialog';
import { Button } from '../../../components/common/Button';
import { OrderDetail, UpdateOrderQuantitiesRequest } from '../models';
import { orderGateway } from '../gateway';
import { orderKeys } from '../query-keys';
import { productKeys } from '../../products/query-keys';
import { Input } from '../../../components/forms/Input';
import { formatReservationTimestamp, getReservationStatusLabel } from '../reservation';
import { NormalizedApiError, messageForApiCode } from '../../../api/errors';

interface Props {
  order: OrderDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function UpdateQuantitiesDialog({ order, open, onOpenChange }: Props) {
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [serverStock, setServerStock] = useState<Record<string, number>>({});
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const queryClient = useQueryClient();

  // Initialize quantities
  useEffect(() => {
    if (open) {
      const initial: Record<string, number> = {};
      order.items.forEach((item) => {
        initial[item.productId] = item.quantity;
      });
      const timer = setTimeout(() => {
        setQuantities(initial);
        setServerStock({});
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [open, order.items]);

  const { mutate, isPending, error, isError, isSuccess, reset } = useMutation({
    mutationFn: (req: UpdateOrderQuantitiesRequest) => {
      req.updatedAt = order.updatedAt;
      return orderGateway.updateOrderQuantities(order.businessOrderId, req);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: orderKeys.all });
      queryClient.invalidateQueries({ queryKey: productKeys.all });
      onOpenChange(false);
    },
  });

  if (!open && (isError || isSuccess)) {
    reset();
  }

  const handleQuantityChange = (productId: string, val: string) => {
    const num = parseInt(val, 10);
    if (!isNaN(num)) {
      setQuantities((prev) => ({ ...prev, [productId]: num }));
    } else if (val === '') {
      setQuantities((prev) => ({ ...prev, [productId]: 0 }));
    }
  };

  const isInvalid = Object.values(quantities).some((q) => q < 1);
  const normalizedError = error as NormalizedApiError | null;

  const isConflict =
    normalizedError &&
    (normalizedError.type === 'CONFLICT' ||
      (normalizedError as unknown as Record<string, unknown>).status === 409);
  const isStale =
    isConflict && normalizedError.message?.toLowerCase().includes('modified by someone else');
  const isTimeout =
    normalizedError?.type === 'TIMEOUT' || normalizedError?.type === 'NETWORK_FAILURE';
  const isReservationError =
    normalizedError?.code === 'RESERVATION_EXPIRED' ||
    normalizedError?.code === 'RESERVATION_NOT_ACTIVE';
  const isStockError = normalizedError?.code === 'INSUFFICIENT_AVAILABLE_STOCK';
  const isOtherError = error && !isConflict && !isTimeout && !isStockError && !isReservationError;

  const insufficientStockData = isStockError
    ? ((normalizedError as unknown as Record<string, unknown>).data as {
        productId?: string;
        productName?: string;
        requestedQuantity?: number;
        availableQuantity?: number;
      })
    : null;

  useEffect(() => {
    if (insufficientStockData) {
      setTimeout(() => {
        if (!insufficientStockData.productId) return;
        setServerStock((prev) => ({
          ...prev,
          [insufficientStockData.productId!]: insufficientStockData.availableQuantity ?? 0,
        }));
        inputRefs.current[insufficientStockData.productId]?.focus();
      }, 0);
    }
  }, [insufficientStockData]);

  let newTotalQty = 0;
  let newTotalAmt = 0;
  order.items.forEach((item) => {
    const q = quantities[item.productId] || 0;
    newTotalQty += q;
    newTotalAmt += q * item.unitPrice;
  });

  const isUnchanged = order.items.every((item) => quantities[item.productId] === item.quantity);

  const handleSubmit = () => {
    const req: UpdateOrderQuantitiesRequest = {
      quantities: Object.entries(quantities).map(([productId, quantity]) => ({
        productId,
        quantity,
      })),
    };
    mutate(req);
  };

  const isLocalOverstock = order.items.some((item) => {
    const q = quantities[item.productId] ?? item.quantity;
    const stock = serverStock[item.productId] ?? item.availableQuantity;
    return stock !== undefined && q > stock;
  });

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Edit Quantities"
      description="Update quantities for existing products in this pending order."
      preventClose={isPending}
    >
      <div className="space-y-4">
        {order.orderStatus !== 'pending' ? (
          <div className="text-sm text-text-muted bg-slate-50 p-4 rounded-md border border-border-default">
            Only pending orders can have their quantities modified. This order is currently{' '}
            {order.orderStatus}.
          </div>
        ) : (
          <>
            <div className="rounded-md border border-border-default bg-slate-50 p-3 text-sm text-text-secondary">
              <div>Reservation status: {getReservationStatusLabel(order.reservation)}</div>
              <div>
                Original reservation deadline:{' '}
                {formatReservationTimestamp(order.reservation?.expiresAt)}
              </div>
            </div>
            <div className="overflow-x-auto border border-border-default rounded-md">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b border-border-default text-text-muted">
                  <tr>
                    <th className="py-3 px-4 font-medium">Product</th>
                    <th className="py-3 px-4 font-medium text-right">Unit Price</th>
                    <th className="py-3 px-4 font-medium text-right w-28">Quantity</th>
                    <th className="py-3 px-4 font-medium text-right">Available</th>
                    <th className="py-3 px-4 font-medium text-right">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-default">
                  {order.items.map((item) => {
                    const q = quantities[item.productId] ?? item.quantity;
                    const subtotal = q * item.unitPrice;
                    const stock = serverStock[item.productId] ?? item.availableQuantity;
                    const isOverStock = stock !== undefined && q > stock;
                    const isRowError =
                      insufficientStockData?.productId === item.productId || isOverStock;
                    const errorId = `error-${item.productId}`;

                    return (
                      <tr
                        key={item.productId}
                        className={
                          isRowError ? 'bg-danger/5' : 'hover:bg-slate-50/50 transition-colors'
                        }
                      >
                        <td className="py-3 px-4">
                          <div
                            className="truncate max-w-[200px] font-medium text-text-primary"
                            title={item.name}
                          >
                            {item.name}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums text-text-muted">
                          ₹{item.unitPrice.toFixed(2)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <Input
                            ref={(el) => {
                              inputRefs.current[item.productId] = el;
                            }}
                            type="number"
                            min="1"
                            max={stock}
                            step="1"
                            value={q === 0 ? '' : q}
                            onChange={(e) => handleQuantityChange(item.productId, e.target.value)}
                            disabled={isPending}
                            aria-invalid={isRowError}
                            aria-describedby={isRowError ? errorId : undefined}
                            className={`h-9 text-right px-3 tabular-nums ${isRowError ? 'border-danger focus-visible:ring-danger' : ''}`}
                          />
                          {isRowError && (
                            <div id={errorId} className="text-xs text-danger mt-1 text-right">
                              Only {stock} units are currently available.
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums text-text-muted">
                          {stock !== undefined ? stock : <span className="animate-pulse">...</span>}
                        </td>
                        <td className="py-3 px-4 text-right font-medium tabular-nums text-text-primary">
                          ₹{subtotal.toFixed(2)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="bg-slate-50 border border-border-default p-3 rounded-md flex justify-between items-center text-sm">
              <span className="text-text-muted">Local Preview:</span>
              <div className="font-medium text-text-primary text-right flex gap-4">
                <span>Total Qty: {newTotalQty}</span>
                <span>Total Amount: ₹{newTotalAmt.toFixed(2)}</span>
              </div>
            </div>
            <p className="text-xs text-text-muted text-right italic">
              * The server will recalculate and authorize final totals.
            </p>

            {isInvalid && (
              <div className="text-sm text-danger">
                Every product quantity must be at least 1. To remove a product, please use a
                different workflow.
              </div>
            )}

            {error && isTimeout && (
              <div className="text-sm text-danger bg-danger/10 p-3 rounded-md border border-danger/20 flex flex-col gap-2">
                <p>We could not confirm whether the change completed.</p>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    loading={isPending}
                    onClick={async () => {
                      try {
                        const latestOrder = await queryClient.fetchQuery({
                          queryKey: orderKeys.detail(order.id),
                          queryFn: ({ signal }) => orderGateway.getOrder(order.id, signal),
                        });
                        const matches = Object.entries(quantities).every(([id, q]) => {
                          const item = latestOrder.items.find((i) => i.productId === id);
                          return item && item.quantity === q;
                        });
                        if (matches) {
                          onOpenChange(false);
                        }
                      } catch {
                        // ignore
                      }
                    }}
                  >
                    Check Status
                  </Button>
                  <Button variant="outline" size="sm" loading={isPending} onClick={handleSubmit}>
                    Retry Save
                  </Button>
                </div>
              </div>
            )}

            {isStockError && insufficientStockData && (
              <div className="text-sm text-danger bg-danger/10 p-3 rounded-md border border-danger/20 flex flex-col gap-1">
                <p>{insufficientStockData.productName || 'Affected product'}</p>
                <p>Requested quantity: {insufficientStockData.requestedQuantity ?? '-'}</p>
                <p>Available quantity: {insufficientStockData.availableQuantity ?? '-'}</p>
              </div>
            )}

            {isReservationError && (
              <div className="text-sm text-danger bg-danger/10 p-3 rounded-md border border-danger/20 flex flex-col gap-2">
                <p>
                  {messageForApiCode(normalizedError?.code, normalizedError?.data) ||
                    normalizedError?.message}
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    queryClient.invalidateQueries({ queryKey: orderKeys.all });
                    queryClient.invalidateQueries({ queryKey: productKeys.all });
                    onOpenChange(false);
                  }}
                >
                  Refresh Order
                </Button>
              </div>
            )}

            {isOtherError && (
              <div className="text-sm text-danger bg-danger/10 p-3 rounded-md border border-danger/20 flex flex-col gap-2">
                <p>{normalizedError?.message || 'An error occurred while saving quantities.'}</p>
              </div>
            )}

            {isStale && (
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
                onClick={handleSubmit}
                loading={isPending}
                disabled={isInvalid || isUnchanged || isLocalOverstock}
              >
                Save Quantities
              </Button>
            </div>
          </>
        )}
      </div>
    </Dialog>
  );
}
