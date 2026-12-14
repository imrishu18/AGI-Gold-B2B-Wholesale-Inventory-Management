import { InferSchemaType, model, models, Schema } from "mongoose";
import { CUSTOMER_CATEGORIES, CUSTOMER_CATEGORY_VALUES } from "../constants/customerCategory";
import { ROLES } from "../constants/roles";
import { cloudinaryFileSchema } from "./shared";
const customerSchema = new Schema({ name: { type: String, required: true, trim: true }, phone: { type: String, required: true, unique: true, trim: true }, email: { type: String, required: true, unique: true, lowercase: true, trim: true }, password: { type: String, required: true, select: false }, profilePic: cloudinaryFileSchema, document: cloudinaryFileSchema, panOrGst: { type: String, unique: true, sparse: true, uppercase: true, trim: true }, category: { type: String, enum: CUSTOMER_CATEGORY_VALUES, default: CUSTOMER_CATEGORIES.C, index: true }, role: { type: String, enum: [ROLES.CUSTOMER], default: ROLES.CUSTOMER, immutable: true }, isActive: { type: Boolean, default: true, index: true } }, { timestamps: true });
customerSchema.index({ name: "text", phone: "text", email: "text", panOrGst: "text" });
export type Customer = InferSchemaType<typeof customerSchema>;
export const CustomerModel = models.Customer ?? model<Customer>("Customer", customerSchema);
