import { z } from "zod";

import type { ApiClient, ApiMeta } from "@/shared/api";

const selectableCustomerSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  category: z.enum(["A", "B", "C"]).nullable().optional(),
}).passthrough();

const customerSearchEnvelopeSchema = z.object({
  customers: z.array(selectableCustomerSchema),
});

const paginationSchema = z.object({
  page: z.number().int().positive(),
  limit: z.number().int().positive(),
  total: z.number().int().nonnegative(),
  totalPages: z.number().int().nonnegative(),
});

export type SelectableCustomer = {
  id: string;
  displayName: string;
  customerCode?: string | null;
  category?: string | null;
  city?: string | null;
};

export type CustomerSearchParams = {
  search?: string;
  page?: number;
  limit?: number;
};

export type CustomerSearchPagination = z.infer<typeof paginationSchema>;

export type CustomerSearchPage = {
  customers: SelectableCustomer[];
  meta: CustomerSearchPagination;
};

function mapSelectableCustomer(customer: z.infer<typeof selectableCustomerSchema>): SelectableCustomer {
  return {
    id: customer.id,
    displayName: customer.name,
    category: customer.category ?? null,
  };
}

export async function searchSelectableCustomers(
  apiClient: ApiClient,
  params: CustomerSearchParams = {},
  signal?: AbortSignal,
): Promise<CustomerSearchPage> {
  const search = params.search?.trim();
  const response = await apiClient.request(
    {
      method: "GET",
      url: "/customers/search",
      params: {
        page: params.page ?? 1,
        limit: params.limit ?? 10,
        ...(search ? { search } : {}),
      },
      signal,
    },
    customerSearchEnvelopeSchema,
  );
  return {
    customers: response.data.customers.map(mapSelectableCustomer),
    meta: parsePagination(response.meta),
  };
}

function parsePagination(meta: ApiMeta | null | undefined): CustomerSearchPagination {
  return paginationSchema.parse({
    page: meta?.page,
    limit: meta?.limit,
    total: meta?.total,
    totalPages: meta?.totalPages,
  });
}
