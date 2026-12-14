import { Types } from "mongoose";
import { z } from "zod";

import { SALESPERSON_STATUS_VALUES } from "../constants/salespersonStatus";

const positiveInteger = (defaultValue: number, maximum: number) =>
  z.preprocess(
    (value) =>
      value === undefined || value === null || value === ""
        ? defaultValue
        : Number(value),
    z.number().int().positive().max(maximum),
  );

const MAX_PAGE = 10_000;

const objectId = z
  .string()
  .refine((value) => Types.ObjectId.isValid(value), "Invalid salesperson ID");

export const salespersonListQuerySchema = z.object({
  query: z.object({
    page: positiveInteger(1, MAX_PAGE),
    limit: positiveInteger(10, 100),
    search: z.string().trim().max(200).optional(),
    status: z.enum(SALESPERSON_STATUS_VALUES).optional(),
  }),
});

export const salespersonIdParamsSchema = z.object({
  params: z.object({ salespersonId: objectId }),
});

export const salespersonOrderIdsSchema = z.object({
  params: z.object({ salespersonId: objectId }),
  query: z.object({
    page: positiveInteger(1, MAX_PAGE),
    limit: positiveInteger(10, 100),
  }),
});

export const salespersonOrderDetailSchema = z.object({
  params: z.object({
    salespersonId: objectId,
    orderId: z.string().trim().min(1).max(100),
  }),
});
