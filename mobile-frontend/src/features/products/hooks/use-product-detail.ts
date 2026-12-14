import { useQuery } from "@tanstack/react-query";

import type { ApiClient } from "@/shared/api";

import { getProductDetail, productDetailQueryKeys, type ProductDetailContext } from "../api/product-detail-api";

export function useProductDetail({
  apiClient,
  context,
  productId,
  enabled = true,
}: {
  apiClient: ApiClient;
  context: ProductDetailContext;
  productId: string;
  enabled?: boolean;
}) {
  return useQuery({
    enabled: enabled && productId.trim().length > 0,
    queryKey: productDetailQueryKeys.detail(context, productId.trim()),
    queryFn: ({ signal }) => getProductDetail(apiClient, { ...context, productId }, signal),
    staleTime: 30_000,
  });
}
