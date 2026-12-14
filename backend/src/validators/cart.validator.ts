import { Types } from "mongoose";
import { z } from "zod";

const productId = z
  .string()
  .refine((value) => Types.ObjectId.isValid(value), "Invalid product ID");
const quantity = z.number().int().min(1);

export const addCartItemSchema = z.object({
  body: z.object({
    productId,
    quantity,
  }),
});

export const updateCartItemSchema = z.object({
  params: z.object({ productId }),
  body: z.object({ quantity }),
});

export const cartProductParamsSchema = z.object({
  params: z.object({ productId }),
});
