import type { RequestHandler } from "express";
import {
  getUnreadCount,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationQuery,
} from "../services/notification.service";
import { successResponse } from "../utils/apiResponse";
import { AppError } from "../utils/appError";
import { asyncHandler } from "../utils/asyncHandler";

const customerId = (req: Parameters<RequestHandler>[0]): string => {
  if (!req.user) throw new AppError("Authentication required", 401);
  return req.user.id;
};

export const listNotificationsController = asyncHandler(async (req, res) => {
  const result = await listNotifications(
    customerId(req),
    req.query as unknown as NotificationQuery,
  );
  return successResponse(
    res,
    "Notifications retrieved successfully",
    { notifications: result.notifications },
    200,
    result.meta,
  );
});
export const unreadCountController = asyncHandler(async (req, res) =>
  successResponse(res, "Unread count retrieved successfully", {
    unreadCount: await getUnreadCount(customerId(req)),
  }),
);
export const markReadController = asyncHandler(async (req, res) =>
  successResponse(res, "Notification marked as read", {
    notification: await markNotificationRead(
      customerId(req),
      req.params.notificationId as string,
    ),
  }),
);
export const markAllReadController = asyncHandler(async (req, res) =>
  successResponse(
    res,
    "All notifications marked as read",
    await markAllNotificationsRead(customerId(req)),
  ),
);
