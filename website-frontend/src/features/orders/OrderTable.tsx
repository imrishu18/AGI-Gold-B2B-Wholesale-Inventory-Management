import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../components/data-table/Table';
import { StatusBadge } from '../../components/common/StatusBadge';
import { OrderSummary } from './models';
import { Link } from 'react-router-dom';
import { Eye, FileText, CheckCircle, Clock, XCircle, Truck, Package } from 'lucide-react';
import { getReservationStatusLabel } from './reservation';

interface OrderTableProps {
  data: OrderSummary[];
}

export function OrderTable({ data }: OrderTableProps) {
  const getStatusConfig = (status: OrderSummary['orderStatus']) => {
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

  const getPaymentStatusConfig = (status: OrderSummary['paymentStatus']) => {
    switch (status) {
      case 'pending':
        return { status: 'warning' as const, label: 'Pending' };
      case 'partially_paid':
        return { status: 'info' as const, label: 'Partially Paid' };
      case 'paid':
        return { status: 'success' as const, label: 'Paid' };
    }
  };

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Order ID</TableHead>
          <TableHead>Customer</TableHead>
          <TableHead>Products</TableHead>
          <TableHead>Qty</TableHead>
          <TableHead>Order Status</TableHead>
          <TableHead>Reservation</TableHead>
          <TableHead>Payment</TableHead>
          <TableHead>Invoice</TableHead>
          <TableHead>Created</TableHead>
          <TableHead className="text-right">Action</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {data.length === 0 ? (
          <TableRow>
            <TableCell colSpan={10} className="h-24 text-center text-text-muted">
              No orders found.
            </TableCell>
          </TableRow>
        ) : (
          data.map((order) => {
            const oStatus = getStatusConfig(order.orderStatus);
            const pStatus = getPaymentStatusConfig(order.paymentStatus);

            return (
              <TableRow key={order.id}>
                <TableCell className="font-medium">{order.businessOrderId}</TableCell>
                <TableCell>{order.customerName}</TableCell>
                <TableCell
                  className="text-text-secondary truncate max-w-[200px]"
                  title={order.productSummary}
                >
                  {order.productSummary}
                </TableCell>
                <TableCell>{order.totalQuantity}</TableCell>
                <TableCell>
                  <StatusBadge status={oStatus.status} icon={oStatus.icon}>
                    {oStatus.label}
                  </StatusBadge>
                </TableCell>
                <TableCell>
                  <span className="text-sm text-text-secondary">
                    {getReservationStatusLabel(order.reservation, order.orderStatus)}
                  </span>
                </TableCell>
                <TableCell>
                  <StatusBadge status={pStatus.status}>{pStatus.label}</StatusBadge>
                </TableCell>
                <TableCell>
                  {order.invoiceStatus === 'uploaded' ? (
                    <span className="flex items-center text-text-secondary text-sm">
                      <FileText className="h-4 w-4 mr-1 text-primary" /> Yes
                    </span>
                  ) : (
                    <span className="text-text-muted text-sm">-</span>
                  )}
                </TableCell>
                <TableCell className="text-text-secondary whitespace-nowrap">
                  {new Date(order.createdAt).toLocaleDateString()}
                </TableCell>
                <TableCell className="text-right">
                  <Link
                    to={`/orders/${order.businessOrderId}`}
                    className="inline-flex items-center text-sm font-medium text-primary hover:underline min-w-max"
                  >
                    <Eye className="h-4 w-4 mr-1" />
                    View
                  </Link>
                </TableCell>
              </TableRow>
            );
          })
        )}
      </TableBody>
    </Table>
  );
}
