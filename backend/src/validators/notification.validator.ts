import { Types } from "mongoose";
import { z } from "zod";
import { NOTIFICATION_TYPE_VALUES } from "../constants/notificationTypes";

const positive = (fallback: number, max: number) =>
  z.preprocess(
    value => value === undefined ? fallback : Number(value),
    z.number().int().positive().max(max),
  );

const MAX_PAGE = 10_000;

export const notificationListSchema = z.object({
  query: z.object({
    page: positive(1, MAX_PAGE),
    limit: positive(20, 100),
    isRead: z.enum(["true", "false"]).transform(v => v === "true").optional(),
    type: z.enum(NOTIFICATION_TYPE_VALUES).optional(),
  }),
});

export const notificationIdSchema = z.object({
  params: z.object({
    notificationId: z
      .string()
      .refine(Types.ObjectId.isValid, "Invalid notification ID"),
  }),
});
