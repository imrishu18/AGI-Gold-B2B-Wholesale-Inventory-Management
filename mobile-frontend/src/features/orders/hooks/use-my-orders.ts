import { useInfiniteQuery } from "@tanstack/react-query";

import type { ApiClient } from "@/shared/api";

import { listMyOrders, ordersQueryKeys, type OrdersContext } from "../api/order-api";

export const ORDERS_PAGE_SIZE = 10;

type UseMyOrdersOptions = {
  apiClient: ApiClient;
  context: OrdersContext;
  enabled?: boolean;
  limit?: number;
};

export function useMyOrders({ apiClient, context, enabled = true, limit = ORDERS_PAGE_SIZE }: UseMyOrdersOptions) {
  return useInfiniteQuery({
    enabled: enabled && context.userId.trim().length > 0,
    initialPageParam: 1,
    queryKey: ordersQueryKeys.myOrdersPage(context, { page: 1, limit }),
    queryFn: ({ pageParam, signal }) => listMyOrders(apiClient, { page: pageParam, limit }, signal),
    getNextPageParam: (lastPage) => (lastPage.meta.page < lastPage.meta.totalPages ? lastPage.meta.page + 1 : undefined),
    retry: false,
    staleTime: 15_000,
  });
}