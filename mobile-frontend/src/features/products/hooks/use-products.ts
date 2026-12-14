import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

import type { ApiClient } from "@/shared/api";

import {
  listProductCategories,
  listProducts,
  PRODUCT_PAGE_SIZE,
  productQueryKeys,
  productStableId,
  type ProductListContext,
  type ProductListFilters,
  type ProductListItem,
} from "../api/products-api";

type UseProductsInput = {
  apiClient: ApiClient;
  context: ProductListContext;
  filters: ProductListFilters;
  pageSize?: number;
};

export function useProductCategories(apiClient: ApiClient, context: ProductListContext) {
  return useQuery({
    queryKey: productQueryKeys.categories(context.role, context.userId),
    queryFn: ({ signal }) => listProductCategories(apiClient, signal),
    staleTime: 5 * 60_000,
  });
}

export function useProducts({
  apiClient,
  context,
  filters,
  pageSize = PRODUCT_PAGE_SIZE,
}: UseProductsInput) {
  return useInfiniteQuery({
    queryKey: productQueryKeys.list(context, filters, pageSize),
    queryFn: ({ pageParam, signal }) =>
      listProducts(
        apiClient,
        {
          ...context,
          ...filters,
          page: pageParam,
          limit: pageSize,
        },
        signal,
      ),
    initialPageParam: 1,
    getNextPageParam: (lastPage) =>
      lastPage.meta.page < lastPage.meta.totalPages ? lastPage.meta.page + 1 : undefined,
    staleTime: 30_000,
  });
}

export function useFlattenedProducts(pages: { products: ProductListItem[] }[] | undefined): ProductListItem[] {
  return useMemo(() => {
    const byId = new Map<string, ProductListItem>();
    for (const page of pages ?? []) {
      for (const product of page.products) {
        byId.set(productStableId(product), product);
      }
    }
    return Array.from(byId.values());
  }, [pages]);
}
