import { Types } from "mongoose";
import { z } from "zod";

import { CUSTOMER_CATEGORY_VALUES } from "../constants/customerCategory";

const optionalInteger = (defaultValue: number, maximum: number) =>
  z.preprocess(
    (value) =>
      value === undefined || value === null || value === ""
        ? defaultValue
        : Number(value),
    z.number().int().positive().max(maximum),
  );

const MAX_PAGE = 10_000;

export const customerListQuerySchema = z.object({
  query: z.object({
    page: optionalInteger(1, MAX_PAGE),
    limit: optionalInteger(10, 100),
    search: z.string().trim().max(200).optional(),
    category: z.enum(CUSTOMER_CATEGORY_VALUES).optional(),
  }),
});

export const customerSearchQuerySchema = z.object({
  query: z.object({
    page: optionalInteger(1, MAX_PAGE),
    search: z.string().trim().max(200).optional(),
    limit: optionalInteger(10, 50),
  }),
});

export const customerIdParamsSchema = z.object({
  params: z.object({
    customerId: z
      .string()
      .refine((value) => Types.ObjectId.isValid(value), "Invalid customer ID"),
  }),
});

export const customerCategorySchema = z.object({
  body: z.object({
    category: z.enum(CUSTOMER_CATEGORY_VALUES),
  }),
});

export const updateMyProfileSchema = z.object({
  body: z.object({
    name: z.string().trim().min(1, "Name cannot be empty").max(100).optional(),
    panOrGst: z
      .string()
      .trim()
      .min(1, "PAN/GST cannot be empty")
      .max(30)
      .optional(),
  }),
});
