import { Types } from "mongoose";
import { z } from "zod";

const displayOrder = z.preprocess(
  (value) => {
    if (value === undefined || value === null || value === "") {
      return undefined;
    }
    return typeof value === "string" ? Number(value) : value;
  },
  z.number().int().min(0).optional(),
);

export const bannerBodySchema = z.object({
  body: z.object({ displayOrder }),
});

export const bannerIdParamsSchema = z.object({
  params: z.object({
    bannerId: z
      .string()
      .refine((value) => Types.ObjectId.isValid(value), "Invalid banner ID"),
  }),
});
