import { InferSchemaType, model, models, Schema } from "mongoose";
import { cloudinaryFileSchema } from "./shared";
const bannerSchema = new Schema({ image: { type: cloudinaryFileSchema, required: true }, displayOrder: { type: Number, min: 0, index: true }, isActive: { type: Boolean, default: true, index: true } }, { timestamps: true });
bannerSchema.index({ isActive: 1, displayOrder: 1 });
export type Banner = InferSchemaType<typeof bannerSchema>;
export const BannerModel = models.Banner ?? model<Banner>("Banner", bannerSchema);
