import { useQuery } from "@tanstack/react-query";

import type { ApiClient } from "@/shared/api";

import { getOrderDetail, ordersQueryKeys, type OrdersContext } from "../api/order-api";

type UseOrderDetailOptions = {
  apiClient: ApiClient;
  context: OrdersContext;
  orderId?: string | null;
  enabled?: boolean;
};

export function useOrderDetail({ apiClient, context, orderId, enabled = true }: UseOrderDetailOptions) {
  const normalizedOrderId = orderId?.trim() ?? "";
  return useQuery({
    enabled: enabled && context.userId.trim().length > 0 && normalizedOrderId.length > 0,
    queryKey: ordersQueryKeys.detail(context, normalizedOrderId),
    queryFn: ({ signal }) => getOrderDetail(apiClient, normalizedOrderId, signal),
    retry: false,
    staleTime: 15_000,
  });
}