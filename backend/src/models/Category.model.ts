import { InferSchemaType, model, models, Schema } from "mongoose";

import { cloudinaryFileSchema } from "./shared";

const categorySchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    image: { type: cloudinaryFileSchema, required: true },
    isDeleted: { type: Boolean, default: false, index: true },
  },
  { timestamps: true },
);

categorySchema.index(
  { name: 1 },
  {
    name: "category_active_name_unique",
    unique: true,
    partialFilterExpression: { isDeleted: false },
    collation: { locale: "en", strength: 2 },
  },
);
categorySchema.index({ name: "text" });

export type Category = InferSchemaType<typeof categorySchema>;
export const CategoryModel =
  models.Category ?? model<Category>("Category", categorySchema);
