import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, waitFor } from "@testing-library/react-native";
import type { ReactElement } from "react";

import type { SessionContextValue } from "@/app/session";
import type { ApiClient } from "@/shared/api";
import { renderWithProviders } from "@/test/helpers/render";

import { ProductDetailScreen } from "./product-detail-screen";

jest.mock("@/app/session", () => ({ useSession: () => mockSession }));

let mockSession: SessionContextValue;

type RequestConfig = { method?: string; url: string; data?: unknown; signal?: AbortSignal };
type ApiSuccess = { success: true; message: string; data: unknown };
type TestApiClient = ApiClient & {
  requestMock: jest.Mock<Promise<ApiSuccess>, [RequestConfig, { parse(value: unknown): unknown }]>;
  resolveMutation: () => void;
};

const productId = "507f1f77bcf86cd799439011";

function product(overrides: Record<string, unknown> = {}) {
  return {
    product: {
      _id: productId,
      name: "PVC Pipe",
      description: "Heavy duty pipe for plumbing work.",
      categoryId: { _id: "507f1f77bcf86cd799439012", name: "Pipes" },
      images: [{ url: "https://example.test/pipe.png" }],
      quantity: 0,
      availableQuantity: 0,
      effectivePrice: 91,
      customerCategory: "B",
      priceTier: "B",
      ...overrides,
    },
  };
}

function cartResponse(items: Record<string, unknown>[] = []) {
  return {
    cart: {
      id: items.length ? "cart-1" : null,
      userId: "customer-1",
      userType: "customer",
      items,
      totalQuantity: items.reduce((total, item) => total + Number(item.quantity ?? 0), 0),
      totalAmount: items.reduce((total, item) => total + Number(item.subtotal ?? 0), 0),
    },
  };
}

function cartItem(quantity = 2, availableQuantity = 12) {
  return { productId, name: "PVC Pipe", image: null, quantity, price: 91, subtotal: 91 * quantity, availableQuantity };
}

function createApiClient(options: { payload?: unknown; productError?: unknown; cartError?: unknown; cartItems?: Record<string, unknown>[]; deferMutation?: boolean } = {}): TestApiClient {
  let resolveMutationRequest: (() => void) | null = null;
  const mutationReady = new Promise<void>((resolve) => { resolveMutationRequest = resolve; });
  let currentCartItems = options.cartItems ?? [];
  const request: TestApiClient["requestMock"] = jest.fn(async (config, schema) => {
    if (config.url === "/cart") {
      return { success: true as const, message: "ok", data: schema.parse(cartResponse(currentCartItems)) };
    }
    if (config.url === "/cart/items") {
      if (options.deferMutation) await mutationReady;
      if (options.cartError) throw options.cartError;
      const input = config.data as { quantity: number };
      currentCartItems = [cartItem(input.quantity, 12)];
      return { success: true as const, message: "ok", data: schema.parse(cartResponse(currentCartItems)) };
    }
    if (config.url === `/cart/items/${productId}` && config.method === "PUT") {
      if (options.cartError) throw options.cartError;
      const input = config.data as { quantity: number };
      currentCartItems = [cartItem(input.quantity, 12)];
      return { success: true as const, message: "ok", data: schema.parse(cartResponse(currentCartItems)) };
    }
    if (config.url === `/cart/items/${productId}` && config.method === "DELETE") {
      if (options.cartError) throw options.cartError;
      currentCartItems = [];
      return { success: true as const, message: "ok", data: schema.parse(cartResponse(currentCartItems)) };
    }
    if (options.productError) throw options.productError;
    return { success: true as const, message: "ok", data: schema.parse(options.payload ?? product()) };
  });
  return {
    raw: {} as ApiClient["raw"],
    upload: jest.fn() as ApiClient["upload"],
    request: request as unknown as ApiClient["request"],
    requestMock: request,
    resolveMutation: () => resolveMutationRequest?.(),
  };
}

function setCustomerSession(apiClient: ApiClient) {
  mockSession = {
    state: { status: "AUTHENTICATED_CUSTOMER", user: { id: "customer-1", role: "customer", isActive: true, name: "Sri Ram" }, isRefreshing: false },
    apiClient,
    logout: jest.fn(),
    refreshAccessToken: jest.fn(),
    establishSession: jest.fn(),
    enterSalespersonPending: jest.fn(),
    enterSalespersonBlocked: jest.fn(),
    getAccessToken: jest.fn(),
  } satisfies SessionContextValue;
}

function detailElement(queryClient: QueryClient, actions: { onBack: () => void }, routeProductId: string | null = productId): ReactElement {
  return (
    <QueryClientProvider client={queryClient}>
      <ProductDetailScreen productId={routeProductId} onBack={actions.onBack} />
    </QueryClientProvider>
  );
}

