import { InferSchemaType, model, models, Schema } from "mongoose";
const counterSchema = new Schema({ name: { type: String, required: true, unique: true, trim: true }, sequence: { type: Number, default: 0, min: 0 } }, { timestamps: true });
export type Counter = InferSchemaType<typeof counterSchema>;
export const CounterModel = models.Counter ?? model<Counter>("Counter", counterSchema);
