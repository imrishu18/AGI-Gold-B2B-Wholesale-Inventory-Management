import { InferSchemaType, model, models, Schema } from "mongoose";
import { ROLE_VALUES } from "../constants/roles";
const deviceInfoSchema = new Schema({ userAgent: { type: String, trim: true }, ipAddress: { type: String, trim: true }, deviceName: { type: String, trim: true } }, { _id: false });
const refreshTokenSchema = new Schema({ userId: { type: Schema.Types.ObjectId, required: true, index: true }, userType: { type: String, required: true, enum: ROLE_VALUES, index: true }, tokenHash: { type: String, required: true, unique: true, select: false }, deviceInfo: deviceInfoSchema, expiresAt: { type: Date, required: true }, isRevoked: { type: Boolean, default: false, index: true } }, { timestamps: true });
refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 }); refreshTokenSchema.index({ userId: 1, userType: 1, isRevoked: 1 });
export type RefreshToken = InferSchemaType<typeof refreshTokenSchema>;
export const RefreshTokenModel = models.RefreshToken ?? model<RefreshToken>("RefreshToken", refreshTokenSchema);
