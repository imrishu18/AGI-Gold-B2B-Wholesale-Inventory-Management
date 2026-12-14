import type { Request, Response } from "express";
import {
  getAdminUnreadCount,
  listAdminNotifications,
  markAdminNotificationRead,
  markAllAdminNotificationsRead,
} from "../services/adminNotification.service";
import { successResponse } from "../utils/apiResponse";

export const getAdminNotificationsController = async (
  req: Request,
  res: Response,
) => {
  const query = {
    page: Number(req.query.page) || 1,
    limit: Number(req.query.limit) || 20,
    isRead:
      req.query.isRead !== undefined ? req.query.isRead === "true" : undefined,
    type: req.query.type as any,
  };
  const result = await listAdminNotifications(query);
  return successResponse(res, "Admin notifications retrieved successfully", result);
};

export const getAdminUnreadCountController = async (
  _req: Request,
  res: Response,
) => {
  const count = await getAdminUnreadCount();
  return successResponse(res, "Unread count retrieved successfully", { unreadCount: count });
};

export const markAdminNotificationReadController = async (
  req: Request,
  res: Response,
) => {
  const notification = await markAdminNotificationRead(req.params.notificationId as string);
  return successResponse(res, "Notification marked as read", { notification });
};

export const markAllAdminNotificationsReadController = async (
  _req: Request,
  res: Response,
) => {
  const result = await markAllAdminNotificationsRead();
  return successResponse(res, "All admin notifications marked as read", result);
};
