import type { ClientSession } from "mongoose";
import { NOTIFICATION_TYPES, type NotificationType } from "../constants/notificationTypes";
import { NotificationModel } from "../models/Notification.model";

export const createOrderNotification = async (
  order: { _id: unknown; customerId: unknown; orderId: string },
  title: string, message: string, type: NotificationType,
  session?: ClientSession,
): Promise<void> => {
  await NotificationModel.create([{
    userId: order.customerId, orderId: order._id, orderCode: order.orderId,
    title, message, type, isRead: false,
  }], session ? { session } : undefined);
};
export { NOTIFICATION_TYPES };
