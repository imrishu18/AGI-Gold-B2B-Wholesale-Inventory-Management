import { useQuery } from "@tanstack/react-query";

import type { ApiClient } from "@/shared/api";

import { customerProfileQueryKeys, getCustomerProfile } from "../api/profile-api";

export function useCustomerProfile({ apiClient, customerId, enabled = true }: { apiClient: ApiClient; customerId: string; enabled?: boolean }) {
  return useQuery({
    queryKey: customerProfileQueryKeys.detail(customerId),
    queryFn: ({ signal }) => getCustomerProfile(apiClient, signal),
    enabled: enabled && customerId.trim().length > 0,
    retry: false,
    staleTime: 30_000,
  });
}
