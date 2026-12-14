import { Router } from "express";
import {
  listNotificationsController,
  markAllReadController,
  markReadController,
  unreadCountController,
} from "../controllers/notification.controller";
import { ROLES } from "../constants/roles";
import { authenticate } from "../middleware/auth.middleware";
import { authorize } from "../middleware/role.middleware";
import { validate } from "../middleware/validate.middleware";
import {
  notificationIdSchema,
  notificationListSchema,
} from "../validators/notification.validator";

export const notificationRouter = Router();
notificationRouter.use(authenticate, authorize(ROLES.CUSTOMER));
notificationRouter.get(
  "/",
  validate(notificationListSchema),
  listNotificationsController,
);
notificationRouter.get("/unread-count", unreadCountController);
notificationRouter.put("/read-all", markAllReadController);
notificationRouter.put(
  "/:notificationId/read",
  validate(notificationIdSchema),
  markReadController,
);
