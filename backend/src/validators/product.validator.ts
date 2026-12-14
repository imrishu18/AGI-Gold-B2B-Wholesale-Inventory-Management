import { Types } from "mongoose";
import { z } from "zod";

const optionalNumber = (schema: z.ZodNumber) =>
  z.preprocess(
    (value) =>
      value === undefined || value === null || value === ""
        ? undefined
        : Number(value),
    schema.optional(),
  );

const requiredNumber = (schema: z.ZodNumber) =>
  z.preprocess(
    (value) =>
      value === undefined || value === null || value === ""
        ? undefined
        : Number(value),
    schema,
  );

const objectId = z
  .string()
  .refine((value) => Types.ObjectId.isValid(value), "Invalid ObjectId");
const nonNegative = z.number().finite().min(0, "Must be greater than or equal to 0");
const positive = z.number().finite().gt(0, "Must be greater than 0");
const discount = z.number().finite().min(0, "Must be greater than or equal to 0").max(100, "Must be 100 or less");
const MAX_PAGE = 10_000;

const pricingFields = {
  pricingMode: z.enum(["direct", "discount"]),
  priceA: optionalNumber(positive),
  priceB: optionalNumber(positive),
  priceC: optionalNumber(positive),
  basePrice: optionalNumber(positive),
  discountA: optionalNumber(discount),
  discountB: optionalNumber(discount),
  discountC: optionalNumber(discount),
};

export const createProductSchema = z.object({
  body: z
    .object({
      name: z.string().trim().min(1).max(200),
      description: z.string().trim().max(5000).optional().default(""),
      categoryId: objectId,
      quantity: requiredNumber(nonNegative),
      ...pricingFields,
    })
    .superRefine((value, context) => {
      const required =
        value.pricingMode === "direct"
          ? (["priceA", "priceB", "priceC"] as const)
          : (["basePrice", "discountA", "discountB", "discountC"] as const);
      for (const field of required) {
        if (value[field] === undefined) {
          context.addIssue({
            code: "custom",
            path: [field],
            message: `${field} is required for ${value.pricingMode} pricing`,
          });
        }
      }
    }),
});

export const updateProductSchema = z.object({
  body: z.object({
    name: z.string().trim().min(1).max(200).optional(),
    description: z.string().trim().max(5000).optional(),
    categoryId: objectId.optional(),
    quantity: optionalNumber(nonNegative),
    pricingMode: z.enum(["direct", "discount"]).optional(),
    priceA: optionalNumber(positive),
    priceB: optionalNumber(positive),
    priceC: optionalNumber(positive),
    basePrice: optionalNumber(positive),
    discountA: optionalNumber(discount),
    discountB: optionalNumber(discount),
    discountC: optionalNumber(discount),
  }).superRefine((value, context) => {
    if (value.pricingMode) {
      const required =
        value.pricingMode === "direct"
          ? (["priceA", "priceB", "priceC"] as const)
          : (["basePrice", "discountA", "discountB", "discountC"] as const);
      for (const field of required) {
        if (value[field] === undefined) {
          context.addIssue({
            code: "custom",
            path: [field],
            message: `${field} is required when updating pricingMode to ${value.pricingMode}`,
          });
        }
      }
    }
  }),
});

export const productIdParamsSchema = z.object({
  params: z.object({
    productId: objectId,
  }),
});

export const productQuerySchema = z.object({
  query: z
    .object({
      page: optionalNumber(z.number().int().positive().max(MAX_PAGE)).default(1),
      limit: optionalNumber(z.number().int().positive().max(100)).default(20),
      search: z.string().trim().max(200).optional(),
      categoryId: objectId.optional(),
      minPrice: optionalNumber(nonNegative),
      maxPrice: optionalNumber(nonNegative),
      minQuantity: optionalNumber(nonNegative),
      lowStock: z
        .enum(["true", "false"])
        .transform((value) => value === "true")
        .optional(),
    })
    .refine(
      (value) =>
        value.minPrice === undefined ||
        value.maxPrice === undefined ||
        value.minPrice <= value.maxPrice,
      { message: "minPrice cannot exceed maxPrice", path: ["minPrice"] },
    ),
});
