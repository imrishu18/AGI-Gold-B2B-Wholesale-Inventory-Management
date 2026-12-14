import { InferSchemaType, model, models, Schema } from "mongoose";

export const ADMIN_NOTIFICATION_TYPES = {
  LOW_STOCK: "low_stock",
  OUT_OF_STOCK: "out_of_stock",
  NEW_ORDER: "new_order",
  SALESPERSON_PENDING: "salesperson_pending",
} as const;

export const ADMIN_NOTIFICATION_TYPE_VALUES = Object.values(ADMIN_NOTIFICATION_TYPES);
export type AdminNotificationType = (typeof ADMIN_NOTIFICATION_TYPE_VALUES)[number];

const adminNotificationSchema = new Schema(
  {
    type: { type: String, required: true, enum: ADMIN_NOTIFICATION_TYPE_VALUES, index: true },
    title: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true },
    referenceId: { type: String, trim: true },
    isRead: { type: Boolean, default: false, index: true },
  },
  { timestamps: true },
);

adminNotificationSchema.index({ isRead: 1, createdAt: -1 });

export type AdminNotification = InferSchemaType<typeof adminNotificationSchema>;
export const AdminNotificationModel = models.AdminNotification ?? model<AdminNotification>("AdminNotification", adminNotificationSchema);
