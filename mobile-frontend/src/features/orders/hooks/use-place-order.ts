import { useMutation, useQueryClient } from "@tanstack/react-query";

import { cartQueryKeys, type Cart, type CartContext } from "../../cart/api/cart-api";
import { homeQueryKeys } from "@/features/home/api/home-api";
import { productDetailQueryKeys } from "@/features/products/api/product-detail-api";
import { productQueryKeys } from "@/features/products/api/products-api";
import type { ApiClient, NormalizedError } from "@/shared/api";

import { createCustomerOrder, createSalespersonOrder, ordersQueryKeys, type PlacedOrder } from "../api/order-api";

type PlaceOrderOptions = {
  apiClient: ApiClient;
  context: CartContext;
};

type PlaceOrderInput = {
  customerId?: string;
};

const reservationStockRefreshCodes = new Set([
  "INSUFFICIENT_AVAILABLE_STOCK",
  "INSUFFICIENT_STOCK",
  "RESERVATION_EXPIRED",
  "RESERVATION_NOT_ACTIVE",
]);

function isNormalizedError(error: unknown): error is NormalizedError {
  return typeof error === "object" && error !== null && "kind" in error && "message" in error;
}

function requiresReservationStockRefresh(error: unknown): boolean {
  return isNormalizedError(error) && typeof error.code === "string" && reservationStockRefreshCodes.has(error.code);
}

function emptyCartFor(context: CartContext): Cart {
  return {
    id: null,
    userId: context.userId,
    userType: context.role,
    items: [],
    totalQuantity: 0,
    totalAmount: 0,
  };
}

export function usePlaceOrder({ apiClient, context }: PlaceOrderOptions) {
  const queryClient = useQueryClient();
  const cartKey = cartQueryKeys.detail(context);
  const productContext = { role: context.role, userId: context.userId };

  const refreshReservationSensitiveCaches = (options: { includeCart: boolean; includeOrders: boolean }) => {
    if (options.includeCart) {
      void queryClient.invalidateQueries({ queryKey: cartKey, exact: true });
    }
    if (options.includeOrders) {
      void queryClient.invalidateQueries({ queryKey: ordersQueryKeys.myOrdersRoot(context) });
    }
    void queryClient.invalidateQueries({ queryKey: productQueryKeys.listRoot(productContext) });
    void queryClient.invalidateQueries({ queryKey: productDetailQueryKeys.detailRoot(productContext) });
    void queryClient.invalidateQueries({ queryKey: homeQueryKeys.products(context.role, context.userId), exact: true });
  };

  return useMutation({
    mutationFn: (input: PlaceOrderInput = {}) => {
      if (context.role === "salesperson") {
        if (!input.customerId?.trim()) {
          throw { kind: "validation", message: "Select a customer before placing the order.", fieldErrors: [], retryable: false };
        }
        return createSalespersonOrder(apiClient, { customerId: input.customerId });
      }
      return createCustomerOrder(apiClient);
    },
    onSuccess: () => {
      queryClient.setQueryData<Cart>(cartKey, emptyCartFor(context));
      refreshReservationSensitiveCaches({ includeCart: false, includeOrders: true });
    },
    onError: (error) => {
      if (requiresReservationStockRefresh(error)) {
        refreshReservationSensitiveCaches({ includeCart: true, includeOrders: false });
      }
    },
    retry: false,
  });
}

export type PlaceOrderResult = PlacedOrder;
