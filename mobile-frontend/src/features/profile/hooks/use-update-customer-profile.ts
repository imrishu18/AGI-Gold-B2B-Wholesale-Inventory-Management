import { useMutation, useQueryClient } from "@tanstack/react-query";

import { homeQueryKeys } from "@/features/home";
import type { ApiClient } from "@/shared/api";

import { customerProfileQueryKeys, updateCustomerProfile, updateRelatedProfileCaches, type CustomerProfile, type UpdateCustomerProfileInput } from "../api/profile-api";

export function useUpdateCustomerProfile(apiClient: ApiClient, customerId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: UpdateCustomerProfileInput) => updateCustomerProfile(apiClient, input),
    retry: false,
    onSuccess: (profile: CustomerProfile) => {
      updateRelatedProfileCaches(profile).forEach(({ queryKey, value }) => {
        queryClient.setQueryData(queryKey, value);
      });
      void queryClient.invalidateQueries({ queryKey: customerProfileQueryKeys.detail(customerId), exact: true });
      void queryClient.invalidateQueries({ queryKey: homeQueryKeys.profile("customer", customerId), exact: true });
    },
  });
}
