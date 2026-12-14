import { z } from "zod";

import type { ApiClient } from "@/shared/api";

export type CartRole = "customer" | "salesperson";

const cartImageSchema = z
  .object({
    url: z.string().url().optional(),
    publicId: z.string().optional(),
  })
  .nullable()
  .optional();

const cartProductIdSchema = z.preprocess((value) => {
  if (typeof value === "object" && value !== null) {
    const record = value as Record<string, unknown>;
    return record._id ?? record.id ?? record.productId;
  }
  return value;
}, z.string());

const cartItemSchema = z
  .object({
    productId: cartProductIdSchema,
    name: z.string(),
    image: cartImageSchema,
    quantity: z.number().int().min(1),
    price: z.number().finite(),
    subtotal: z.number().finite(),
    availableQuantity: z.number().int().nonnegative(),
    addedAt: z.union([z.string(), z.date()]).nullable().optional(),
  })
  .passthrough();

const cartSchema = z
  .object({
    id: z.string().nullable().optional(),
    userId: z.string().optional(),
    userType: z.enum(["customer", "salesperson"]).optional(),
    items: z.array(cartItemSchema),
    totalQuantity: z.number().int().nonnegative(),
    totalAmount: z.number().finite().nonnegative(),
    createdAt: z.union([z.string(), z.date()]).nullable().optional(),
    updatedAt: z.union([z.string(), z.date()]).nullable().optional(),
  })
  .passthrough();

const cartEnvelopeSchema = z.object({ cart: cartSchema });

export type Cart = z.infer<typeof cartSchema>;
export type CartItem = z.infer<typeof cartItemSchema>;

export type CartContext = {
  role: CartRole;
  userId: string;
  selectedCustomerId?: string | null;
};

export type CartItemMutationInput = {
  productId: string;
  quantity: number;
};

function assertValidCartItemInput(input: CartItemMutationInput): void {
  if (!Number.isInteger(input.quantity) || input.quantity < 1) {
    throw new Error("Cart quantity must be a positive integer.");
  }
}
export const cartQueryKeys = {
  all: ["cart"] as const,
  detail: (context: CartContext) =>
    [
      "cart",
      context.role,
      context.userId,
    ] as const,
};

export function cartItemImageUrl(item: CartItem): string | null {
  const url = item.image?.url?.trim();
  return url ? url : null;
}

export function cartPriceLabel(role: CartRole, _selectedCustomerId?: string | null): "Your Price" | null {
  return role === "customer" ? "Your Price" : null;
}

export async function getCart(
  apiClient: ApiClient,
  _context: CartContext,
  signal?: AbortSignal,
): Promise<Cart> {
  const response = await apiClient.request(
    { method: "GET", url: "/cart", signal },
    cartEnvelopeSchema,
  );
  return response.data.cart;
}

export async function addCartItem(
  apiClient: ApiClient,
  input: CartItemMutationInput,
): Promise<Cart> {
  assertValidCartItemInput(input);
  const response = await apiClient.request(
    {
      method: "POST",
      url: "/cart/items",
      data: { productId: input.productId, quantity: input.quantity },
    },
    cartEnvelopeSchema,
  );
  return response.data.cart;
}

export async function updateCartItem(
  apiClient: ApiClient,
  input: CartItemMutationInput,
): Promise<Cart> {
  assertValidCartItemInput(input);
  const response = await apiClient.request(
    {
      method: "PUT",
      url: `/cart/items/${input.productId}`,
      data: { quantity: input.quantity },
    },
    cartEnvelopeSchema,
  );
  return response.data.cart;
}

export async function removeCartItem(
  apiClient: ApiClient,
  productId: string,
): Promise<Cart> {
  const response = await apiClient.request(
    { method: "DELETE", url: `/cart/items/${productId}` },
    cartEnvelopeSchema,
  );
  return response.data.cart;
}

export async function clearCart(apiClient: ApiClient): Promise<Cart> {
  const response = await apiClient.request(
    { method: "DELETE", url: "/cart" },
    cartEnvelopeSchema,
  );
  return response.data.cart;
}
