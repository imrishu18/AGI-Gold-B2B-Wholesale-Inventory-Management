import type { OrderDetail, OrderSummary, PlacedOrder } from "./api/order-api";

export type Reservation = NonNullable<PlacedOrder["reservation"]>;
export type ReservationStatus = Reservation["status"];

export function formatReservationDateTime(value: string | Date | null | undefined): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function reservationStatusLabel(status: ReservationStatus): string {
  switch (status) {
    case "active":
      return "Stock reserved";
    case "consumed":
      return "Reservation consumed";
    case "released":
      return "Reservation released";
    case "expired":
      return "Reservation expired";
    case "none":
      return "No stock reservation";
  }
}

export function reservationResultText(reservation: Reservation | undefined): string {
  if (!reservation) return "Legacy order - no reservation information";
  switch (reservation.status) {
    case "active": {
      const expiresAt = formatReservationDateTime(reservation.expiresAt);
      return expiresAt ? `Stock reserved until ${expiresAt}` : "Stock reserved while this order awaits admin confirmation.";
    }
    case "consumed":
      return "The stock reservation was consumed when this order was confirmed.";
    case "released":
      return reservation.reason === "reservation_expired"
        ? "The order was not confirmed within 48 hours, so the reserved stock was released."
        : "The reserved stock was released when this order was cancelled.";
    case "expired":
      return "The order was not confirmed within 48 hours, so the reserved stock was released.";
    case "none":
      return "No stock reservation is attached to this order.";
  }
}

export function orderListReservationLabel(order: OrderSummary): string | null {
  const normalizedStatus = order.orderStatus.trim().toLowerCase();
  const reservation = order.reservation;
  if (!reservation) return null;
  if (normalizedStatus === "pending" && reservation.status === "active") return "Stock reserved";
  if (reservation.status === "expired") return "Reservation expired";
  if (reservation.status === "released" && reservation.reason === "reservation_expired") return "Reservation expired";
  return null;
}

export function isReservationExpiredCancellation(order: OrderDetail | OrderSummary): boolean {
  return order.reservation?.status === "expired" || (order.reservation?.status === "released" && order.reservation.reason === "reservation_expired");
}
