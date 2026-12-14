import { z } from "zod";

import type { ApiClient, PaginationMeta } from "@/shared/api";

export type OrderRole = "customer" | "salesperson";

const backendStatusSchema = z.string().trim().min(1);

const reservationStatusSchema = z.enum([
  "none",
  "active",
  "consumed",
  "released",
  "expired",
]);

const orderReservationSchema = z.object({
  status: reservationStatusSchema,
  reservedAt: z.string().nullable(),
  expiresAt: z.string().nullable(),
  completedAt: z.string().nullable(),
  reason: z.string().nullable(),
});

const orderImageSchema = z
  .object({
    url: z.string().url().optional(),
    publicId: z.string().optional(),
  })
  .passthrough();

const orderProductSchema = z
  .object({
    productId: z.string(),
    productName: z.string(),
    productImage: orderImageSchema.optional(),
    quantity: z.number().int().min(1),
    price: z.number().finite().nonnegative(),
    subtotal: z.number().finite().nonnegative(),
  })
  .passthrough();

const orderSchema = z
  .object({
    id: z.string().optional(),
    _id: z.string().optional(),
    orderId: z.string(),
    customerId: z.string(),
    customerName: z.string(),
    customerPhone: z.string().optional(),
    customerEmail: z.string().optional(),
    products: z.array(orderProductSchema),
    totalQuantity: z.number().int().min(1),
    totalAmount: z.number().finite().nonnegative(),
    orderStatus: backendStatusSchema,
    paymentStatus: backendStatusSchema,
    invoice: orderImageSchema.nullish(),
    placedBy: z.enum(["customer", "salesperson"]),
    salespersonId: z.string().optional(),
    salespersonName: z.string().optional(),
    stockReduced: z.boolean(),
    reservation: orderReservationSchema.optional(),
    adminNote: z.string().optional(),
    createdAt: z.union([z.string(), z.date()]).optional(),
    updatedAt: z.union([z.string(), z.date()]).optional(),
  })
  .passthrough();

const orderSummarySchema = z
  .object({
    id: z.string(),
    orderId: z.string(),
    customerName: z.string().optional(),
    productSummary: z.string(),
    totalQuantity: z.number().int().nonnegative(),
    totalAmount: z.number().finite().nonnegative(),
    orderStatus: backendStatusSchema,
    paymentStatus: backendStatusSchema,
    invoice: orderImageSchema.nullish(),
    placedBy: z.enum(["customer", "salesperson"]),
    reservation: orderReservationSchema.optional(),
    salespersonName: z.string().optional(),
    createdAt: z.union([z.string(), z.date()]).optional(),
    updatedAt: z.union([z.string(), z.date()]).optional(),
  })
  .passthrough()
  .transform(({ customerPhone: _customerPhone, customerEmail: _customerEmail, ...safe }) => safe);

const orderEnvelopeSchema = z.object({ order: orderSchema });
const ordersEnvelopeSchema = z.object({ orders: z.array(orderSummarySchema) });

export type PlacedOrder = z.infer<typeof orderSchema>;
export type OrderProductSnapshot = z.infer<typeof orderProductSchema>;
export type OrderDetail = z.infer<typeof orderSchema>;
export type OrderSummary = z.infer<typeof orderSummarySchema>;

export type OrdersContext = {
  role: OrderRole;
  userId: string;
};

export type OrdersListInput = {
  page: number;
  limit: number;
};

export type OrdersPage = {
  orders: OrderSummary[];
  meta: Required<Pick<PaginationMeta, "page" | "limit" | "total" | "totalPages">>;
};

export type SalespersonOrderInput = {
  customerId: string;
};

export const ordersQueryKeys = {
  all: ["orders"] as const,
  myOrdersRoot: (context: OrdersContext) => ["orders", "my-orders", context.role, context.userId] as const,
  myOrdersPage: (context: OrdersContext, input: OrdersListInput) => [...ordersQueryKeys.myOrdersRoot(context), input.page, input.limit] as const,
  detail: (context: OrdersContext, orderId: string) => ["orders", "detail", context.role, context.userId, orderId] as const,
};

function normalizeMeta(meta: PaginationMeta | null | undefined, input: OrdersListInput): OrdersPage["meta"] {
  const total = typeof meta?.total === "number" ? meta.total : 0;
  const limit = typeof meta?.limit === "number" ? meta.limit : input.limit;
  return {
    page: typeof meta?.page === "number" ? meta.page : input.page,
    limit,
    total,
    totalPages: typeof meta?.totalPages === "number" ? meta.totalPages : Math.ceil(total / limit),
  };
}

export async function listMyOrders(
  apiClient: ApiClient,
  input: OrdersListInput,
  signal?: AbortSignal,
): Promise<OrdersPage> {
  const response = await apiClient.request(
    { method: "GET", url: "/orders/my-orders", params: { page: input.page, limit: input.limit }, signal },
    ordersEnvelopeSchema,
  );
  return { orders: response.data.orders, meta: normalizeMeta(response.meta, input) };
}


export async function getOrderDetail(
  apiClient: ApiClient,
  orderId: string,
  signal?: AbortSignal,
): Promise<OrderDetail> {
  const response = await apiClient.request(
    { method: "GET", url: `/orders/${encodeURIComponent(orderId)}`, signal },
    orderEnvelopeSchema,
  );
  return response.data.order;
}
export async function createCustomerOrder(apiClient: ApiClient): Promise<PlacedOrder> {
  const response = await apiClient.request(
    { method: "POST", url: "/orders" },
    orderEnvelopeSchema,
  );
  return response.data.order;
}

export async function createSalespersonOrder(
  apiClient: ApiClient,
  input: SalespersonOrderInput,
): Promise<PlacedOrder> {
  const response = await apiClient.request(
    { method: "POST", url: "/orders/on-behalf", data: { customerId: input.customerId } },
    orderEnvelopeSchema,
  );
  return response.data.order;
}
