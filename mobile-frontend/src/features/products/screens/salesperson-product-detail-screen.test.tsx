import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent } from "@testing-library/react-native";

import type { SessionContextValue } from "@/app/session";
import type { ApiClient } from "@/shared/api";
import { renderWithProviders } from "@/test/helpers/render";

import { ProductDetailScreen } from "./product-detail-screen";

jest.mock("@/app/session", () => ({ useSession: () => mockSession }));

let mockSession: SessionContextValue;

type RequestConfig = { method?: string; url: string; data?: unknown; signal?: AbortSignal };
type TestApiClient = ApiClient & {
  requestMock: jest.Mock<Promise<{ success: true; message: string; data: unknown }>, [RequestConfig, { parse(value: unknown): unknown }]>;
};

const productId = "507f1f77bcf86cd799439011";

function createApiClient(): TestApiClient {
  const request: TestApiClient["requestMock"] = jest.fn(async (config, schema) => {
    if (config.url === "/cart") {
      return {
        success: true as const,
        message: "ok",
        data: schema.parse({ cart: { id: null, userId: "sales-1", userType: "salesperson", items: [], totalQuantity: 0, totalAmount: 0 } }),
      };
    }
    if (config.url === "/cart/items") {
      return {
        success: true as const,
        message: "ok",
        data: schema.parse({
          cart: {
            id: "cart-1",
            userId: "sales-1",
            userType: "salesperson",
            items: [{ productId, name: "PVC Pipe", image: null, quantity: 1, price: 100, subtotal: 100, availableQuantity: 8 }],
            totalQuantity: 1,
            totalAmount: 100,
          },
        }),
      };
    }
    return {
      success: true as const,
      message: "ok",
      data: schema.parse({
        product: {
          _id: productId,
          name: "PVC Pipe",
          description: "Heavy duty pipe",
          categoryId: { _id: "507f1f77bcf86cd799439012", name: "Pipes" },
          images: [],
          quantity: 100,
          availableQuantity: 8,
          priceA: 120,
          priceB: 110,
          priceC: 100,
          basePrice: 130,
        },
      }),
    };
  });
  return { raw: {} as ApiClient["raw"], upload: jest.fn() as ApiClient["upload"], request: request as unknown as ApiClient["request"], requestMock: request };
}

function setSalespersonSession(apiClient: ApiClient) {
  mockSession = {
    state: { status: "AUTHENTICATED_SALESPERSON_ACTIVE", user: { id: "sales-1", role: "salesperson", isActive: true, status: "active", name: "Rakesh" }, isRefreshing: false },
    apiClient,
    logout: jest.fn(),
    refreshAccessToken: jest.fn(),
    establishSession: jest.fn(),
    enterSalespersonPending: jest.fn(),
    enterSalespersonBlocked: jest.fn(),
    getAccessToken: jest.fn(),
  } satisfies SessionContextValue;
}

async function renderDetail(options: { selectedCustomerId?: string | null } = {}) {
  const api = createApiClient();
  setSalespersonSession(api);
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: 0 } } });
  const actions = { onBack: jest.fn() };
  const view = await renderWithProviders(
    <QueryClientProvider client={queryClient}>
      <ProductDetailScreen productId={productId} selectedCustomerId={options.selectedCustomerId ?? null} onBack={actions.onBack} />
    </QueryClientProvider>,
  );
  return { view, actions, api, queryClient };
}

describe("Salesperson Product Detail", () => {
  it("shows Catalog Price, required pricing guidance, no customer-price leakage, and can add to cart", async () => {
    const screen = await renderDetail();
    expect(await screen.view.findByTestId("salesperson-product-detail-screen")).toBeTruthy();
    expect(screen.view.getByText("Catalog Price")).toBeTruthy();
    expect(screen.view.getByText("INR 120.00")).toBeTruthy();
    expect(screen.view.getByText("8 available")).toBeTruthy();
    expect(screen.view.queryByText("100 available")).toBeNull();
    expect(screen.view.queryByText("Your Price")).toBeNull();
    expect(screen.view.queryByText("Category B")).toBeNull();
    expect(screen.view.getByText("Final price depends on selected customer category.")).toBeTruthy();
    expect(screen.view.getByText("8 available")).toBeTruthy();
    expect(screen.view.queryByLabelText("Settings")).toBeNull();
    expect(screen.api.requestMock.mock.calls[0]![0].url).toBe(`/products/${productId}`);
    expect(screen.api.requestMock.mock.calls.some(([config]) => config.url === "/cart")).toBe(true);

    await act(async () => { fireEvent.press(screen.view.getByLabelText("Add to cart")); });
    expect(await screen.view.findByText("In cart")).toBeTruthy();
    expect(screen.api.requestMock.mock.calls.some(([config]) => config.method === "POST" && config.url === "/cart/items" && (config.data as { quantity: number }).quantity === 1)).toBe(true);
    await screen.view.unmount();
    screen.queryClient.clear();
  });

  it("keeps selected-customer detail context isolated without sending unsupported route params or showing final pricing", async () => {
    const screen = await renderDetail({ selectedCustomerId: "customer-b" });
    expect(await screen.view.findByTestId("salesperson-product-detail-screen")).toBeTruthy();
    expect(screen.view.getByText("Catalog Price")).toBeTruthy();
    expect(screen.view.getByText("INR 120.00")).toBeTruthy();
    expect(screen.view.queryByText("Your Price")).toBeNull();
    expect(screen.view.getByText("Final price depends on selected customer category.")).toBeTruthy();
    expect(screen.api.requestMock.mock.calls[0]![0]).toMatchObject({ method: "GET", url: `/products/${productId}` });
    expect(screen.api.requestMock.mock.calls[0]![0]).not.toHaveProperty("params");
    await screen.view.unmount();
    screen.queryClient.clear();
  });
});
