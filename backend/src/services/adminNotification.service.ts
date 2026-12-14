import type { ClientSession, QueryFilter } from "mongoose";
import { AdminNotificationModel, ADMIN_NOTIFICATION_TYPES, type AdminNotificationType } from "../models/AdminNotification.model";
import { createPaginationMeta, normalizePagination } from "../utils/pagination";
import { AppError } from "../utils/appError";

export interface AdminNotificationQuery {
  page: number;
  limit: number;
  isRead?: boolean;
  type?: AdminNotificationType;
}

const safeNotification = (value: Record<string, unknown>) => ({
  _id: String(value._id),
  id: String(value._id),
  title: value.title,
  message: value.message,
  type: value.type,
  referenceId: value.referenceId,
  isRead: value.isRead,
  createdAt: value.createdAt,
  updatedAt: value.updatedAt,
});

export const resolveStockAlerts = async (referenceId: string, session?: ClientSession) => {
  await AdminNotificationModel.updateMany(
    {
      referenceId,
      type: { $in: [ADMIN_NOTIFICATION_TYPES.LOW_STOCK, ADMIN_NOTIFICATION_TYPES.OUT_OF_STOCK] },
      isRead: false,
    },
    { $set: { isRead: true } },
  ).session(session ?? null);
};

export const createAdminNotification = async (
  type: AdminNotificationType,
  title: string,
  message: string,
  referenceId?: string,
  session?: ClientSession
) => {
  // deduplication for stock alerts
  if (type === ADMIN_NOTIFICATION_TYPES.OUT_OF_STOCK || type === ADMIN_NOTIFICATION_TYPES.LOW_STOCK) {
    const existing = await AdminNotificationModel.findOne({
      type,
      referenceId,
      isRead: false
    }).session(session ?? null);
    if (existing) return existing;

    if (referenceId) {
      const otherType = type === ADMIN_NOTIFICATION_TYPES.OUT_OF_STOCK
        ? ADMIN_NOTIFICATION_TYPES.LOW_STOCK
        : ADMIN_NOTIFICATION_TYPES.OUT_OF_STOCK;
      await AdminNotificationModel.updateMany(
        { referenceId, type: otherType, isRead: false },
        { $set: { isRead: true } },
      ).session(session ?? null);
    }
  }

  const notification = new AdminNotificationModel({
    type,
    title,
    message,
    referenceId,
  });
  
  if (session) {
    await notification.save({ session });
  } else {
    await notification.save();
  }
  
  return notification;
};

export const listAdminNotifications = async (query: AdminNotificationQuery) => {
  const { page, limit } = normalizePagination(query, {
    page: 1,
    limit: 20,
    maxLimit: 100,
  });
  const filter: QueryFilter<typeof AdminNotificationModel> = {};
  if (query.isRead !== undefined) filter.isRead = query.isRead;
  if (query.type) filter.type = query.type;
  
  const [rows, total] = await Promise.all([
    AdminNotificationModel.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    AdminNotificationModel.countDocuments(filter),
  ]);
  
  return {
    notifications: rows.map(row => safeNotification(row as unknown as Record<string, unknown>)),
    meta: createPaginationMeta(page, limit, total),
  };
};

export const getAdminUnreadCount = (): Promise<number> =>
  AdminNotificationModel.countDocuments({ isRead: false });

export const markAdminNotificationRead = async (notificationId: string) => {
  const notification = await AdminNotificationModel.findOneAndUpdate(
    { _id: notificationId },
    { $set: { isRead: true } },
    { returnDocument: "after" },
  ).lean();
  if (!notification) throw new AppError("Notification not found", 404);
  return safeNotification(notification as unknown as Record<string, unknown>);
};

export const markAllAdminNotificationsRead = async () => {
  const result = await AdminNotificationModel.updateMany(
    { isRead: false },
    { $set: { isRead: true } },
  );
  return { modifiedCount: result.modifiedCount, unreadCount: 0 };
};
