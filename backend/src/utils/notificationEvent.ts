import { NOTIFICATION_TYPES, type NotificationType } from "../constants/notificationTypes";

export type OrderNotificationEvent =
  | "confirmed"
  | "shipped"
  | "delivered"
  | "cancelled"
  | "payment_changed"
  | "invoice_uploaded"
  | "invoice_reuploaded"
  | "quantity_updated";

export interface OrderNotificationContent {
  type: NotificationType;
  title: string;
  message: string;
  orderCode: string;
  userType: "customer";
}

export const buildOrderNotificationContent = (
  event: OrderNotificationEvent,
  orderCode: string,
): OrderNotificationContent => {
  const eventContent: Record<OrderNotificationEvent, { type: NotificationType; title: string; message: string }> = {
    confirmed: { type: NOTIFICATION_TYPES.ORDER_STATUS, title: "Order confirmed", message: `Order ${orderCode} has been confirmed.` },
    shipped: { type: NOTIFICATION_TYPES.ORDER_STATUS, title: "Order shipped", message: `Order ${orderCode} has been shipped.` },
    delivered: { type: NOTIFICATION_TYPES.ORDER_STATUS, title: "Order delivered", message: `Order ${orderCode} has been delivered.` },
    cancelled: { type: NOTIFICATION_TYPES.ORDER_CANCELLED, title: "Order cancelled", message: `Order ${orderCode} has been cancelled.` },
    payment_changed: { type: NOTIFICATION_TYPES.PAYMENT_STATUS, title: "Payment status updated", message: `Payment status changed for ${orderCode}.` },
    invoice_uploaded: { type: NOTIFICATION_TYPES.INVOICE, title: "Invoice uploaded", message: `Invoice is available for ${orderCode}.` },
    invoice_reuploaded: { type: NOTIFICATION_TYPES.INVOICE, title: "Invoice replaced", message: `A replacement invoice is available for ${orderCode}.` },
    quantity_updated: { type: NOTIFICATION_TYPES.ORDER_UPDATE, title: "Order quantity updated", message: `Quantities changed for ${orderCode}.` },
  };
  const content = eventContent[event];
  if (!content) throw new Error("Unsupported order notification event");
  return { ...content, orderCode, userType: "customer" };
};

