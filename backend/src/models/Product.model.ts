import { InferSchemaType, model, models, Schema } from "mongoose";
import { cloudinaryFileSchema } from "./shared";
const productSchema = new Schema({ name: { type: String, required: true, trim: true }, description: { type: String, trim: true, default: "" }, categoryId: { type: Schema.Types.ObjectId, ref: "Category", required: true, index: true }, images: { type: [cloudinaryFileSchema], required: true }, quantity: { type: Number, required: true, min: 0, index: true }, reservedQuantity: { type: Number, required: true, default: 0, min: 0 }, pricingMode: { type: String, required: true, enum: ["direct", "discount"], index: true }, basePrice: { type: Number, min: 0 }, discountA: { type: Number, min: 0, max: 100 }, discountB: { type: Number, min: 0, max: 100 }, discountC: { type: Number, min: 0, max: 100 }, priceA: { type: Number, required: true, min: 0 }, priceB: { type: Number, required: true, min: 0 }, priceC: { type: Number, required: true, min: 0 }, isDeleted: { type: Boolean, default: false, index: true } }, { timestamps: true });
productSchema.index({ name: "text", description: "text" }); productSchema.index({ categoryId: 1, isDeleted: 1, quantity: 1 }); productSchema.index({ priceA: 1, priceB: 1, priceC: 1 });
export type Product = InferSchemaType<typeof productSchema>;

productSchema.index(
  { categoryId: 1, name: 1 },
  {
    name: "product_active_category_name_unique",
    unique: true,
    partialFilterExpression: { isDeleted: false },
    collation: { locale: "en", strength: 2 },
  },
);

export const ProductModel = models.Product ?? model<Product>("Product", productSchema);
