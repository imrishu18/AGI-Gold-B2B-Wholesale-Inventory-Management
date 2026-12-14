import { Schema } from "mongoose";
export const cloudinaryFileSchema = new Schema({ url: { type: String, required: true, trim: true }, publicId: { type: String, required: true, trim: true }, originalName: { type: String, trim: true }, fileType: { type: String, trim: true }, size: { type: Number, min: 0 } }, { _id: false });
