import { InferSchemaType, model, models, Schema } from "mongoose";
import { ROLE_VALUES } from "../constants/roles";
const passwordOTPSchema = new Schema({ email: { type: String, required: true, lowercase: true, trim: true, index: true }, role: { type: String, required: true, enum: ROLE_VALUES, index: true }, otpHash: { type: String, required: true, select: false }, expiresAt: { type: Date, required: true }, attempts: { type: Number, default: 0, min: 0 }, verified: { type: Boolean, default: false }, purpose: { type: String, enum: ["PASSWORD_RESET", "CHANGE_EMAIL"], default: "PASSWORD_RESET" }, pendingEmail: { type: String, lowercase: true, trim: true } }, { timestamps: true });
passwordOTPSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 }); passwordOTPSchema.index({ email: 1, role: 1, purpose: 1, createdAt: -1 });
export type PasswordOTP = InferSchemaType<typeof passwordOTPSchema>;
export const PasswordOTPModel = models.PasswordOTP ?? model<PasswordOTP>("PasswordOTP", passwordOTPSchema);
