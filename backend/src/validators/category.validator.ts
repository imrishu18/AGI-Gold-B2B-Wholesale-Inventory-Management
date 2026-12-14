import { Types } from "mongoose";
import { z } from "zod";

export const createCategorySchema = z.object({
  body: z.object({
    name: z.string().trim().min(1, "Category name is required").max(100),
  }),
});

export const updateCategorySchema = z.object({
  body: z.object({
    name: z.string().trim().min(1, "Category name cannot be empty").max(100).optional(),
  }),
});

export const categoryIdParamsSchema = z.object({
  params: z.object({
    categoryId: z
      .string()
      .refine((value) => Types.ObjectId.isValid(value), "Invalid category ID"),
  }),
});
