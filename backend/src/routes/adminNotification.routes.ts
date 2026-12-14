import { Router } from "express";
import { ROLES } from "../constants/roles";
import { authenticate } from "../middleware/auth.middleware";
import { authorize } from "../middleware/role.middleware";
import {
  getAdminNotificationsController,
  getAdminUnreadCountController,
  markAdminNotificationReadController,
  markAllAdminNotificationsReadController,
} from "../controllers/adminNotification.controller";
import { z } from "zod";
import { validate } from "../middleware/validate.middleware";

const adminNotificationListQuerySchema = z.object({
  query: z.object({
    page: z.string().regex(/^\d+$/).optional(),
    limit: z.string().regex(/^\d+$/).optional(),
    isRead: z.enum(["true", "false"]).optional(),
    type: z.string().optional(),
  }),
});

const adminNotificationIdParamsSchema = z.object({
  params: z.object({
    notificationId: z.string().regex(/^[0-9a-fA-F]{24}$/),
  }),
});

export const adminNotificationRouter = Router();

adminNotificationRouter.use(authenticate, authorize(ROLES.ADMIN));

adminNotificationRouter.get(
  "/",
  validate(adminNotificationListQuerySchema),
  getAdminNotificationsController,
);

adminNotificationRouter.get("/unread-count", getAdminUnreadCountController);

adminNotificationRouter.put(
  "/mark-all-read",
  markAllAdminNotificationsReadController,
);

adminNotificationRouter.put(
  "/read-all",
  markAllAdminNotificationsReadController,
);

adminNotificationRouter.put(
  "/:notificationId/read",
  validate(adminNotificationIdParamsSchema),
  markAdminNotificationReadController,
);
