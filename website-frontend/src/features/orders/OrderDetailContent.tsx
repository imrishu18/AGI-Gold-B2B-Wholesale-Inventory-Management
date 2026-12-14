import { useState } from 'react';
import { PageHeader } from '../../components/layout/PageHeader';
import { Card } from '../../components/common/Card';
import { StatusBadge } from '../../components/common/StatusBadge';
import { OrderDetail, OrderStatus, PaymentStatus } from './models';
import { Clock, CheckCircle, Truck, Package, XCircle, FileText, User } from 'lucide-react';
import { UpdateOrderStatusDialog } from './mutations/UpdateOrderStatusDialog';
import { UpdatePaymentStatusDialog } from './mutations/UpdatePaymentStatusDialog';
import { UpdateQuantitiesDialog } from './mutations/UpdateQuantitiesDialog';
import { UploadInvoiceDialog } from './mutations/UploadInvoiceDialog';
import {
  formatReservationTimestamp,
  getCancellationReason,
  getLegacyReservationDetailWarning,
  getReservationResult,
  hasReservationMetadata,
  getReservationStatusLabel,
} from './reservation';

interface OrderDetailContentProps {
  order: OrderDetail;
  variant: 'page' | 'dialog';
  isReadOnly?: boolean;
  onBack?: () => void;
}

