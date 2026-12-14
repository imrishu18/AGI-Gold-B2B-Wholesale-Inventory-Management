import { useQuery, useQueryClient } from "@tanstack/react-query";

import type { ApiClient } from "@/shared/api";

import {
  getHomeBanners,
  getHomeCategories,
  getHomeProducts,
  getHomeProfile,
  homeQueryKeys,
  type HomeRole,
} from "../api/home-api";

type UseHomeDataInput = {
  apiClient: ApiClient;
  role: HomeRole;
  userId: string;
  includeProfile?: boolean;
};

const OPTIONAL_STALE_TIME_MS = 60_000;
const PROFILE_STALE_TIME_MS = 5 * 60_000;

export function useHomeData({ apiClient, role, userId, includeProfile = true }: UseHomeDataInput) {
  const queryClient = useQueryClient();

  const profile = useQuery({
    queryKey: homeQueryKeys.profile(role, userId),
    queryFn: ({ signal }) => getHomeProfile(apiClient, signal),
    enabled: includeProfile,
    staleTime: PROFILE_STALE_TIME_MS,
  });

  const banners = useQuery({
    queryKey: homeQueryKeys.banners(role, userId),
    queryFn: ({ signal }) => getHomeBanners(apiClient, signal),
    staleTime: OPTIONAL_STALE_TIME_MS,
  });

  const categories = useQuery({
    queryKey: homeQueryKeys.categories(role, userId),
    queryFn: ({ signal }) => getHomeCategories(apiClient, signal),
    staleTime: OPTIONAL_STALE_TIME_MS,
  });

  const products = useQuery({
    queryKey: homeQueryKeys.products(role, userId),
    queryFn: ({ signal }) => getHomeProducts(apiClient, role, signal),
    staleTime: OPTIONAL_STALE_TIME_MS,
  });

  const refresh = async () => {
    const refreshes = [
      queryClient.refetchQueries({ queryKey: homeQueryKeys.banners(role, userId), exact: true }),
      queryClient.refetchQueries({ queryKey: homeQueryKeys.categories(role, userId), exact: true }),
      queryClient.refetchQueries({ queryKey: homeQueryKeys.products(role, userId), exact: true }),
    ];

    if (includeProfile) {
      refreshes.unshift(queryClient.refetchQueries({ queryKey: homeQueryKeys.profile(role, userId), exact: true }));
    }

    await Promise.all(refreshes);
  };

  const profileLoading = includeProfile && profile.isLoading;
  const profileRefreshing = includeProfile && profile.isRefetching;

  return {
    profile,
    banners,
    categories,
    products,
    refresh,
    isInitialLoading: profileLoading || banners.isLoading || categories.isLoading || products.isLoading,
    isRefreshing: profileRefreshing || banners.isRefetching || categories.isRefetching || products.isRefetching,
  };
}
