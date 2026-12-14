import { Types } from "mongoose";
import { z } from "zod";
import { ORDER_STATUS_VALUES } from "../constants/orderStatus";
import { PAYMENT_STATUS_VALUES } from "../constants/paymentStatus";

const num = (d: number) => z.preprocess(v => v === undefined ? d : Number(v), z.number().int().positive().max(100));
const oid = z.string().refine(Types.ObjectId.isValid, "Invalid ObjectId");
export const orderIdSchema = z.object({ params: z.object({ orderId: z.string().trim().min(1).max(100) }) });
export const onBehalfSchema = z.object({ body: z.object({ customerId: oid }) });
export const orderListSchema = z.object({ query: z.object({
  page: num(1), limit: num(10), search: z.string().trim().max(200).optional(),
  orderStatus: z.enum(ORDER_STATUS_VALUES).optional(),
  paymentStatus: z.enum(PAYMENT_STATUS_VALUES).optional(),
  placedBy: z.enum(["customer", "salesperson"]).optional(),
}) });
export const myOrdersSchema = z.object({ query: z.object({ page: num(1), limit: num(10) }) });
export const statusSchema = z.object({ params: orderIdSchema.shape.params, body: z.object({
  orderStatus: z.enum(["confirmed", "shipped", "delivered", "cancelled"]),
  adminNote: z.string().trim().max(2000).optional(),
}) });
export const paymentSchema = z.object({ params: orderIdSchema.shape.params, body: z.object({ paymentStatus: z.enum(PAYMENT_STATUS_VALUES) }) });
export const quantitySchema = z.object({ params: orderIdSchema.shape.params, body: z.object({ items: z.array(z.object({ productId: oid, quantity: z.number().int().min(1) })).min(1) }) });
