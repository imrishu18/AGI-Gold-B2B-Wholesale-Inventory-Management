import type { ApiClient } from "@/shared/api";

import { searchSelectableCustomers } from "./customer-search-api";

type RequestConfig = { method?: string; url: string; params?: unknown; signal?: AbortSignal };
type TestApiClient = ApiClient & {
  requestMock: jest.Mock<Promise<{ success: true; message: string; data: unknown; meta: unknown }>, [RequestConfig, { parse(value: unknown): unknown }]>;
};

const backendPayload = {
  customers: [
    {
      id: "customer-1",
      name: "Bharat Traders",
      phone: "9999999999",
      email: "owner@example.test",
      panOrGst: "ABCDE1234F",
      category: "B",
      isActive: true,
      deletedAt: null,
    },
  ],
};

function createApiClient(payload: unknown = backendPayload): TestApiClient {
  const request: TestApiClient["requestMock"] = jest.fn(async (_config, schema) => ({
    success: true as const,
    message: "ok",
    data: schema.parse(payload),
    meta: { page: 1, limit: 10, total: Array.isArray((payload as { customers?: unknown[] }).customers) ? (payload as { customers: unknown[] }).customers.length : 1, totalPages: 1 },
  }));
  return { raw: {} as ApiClient["raw"], upload: jest.fn() as ApiClient["upload"], request: request as unknown as ApiClient["request"], requestMock: request };
}

describe("customer selection API", () => {
  it("uses the salesperson customer search route, query params, and AbortSignal", async () => {
    const api = createApiClient();
    const signal = new AbortController().signal;

    const page = await searchSelectableCustomers(api, { search: " Bharat ", page: 2, limit: 20 }, signal);

    expect(api.requestMock).toHaveBeenCalledWith(
      { method: "GET", url: "/customers/search", params: { page: 2, limit: 20, search: "Bharat" }, signal },
      expect.anything(),
    );
    expect(page).toEqual({ customers: [{ id: "customer-1", displayName: "Bharat Traders", category: "B" }], meta: { page: 1, limit: 10, total: 1, totalPages: 1 } });
  });

  it("defaults pagination limit and omits empty search", async () => {
    const api = createApiClient({ customers: [] });
    await expect(searchSelectableCustomers(api, { search: "   " })).resolves.toMatchObject({ customers: [] });
    expect(api.requestMock.mock.calls[0]![0]).toMatchObject({ method: "GET", url: "/customers/search", params: { page: 1, limit: 10 } });
  });

  it("rejects malformed responses", async () => {
    await expect(searchSelectableCustomers(createApiClient({ customers: [{ id: "customer-1" }] }))).rejects.toBeTruthy();
    await expect(searchSelectableCustomers(createApiClient({ customers: [{ id: "", name: "Missing ID" }] }))).rejects.toBeTruthy();
  });

  it("does not map inactive/deleted or private backend fields into selectable customers", async () => {
    const page = await searchSelectableCustomers(createApiClient());
    const [customer] = page.customers;
    if (!customer) {
      throw new Error("Expected one mapped customer");
    }

    expect(customer).toEqual({ id: "customer-1", displayName: "Bharat Traders", category: "B" });
    expect("phone" in customer).toBe(false);
    expect("email" in customer).toBe(false);
    expect("panOrGst" in customer).toBe(false);
    expect("isActive" in customer).toBe(false);
    expect("deletedAt" in customer).toBe(false);
  });
});
