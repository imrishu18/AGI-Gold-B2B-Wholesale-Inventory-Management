import { OrderReservation, OrderStatus } from './models';

export function formatReservationTimestamp(value?: string | null): string {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleString();
}

export function hasReservationMetadata(
  reservation?: OrderReservation
): reservation is OrderReservation {
  return Boolean(reservation);
}

export function getLegacyReservationStatusLabel(orderStatus?: OrderStatus): string {
  return orderStatus === 'pending' ? 'Legacy pending order — stock is not reserved' : 'Legacy order';
}

export function getLegacyReservationDetailWarning(
  reservation?: OrderReservation,
  orderStatus?: OrderStatus
): string | null {
  if (reservation || orderStatus !== 'pending') return null;
  return 'This order was created before stock reservations were enabled. Its stock is not currently reserved.';
}

export function getReservationStatusLabel(
  reservation?: OrderReservation,
  orderStatus?: OrderStatus
): string {
  switch (reservation?.status) {
    case 'active':
      return 'Reserved';
    case 'consumed':
      return 'Consumed on confirmation';
    case 'released':
      return 'Released';
    case 'expired':
      return 'Expired';
    case 'none':
      return 'No reservation';
    default:
      return getLegacyReservationStatusLabel(orderStatus);
  }
}

export function getReservationResult(reservation?: OrderReservation): string {
  if (!reservation) return '';
  switch (reservation.status) {
    case 'active':
      return `Stock reserved until ${formatReservationTimestamp(reservation.expiresAt)}`;
    case 'consumed':
      return 'Reservation consumed when the order was confirmed';
    case 'released':
      return reservation.reason === 'reservation_expired'
        ? 'Cancellation caused by reservation expiry'
        : 'Reservation released after cancellation';
    case 'expired':
      return 'Reservation expired after 48 hours';
    case 'none':
      return 'No reservation';
  }
}

export function getCancellationReason(reservation?: OrderReservation): string | null {
  if (reservation?.status === 'expired' || reservation?.reason === 'reservation_expired') {
    return 'Cancellation caused by reservation expiry';
  }
  if (reservation?.status === 'released') {
    return 'Manual cancellation';
  }
  return null;
}
