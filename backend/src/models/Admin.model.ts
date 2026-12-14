import { InferSchemaType, model, models, Schema } from "mongoose";
import { ROLES } from "../constants/roles";
const adminSchema = new Schema({ name: { type: String, required: true, trim: true }, loginId: { type: String, required: true, unique: true, trim: true }, email: { type: String, unique: true, sparse: true, lowercase: true, trim: true }, phone: { type: String, unique: true, sparse: true, trim: true }, password: { type: String, required: true, select: false }, role: { type: String, enum: [ROLES.ADMIN], default: ROLES.ADMIN, immutable: true }, isActive: { type: Boolean, default: true, index: true } }, { timestamps: true });
adminSchema.index({ name: "text", loginId: "text", email: "text", phone: "text" });
export type Admin = InferSchemaType<typeof adminSchema>;
export const AdminModel = models.Admin ?? model<Admin>("Admin", adminSchema);
