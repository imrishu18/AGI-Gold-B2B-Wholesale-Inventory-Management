import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { ApiClient } from "@/shared/api";

import {
  addCartItem,
  cartQueryKeys,
  clearCart,
  getCart,
  removeCartItem,
  type Cart,
  type CartContext,
  type CartItemMutationInput,
  updateCartItem,
} from "../api/cart-api";

type CartHookOptions = {
  apiClient: ApiClient;
  context: CartContext;
};

export function useCart({
  apiClient,
  context,
  enabled = true,
}: CartHookOptions & { enabled?: boolean }) {
  return useQuery({
    enabled: enabled && context.userId.trim().length > 0,
    queryKey: cartQueryKeys.detail(context),
    queryFn: ({ signal }) => getCart(apiClient, context, signal),
    retry: false,
    staleTime: 15_000,
  });
}

function useCartMutationCache(context: CartContext) {
  const queryClient = useQueryClient();
  const queryKey = cartQueryKeys.detail(context);

  return {
    queryKey,
    applyCart: (cart: Cart) => {
      queryClient.setQueryData(queryKey, cart);
    },
  };
}

export function useAddCartItem({ apiClient, context }: CartHookOptions) {
  const cache = useCartMutationCache(context);
  return useMutation({
    mutationFn: (input: CartItemMutationInput) => addCartItem(apiClient, input),
    onSuccess: cache.applyCart,
    retry: false,
  });
}

export function useUpdateCartItem({ apiClient, context }: CartHookOptions) {
  const cache = useCartMutationCache(context);
  return useMutation({
    mutationFn: (input: CartItemMutationInput) => updateCartItem(apiClient, input),
    onSuccess: cache.applyCart,
    retry: false,
  });
}

export function useRemoveCartItem({ apiClient, context }: CartHookOptions) {
  const cache = useCartMutationCache(context);
  return useMutation({
    mutationFn: (productId: string) => removeCartItem(apiClient, productId),
    onSuccess: cache.applyCart,
    retry: false,
  });
}

export function useClearCart({ apiClient, context }: CartHookOptions) {
  const cache = useCartMutationCache(context);
  return useMutation({
    mutationFn: () => clearCart(apiClient),
    onSuccess: cache.applyCart,
    retry: false,
  });
}
