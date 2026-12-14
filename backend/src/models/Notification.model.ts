import { InferSchemaType, model, models, Schema } from "mongoose";
import { NOTIFICATION_TYPE_VALUES } from "../constants/notificationTypes";
import { ROLES } from "../constants/roles";
const notificationSchema = new Schema({ userId: { type: Schema.Types.ObjectId, ref: "Customer", required: true, index: true }, userType: { type: String, enum: [ROLES.CUSTOMER], default: ROLES.CUSTOMER, immutable: true }, orderId: { type: Schema.Types.ObjectId, ref: "Order", index: true }, orderCode: { type: String, trim: true, index: true }, title: { type: String, required: true, trim: true }, message: { type: String, required: true, trim: true }, type: { type: String, required: true, enum: NOTIFICATION_TYPE_VALUES, index: true }, isRead: { type: Boolean, default: false, index: true } }, { timestamps: true });
notificationSchema.index({ userId: 1, isRead: 1, createdAt: -1 });
export type Notification = InferSchemaType<typeof notificationSchema>;
export const NotificationModel = models.Notification ?? model<Notification>("Notification", notificationSchema);
