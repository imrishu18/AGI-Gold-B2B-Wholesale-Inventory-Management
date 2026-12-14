import { InferSchemaType, model, models, Schema } from "mongoose";
import { ROLES } from "../constants/roles";
const cartItemSchema = new Schema({ productId: { type: Schema.Types.ObjectId, ref: "Product", required: true }, quantity: { type: Number, required: true, min: 1 }, addedAt: { type: Date, default: Date.now } }, { _id: false });
const cartSchema = new Schema({ userId: { type: Schema.Types.ObjectId, required: true }, userType: { type: String, required: true, enum: [ROLES.CUSTOMER, ROLES.SALESPERSON] }, items: { type: [cartItemSchema], default: [] } }, { timestamps: true });
cartSchema.index({ userId: 1, userType: 1 }, { unique: true }); cartSchema.index({ "items.productId": 1 });
export type Cart = InferSchemaType<typeof cartSchema>;
export const CartModel = models.Cart ?? model<Cart>("Cart", cartSchema);