export function OrderDetailContent({
  order,
  variant,
  isReadOnly,
  onBack,
}: OrderDetailContentProps) {
  const [statusDialogOpen, setStatusDialogOpen] = useState(false);
  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false);
  const [qtyDialogOpen, setQtyDialogOpen] = useState(false);
  const [invoiceDialogOpen, setInvoiceDialogOpen] = useState(false);

  const getStatusConfig = (status: OrderStatus) => {
    switch (status) {
      case 'pending':
        return { status: 'warning' as const, icon: <Clock />, label: 'Pending' };
      case 'confirmed':
        return { status: 'info' as const, icon: <CheckCircle />, label: 'Confirmed' };
      case 'shipped':
        return { status: 'info' as const, icon: <Truck />, label: 'Shipped' };
      case 'delivered':
        return { status: 'success' as const, icon: <Package />, label: 'Delivered' };
      case 'cancelled':
        return { status: 'danger' as const, icon: <XCircle />, label: 'Cancelled' };
    }
  };

  const getPaymentConfig = (status: PaymentStatus) => {
    switch (status) {
      case 'pending':
        return { status: 'warning' as const, label: 'Pending' };
      case 'partially_paid':
        return { status: 'info' as const, label: 'Partially Paid' };
      case 'paid':
        return { status: 'success' as const, label: 'Paid' };
    }
  };

  // Layout classes
  const containerClass =
    variant === 'page'
      ? 'space-y-6 pb-20 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8'
      : 'space-y-6 px-4 sm:px-6 pb-6';

  const gridClass =
    variant === 'page'
      ? 'grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] items-start gap-6'
      : 'grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] items-start gap-6';
  const reservation = order.reservation;
  const hasReservation = hasReservationMetadata(reservation);
  const reservationResult = hasReservation ? getReservationResult(reservation) : '';
  const legacyReservationWarning = getLegacyReservationDetailWarning(reservation, order.orderStatus);
  const cancellationReason =
    order.orderStatus === 'cancelled' ? getCancellationReason(reservation) : null;

  return (
    <div className={containerClass}>
      {variant === 'page' && onBack && (
        <button
          onClick={onBack}
          className="text-sm font-medium text-primary hover:underline focus:outline-none mb-2 inline-flex items-center gap-1"
        >
          &larr; Back to order list
        </button>
      )}

      {/* Header */}
      {variant === 'page' && (
        <PageHeader
          title={`Order ${order.businessOrderId}`}
          description={`Placed on ${new Date(order.createdAt).toLocaleDateString()} by ${order.customerName}${
            order.salespersonName ? ` (Salesperson: ${order.salespersonName})` : ''
          }`}
        />
      )}
      {variant === 'dialog' && (
        <div className="mb-6 pt-2">
          <h2 className="text-[24px] font-bold text-text-primary mb-2">
            Order {order.businessOrderId}
          </h2>
          <p className="text-[14px] text-text-muted">
            Placed on {new Date(order.createdAt).toLocaleDateString()} by {order.customerName}
            {order.salespersonName ? ` (Salesperson: ${order.salespersonName})` : ''}
          </p>
        </div>
      )}

      <div className={gridClass}>
        {/* Main Column */}
        <div className="min-w-0 space-y-6">
          <Card className="overflow-hidden shadow-sm rounded-xl border border-border-default flex flex-col h-auto">
            <div className="flex justify-between items-center px-5 sm:px-6 py-4 border-b border-border-default/50">
              <h3 className="text-[18px] font-semibold text-text-primary">Order Items</h3>
              {order.orderStatus === 'pending' && !isReadOnly && (
                <button
                  onClick={() => setQtyDialogOpen(true)}
                  className="text-[14px] font-medium text-primary hover:underline focus:outline-none px-2 py-1 -mr-2 rounded-md hover:bg-primary/10 transition-colors"
                >
                  Edit Quantities
                </button>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b border-border-default text-text-muted">
                  <tr>
                    <th className="py-3 px-5 sm:px-6 font-medium min-w-[260px]">Product</th>
                    <th className="py-3 px-5 sm:px-6 font-medium text-right w-[120px]">Price</th>
                    <th className="py-3 px-5 sm:px-6 font-medium text-right w-[80px]">Qty</th>
                    <th className="py-3 px-5 sm:px-6 font-medium text-right w-[140px]">Subtotal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-default">
                  {order.items.map((item) => (
                    <tr key={item.productId} className="hover:bg-slate-50/50 transition-colors">
                      <td className="py-4 px-5 sm:px-6">
                        <div className="flex items-center gap-4">
                          <div className="h-14 w-14 shrink-0 rounded-lg bg-slate-100 border border-border-default overflow-hidden flex items-center justify-center">
                            {item.imageUrl ? (
                              <img
                                src={item.imageUrl}
                                alt={item.name}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <Package className="h-6 w-6 text-slate-400" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div
                              className="font-medium text-text-primary text-[15px] truncate"
                              title={item.name}
                            >
                              {item.name}
                            </div>
                            {item.sku && (
                              <div className="text-[13px] text-text-muted mt-0.5 truncate">
                                SKU: {item.sku}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-4 px-5 sm:px-6 text-right tabular-nums text-[15px]">
                        <div>
                          ₹{item.unitPrice.toFixed(2)}
                          {item.originalPrice && item.originalPrice > item.unitPrice && (
                            <div className="text-[13px] text-text-muted line-through mt-0.5">
                              ₹{item.originalPrice.toFixed(2)}
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="py-4 px-5 sm:px-6 text-right font-medium tabular-nums text-[15px]">
                        {item.quantity}
                      </td>
                      <td className="py-4 px-5 sm:px-6 text-right font-semibold tabular-nums text-text-primary text-[15px]">
                        ₹{(item.unitPrice * item.quantity).toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="border-t border-border-default px-5 sm:px-6 py-5 bg-slate-50 flex justify-end">
              <div className="w-full sm:w-[320px] space-y-3">
                <div className="flex justify-between text-[15px] text-text-muted">
                  <span>Subtotal</span>
                  <span className="tabular-nums">₹{order.subtotal.toFixed(2)}</span>
                </div>
                {order.tax > 0 && (
                  <div className="flex justify-between text-[15px] text-text-muted">
                    <span>Tax</span>
                    <span className="tabular-nums">₹{order.tax.toFixed(2)}</span>
                  </div>
                )}
                {order.discountTotal > 0 && (
                  <div className="flex justify-between text-[15px] text-success">
                    <span>Discount</span>
                    <span className="tabular-nums">-₹{order.discountTotal.toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between text-[16px] font-semibold pt-4 mt-1 border-t border-border-default text-text-primary items-baseline">
                  <span>Total</span>
                  <span className="tabular-nums text-[18px]">₹{order.total.toFixed(2)}</span>
                </div>
              </div>
            </div>
          </Card>
        </div>

        {/* Sidebar Column */}
        <div className="space-y-4 sm:space-y-5">
          {/* Status Card */}
          <Card className="p-5 shadow-sm rounded-xl border border-border-default flex flex-col h-auto">
            <h3 className="text-[18px] font-semibold text-text-primary mb-4">Status Overview</h3>

            <div className="space-y-5">
              <div>
                <div className="text-[13px] font-medium text-text-muted mb-2">Order Status</div>
                <div className="flex items-center justify-between">
                  {(() => {
                    const c = getStatusConfig(order.orderStatus);
                    return (
                      <StatusBadge status={c.status} icon={c.icon} className="capitalize">
                        {c.label}
                      </StatusBadge>
                    );
                  })()}
                  {!isReadOnly && (
                    <button
                      onClick={() => setStatusDialogOpen(true)}
                      className="text-[14px] font-medium text-primary hover:underline px-2 py-1 -mr-2 rounded-md hover:bg-primary/10 transition-colors"
                    >
                      Update
                    </button>
                  )}
                </div>
              </div>

              <div className="pt-5 border-t border-border-default/50">
                <div className="text-[13px] font-medium text-text-muted mb-2">
                  Reservation Status
                </div>
                <div className="space-y-2 text-[14px]">
                  <div className="font-medium text-text-primary">
                    {getReservationStatusLabel(order.reservation, order.orderStatus)}
                  </div>
                  {hasReservation ? (
                    <>
                      <div className="text-text-secondary">{reservationResult}</div>
                      {cancellationReason && (
                        <div className="text-text-secondary">{cancellationReason}</div>
                      )}
                      <dl className="grid grid-cols-[110px_minmax(0,1fr)] gap-x-3 gap-y-1 text-[13px] text-text-muted">
                        <dt>Reserved at</dt>
                        <dd>{formatReservationTimestamp(reservation.reservedAt)}</dd>
                        <dt>Reserved until</dt>
                        <dd>{formatReservationTimestamp(reservation.expiresAt)}</dd>
                        <dt>Completed at</dt>
                        <dd>{formatReservationTimestamp(reservation.completedAt)}</dd>
                        <dt>Reservation result</dt>
                        <dd>{reservationResult}</dd>
                      </dl>
                    </>
                  ) : legacyReservationWarning ? (
                    <div className="text-text-secondary">{legacyReservationWarning}</div>
                  ) : null}
                </div>
              </div>

              <div className="pt-5 border-t border-border-default/50">
                <div className="text-[13px] font-medium text-text-muted mb-2">Payment Status</div>
                <div className="flex items-center justify-between">
                  {(() => {
                    const c = getPaymentConfig(order.paymentStatus);
                    return (
                      <StatusBadge status={c.status} className="capitalize">
                        {c.label}
                      </StatusBadge>
                    );
                  })()}
                  {!isReadOnly && (
                    <button
                      onClick={() => setPaymentDialogOpen(true)}
                      className="text-[14px] font-medium text-primary hover:underline px-2 py-1 -mr-2 rounded-md hover:bg-primary/10 transition-colors"
                    >
                      Update
                    </button>
                  )}
                </div>
              </div>
            </div>
          </Card>

          {/* Customer Details */}
          <Card className="p-5 shadow-sm rounded-xl border border-border-default flex flex-col h-auto">
            <h3 className="text-[18px] font-semibold text-text-primary mb-4 flex items-center gap-2">
              <User className="h-[20px] w-[20px] text-slate-400" />
              Customer Details
            </h3>
            <div className="space-y-4 text-[15px]">
              <div>
                <div className="text-[13px] text-text-muted mb-1">Name</div>
                <div className="font-medium text-text-primary">{order.customerName}</div>
              </div>
              <div>
                <div className="text-[13px] text-text-muted mb-1">Email</div>
                <div className="font-medium text-text-primary break-all">{order.customerEmail}</div>
              </div>
              {order.customerPhone && (
                <div>
                  <div className="text-[13px] text-text-muted mb-1">Phone</div>
                  <div className="font-medium text-text-primary tabular-nums">
                    {order.customerPhone}
                  </div>
                </div>
              )}
            </div>
          </Card>

          {/* Invoice */}
          <Card className="p-5 shadow-sm rounded-xl border border-border-default flex flex-col h-auto">
            <h3 className="text-[18px] font-semibold text-text-primary mb-4 flex items-center gap-2">
              <FileText className="h-[20px] w-[20px] text-slate-400" />
              Invoice Document
            </h3>
            {order.invoiceUrl ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between p-4 bg-slate-50 border border-border-default rounded-lg">
                  <div className="truncate pr-4 min-w-0">
                    <div
                      className="text-[14px] font-medium text-text-primary truncate"
                      title={order.invoiceName ?? undefined}
                    >
                      {order.invoiceName}
                    </div>
                    {order.invoiceSize && (
                      <div className="text-[13px] text-text-muted mt-0.5">
                        {(order.invoiceSize / 1024).toFixed(1)} KB
                      </div>
                    )}
                  </div>
                  <a
                    href={order.invoiceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="shrink-0 text-[14px] font-medium text-primary hover:underline px-2 py-1 rounded hover:bg-primary/10 transition-colors"
                  >
                    View
                  </a>
                </div>
                {!isReadOnly && (
                  <button
                    onClick={() => setInvoiceDialogOpen(true)}
                    className="w-full text-[14px] font-medium text-text-muted hover:text-text-primary transition-colors text-center py-2 hover:bg-slate-50 rounded-lg"
                  >
                    Upload New Invoice
                  </button>
                )}
              </div>
            ) : (
              <div className="text-center py-5 px-4">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 mb-3">
                  <FileText className="h-6 w-6 text-slate-400" />
                </div>
                <p className="text-[14px] text-text-muted mb-4">No invoice uploaded yet.</p>
                {!isReadOnly && (
                  <button
                    onClick={() => setInvoiceDialogOpen(true)}
                    className="text-[14px] font-medium text-primary hover:underline px-3 py-1.5 rounded-md hover:bg-primary/10 transition-colors"
                  >
                    Upload Invoice
                  </button>
                )}
              </div>
            )}
          </Card>
        </div>
      </div>

      {!isReadOnly && (
        <>
          <UpdateOrderStatusDialog
            order={order}
            open={statusDialogOpen}
            onOpenChange={setStatusDialogOpen}
          />
          <UpdatePaymentStatusDialog
            order={order}
            open={paymentDialogOpen}
            onOpenChange={setPaymentDialogOpen}
          />
          <UpdateQuantitiesDialog
            order={order}
            open={qtyDialogOpen}
            onOpenChange={setQtyDialogOpen}
          />
          <UploadInvoiceDialog
            order={order}
            open={invoiceDialogOpen}
            onOpenChange={setInvoiceDialogOpen}
          />
        </>
      )}
    </div>
  );
}
