import type { ClientSession } from "mongoose";

import { CounterModel } from "../models/Counter.model";

export const formatOrderId = (sequence: number): string => {
  if (!Number.isSafeInteger(sequence) || sequence < 1) {
    throw new Error("Order sequence must be a positive safe integer");
  }
  return `ORD-${String(sequence).padStart(6, "0")}`;
};

export const generateOrderId = async (
  session: ClientSession,
): Promise<string> => {
  const counter = await CounterModel.findOneAndUpdate(
    { name: "order" },
    { $inc: { sequence: 1 } },
    { upsert: true, returnDocument: "after", session, setDefaultsOnInsert: true },
  );
  if (!counter) throw new Error("Unable to generate order ID");
  return formatOrderId(counter.sequence);
};
