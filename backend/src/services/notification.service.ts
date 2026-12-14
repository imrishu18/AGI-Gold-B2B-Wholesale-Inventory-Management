import type { QueryFilter } from "mongoose";
import { ROLES } from "../constants/roles";
import type { NotificationType } from "../constants/notificationTypes";
import {
  NotificationModel,
  type Notification,
} from "../models/Notification.model";
import { AppError } from "../utils/appError";
import { createPaginationMeta, normalizePagination } from "../utils/pagination";

export interface NotificationQuery {
  page: number;
  limit: number;
  isRead?: boolean;
  type?: NotificationType;
}

const safeNotification = (value: Record<string, unknown>) => ({
  id: String(value._id),
  orderId: value.orderId,
  orderCode: value.orderCode,
  title: value.title,
  message: value.message,
  type: value.type,
  isRead: value.isRead,
  createdAt: value.createdAt,
  updatedAt: value.updatedAt,
});

export const listNotifications = async (
  customerId: string,
  query: NotificationQuery,
) => {
  const { page, limit } = normalizePagination(query, {
    page: 1,
    limit: 20,
    maxLimit: 100,
  });
  const filter: QueryFilter<Notification> = {
    userId: customerId,
    userType: ROLES.CUSTOMER,
  };
  if (query.isRead !== undefined) filter.isRead = query.isRead;
  if (query.type) filter.type = query.type;
  const [rows, total] = await Promise.all([
    NotificationModel.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    NotificationModel.countDocuments(filter),
  ]);
  return {
    notifications: rows.map(row =>
      safeNotification(row as unknown as Record<string, unknown>),
    ),
    meta: createPaginationMeta(page, limit, total),
  };
};

export const getUnreadCount = (customerId: string): Promise<number> =>
  NotificationModel.countDocuments({
    userId: customerId,
    userType: ROLES.CUSTOMER,
    isRead: false,
  });

export const markNotificationRead = async (
  customerId: string,
  notificationId: string,
) => {
  const notification = await NotificationModel.findOneAndUpdate(
    {
      _id: notificationId,
      userId: customerId,
      userType: ROLES.CUSTOMER,
    },
    { $set: { isRead: true } },
    { returnDocument: "after" },
  ).lean();
  if (!notification) throw new AppError("Notification not found", 404);
  return safeNotification(
    notification as unknown as Record<string, unknown>,
  );
};

export const markAllNotificationsRead = async (customerId: string) => {
  const result = await NotificationModel.updateMany(
    {
      userId: customerId,
      userType: ROLES.CUSTOMER,
      isRead: false,
    },
    { $set: { isRead: true } },
  );
  return { modifiedCount: result.modifiedCount, unreadCount: 0 };
};

