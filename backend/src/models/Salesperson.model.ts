import { InferSchemaType, model, models, Schema } from "mongoose";
import { ROLES } from "../constants/roles";
import { SALESPERSON_STATUSES, SALESPERSON_STATUS_VALUES } from "../constants/salespersonStatus";
const salespersonSchema = new Schema({ name: { type: String, required: true, trim: true }, phone: { type: String, required: true, unique: true, trim: true }, email: { type: String, required: true, unique: true, lowercase: true, trim: true }, password: { type: String, required: true, select: false }, status: { type: String, enum: SALESPERSON_STATUS_VALUES, default: SALESPERSON_STATUSES.PENDING, index: true }, role: { type: String, enum: [ROLES.SALESPERSON], default: ROLES.SALESPERSON, immutable: true }, isActive: { type: Boolean, default: true, index: true }, approvedAt: Date, approvedBy: { type: Schema.Types.ObjectId, ref: "Admin" } }, { timestamps: true });
salespersonSchema.index({ name: "text", phone: "text", email: "text" });
export type Salesperson = InferSchemaType<typeof salespersonSchema>;
export const SalespersonModel = models.Salesperson ?? model<Salesperson>("Salesperson", salespersonSchema);