async function renderDetail(options: { api?: TestApiClient; productId?: string | null; offline?: boolean } = {}) {
  const api = options.api ?? createApiClient();
  setCustomerSession(api);
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: 0 } } });
  const actions = { onBack: jest.fn() };
  const view = await renderWithProviders(
    detailElement(queryClient, actions, options.productId === undefined ? productId : options.productId),
    options.offline ? { connectivity: { isConnected: false, isInternetReachable: false, isInternetReachableKnown: true, isOffline: true, isLoading: false } } : undefined,
  );
  return { view, actions, api, queryClient };
}

afterEach(() => jest.useRealTimers());

describe("Customer Product Detail", () => {
  it("loads customer detail with compact structure, image, stock, and disabled out-of-stock add", async () => {
    const screen = await renderDetail();

    expect(await screen.view.findByTestId("customer-product-detail-screen")).toBeTruthy();
    expect(screen.view.getByText("Product details")).toBeTruthy();
    expect(screen.view.getByText("PVC Pipe")).toBeTruthy();
    expect(screen.view.getByText("Pipes")).toBeTruthy();
    expect(screen.view.getByText("Your Price")).toBeTruthy();
    expect(screen.view.getByText("INR 91.00")).toBeTruthy();
    expect(screen.view.getByText("Out of stock")).toBeTruthy();
    expect(screen.view.getByText("Heavy duty pipe for plumbing work.")).toBeTruthy();
    expect(screen.view.getByLabelText("PVC Pipe image 1 of 1")).toBeTruthy();
    expect(screen.view.getByLabelText("Add to cart").props.accessibilityState.disabled).toBe(true);
    expect(screen.view.queryByText("Added to cart.")).toBeNull();
    expect(screen.view.queryByLabelText("Settings")).toBeNull();
    expect(screen.api.requestMock.mock.calls.some(([config]) => config.url === "/cart")).toBe(true);
    await screen.view.unmount();
    screen.queryClient.clear();
  });

  it("uses availableQuantity for stock labels and never physical quantity as the purchase maximum", async () => {
    const api = createApiClient({ payload: product({ quantity: 100, availableQuantity: 2 }) });
    const screen = await renderDetail({ api });
    try {
      expect(await screen.view.findByText("2 available")).toBeTruthy();
      expect(screen.view.queryByText("100 available")).toBeNull();
      await act(async () => { fireEvent.press(screen.view.getByLabelText("Increase quantity")); });
      await act(async () => { fireEvent.press(screen.view.getByLabelText("Increase quantity")); });
      expect(screen.view.getByLabelText("Quantity 2")).toBeTruthy();
      expect(screen.view.getByLabelText("Increase quantity").props.accessibilityState.disabled).toBe(true);
    } finally {
      await screen.view.unmount();
      screen.queryClient.clear();
    }
  });

  it("adds absent-cart quantity once, prevents duplicate pending taps, and switches to backend cart quantity", async () => {
    const api = createApiClient({ payload: product({ quantity: 100, availableQuantity: 12 }), deferMutation: true });
    const screen = await renderDetail({ api });

    expect(await screen.view.findByTestId("customer-product-detail-screen")).toBeTruthy();
    await act(async () => { fireEvent.press(screen.view.getByLabelText("Increase quantity")); });
    expect(screen.view.getByLabelText("Quantity 2")).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.view.getByLabelText("Add to cart"));
      fireEvent.press(screen.view.getByLabelText("Add to cart"));
    });
    expect(api.requestMock.mock.calls.filter(([config]) => config.url === "/cart/items")).toHaveLength(1);
    expect(screen.view.getByLabelText("Add to cart").props.accessibilityState.busy).toBe(true);

    await act(async () => { api.resolveMutation(); });
    await screen.view.findByText("In cart");
    expect(screen.view.getByText("Backend quantity: 2")).toBeTruthy();
    expect(api.requestMock.mock.calls.some(([config]) => config.method === "POST" && config.url === "/cart/items" && (config.data as { quantity: number }).quantity === 2)).toBe(true);
    expect(screen.view.queryByText("Added to cart.")).toBeNull();
    expect(screen.view.queryByLabelText("Add to cart")).toBeNull();
    await screen.view.unmount();
    screen.queryClient.clear();
  });

  it("renders present-cart quantity, stock limit, and update flow", async () => {
    const api = createApiClient({ payload: product({ quantity: 100, availableQuantity: 2 }), cartItems: [cartItem(2, 2)] });
    const screen = await renderDetail({ api });

    expect(await screen.view.findByText("Backend quantity: 2")).toBeTruthy();
    expect(screen.view.getByLabelText("Increase quantity").props.accessibilityState.disabled).toBe(true);
    await act(async () => { fireEvent.press(screen.view.getByLabelText("Decrease quantity")); });
    expect(api.requestMock.mock.calls.some(([config]) => config.method === "PUT" && config.url === `/cart/items/${productId}` && (config.data as { quantity: number }).quantity === 1)).toBe(true);
    await screen.view.unmount();
    screen.queryClient.clear();
  });

  it("uses remove flow when decrementing a present cart item at quantity one", async () => {
    const api = createApiClient({ payload: product({ quantity: 100, availableQuantity: 12 }), cartItems: [cartItem(1, 12)] });
    const screen = await renderDetail({ api });

    expect(await screen.view.findByText("Backend quantity: 1")).toBeTruthy();
    await act(async () => { fireEvent.press(screen.view.getByLabelText("Decrease quantity")); });
    expect(api.requestMock.mock.calls.some(([config]) => config.method === "DELETE" && config.url === `/cart/items/${productId}`)).toBe(true);
    await waitFor(() => expect(screen.view.queryByText("In cart")).toBeNull());
    await screen.view.unmount();
    screen.queryClient.clear();
  });

  it("shows conflict text and refetches product detail and cart", async () => {
    const api = createApiClient({ payload: product({ quantity: 100, availableQuantity: 12 }), cartError: { kind: "conflict", status: 409, message: "Only 1 units are currently available.", fieldErrors: [], retryable: false } });
    const screen = await renderDetail({ api });

    expect(await screen.view.findByTestId("customer-product-detail-screen")).toBeTruthy();
    await act(async () => { fireEvent.press(screen.view.getByLabelText("Add to cart")); });
    expect(await screen.view.findByText("Only 1 units are currently available.")).toBeTruthy();
    expect(api.requestMock.mock.calls.filter(([config]) => config.url === `/products/${productId}`)).toHaveLength(2);
    expect(api.requestMock.mock.calls.filter(([config]) => config.url === "/cart")).toHaveLength(2);
    await screen.view.unmount();
    screen.queryClient.clear();
  });

  it("renders invalid route without fetching and supports back navigation", async () => {
    const screen = await renderDetail({ productId: "   " });
    expect(screen.view.getByTestId("product-detail-invalid-route")).toBeTruthy();
    expect(screen.api.requestMock).not.toHaveBeenCalled();
    await act(async () => { fireEvent.press(screen.view.getByLabelText("Back to Products")); });
    expect(screen.actions.onBack).toHaveBeenCalledTimes(1);
    await screen.view.unmount();
    screen.queryClient.clear();
  });

  it("renders offline, missing optional content, image fallback, and empty description states", async () => {
    const screen = await renderDetail({ offline: true, api: createApiClient({ payload: product({ description: "", categoryId: undefined, images: [], quantity: 100, availableQuantity: 22 }) }) });
    expect(await screen.view.findByText("Offline. Showing saved Product Detail data if available.")).toBeTruthy();
    expect(screen.view.getByTestId("product-detail-image-fallback")).toBeTruthy();
    expect(screen.view.getByText("No description available")).toBeTruthy();
    expect(screen.view.getByText("22 available")).toBeTruthy();
    await screen.view.unmount();
    screen.queryClient.clear();
  });

  it("renders timeout, server, not-found, and malformed responses visibly", async () => {
    const timeout = await renderDetail({ api: createApiClient({ productError: { kind: "timeout", message: "The request timed out. Please try again.", fieldErrors: [], retryable: true } }) });
    expect(await timeout.view.findByText("The request timed out. Please try again.")).toBeTruthy();
    await timeout.view.unmount();
    timeout.queryClient.clear();

    const server = await renderDetail({ api: createApiClient({ productError: { kind: "server", message: "Server error. Please try again later.", fieldErrors: [], retryable: true } }) });
    expect(await server.view.findByText("Server error. Please try again later.")).toBeTruthy();
    await server.view.unmount();
    server.queryClient.clear();

    const notFound = await renderDetail({ api: createApiClient({ productError: { kind: "not_found", status: 404, message: "Product not found", fieldErrors: [], retryable: false } }) });
    expect(await notFound.view.findByText("Product not found")).toBeTruthy();
    await notFound.view.unmount();
    notFound.queryClient.clear();

    const malformed = await renderDetail({ api: createApiClient({ payload: { product: { _id: "bad" } } }) });
    expect(await malformed.view.findByText("Malformed server response. Please try again.")).toBeTruthy();
    await malformed.view.unmount();
    malformed.queryClient.clear();
  });
});
