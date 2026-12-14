import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, waitFor, within } from "@testing-library/react-native";
import { useEffect } from "react";
import { Alert, StyleSheet } from "react-native";

import type { SessionContextValue } from "@/app/session";
import { SalespersonCustomerProvider, useSalespersonCustomer } from "@/features/customers";
import type { ApiClient } from "@/shared/api";
import { theme } from "@/shared/theme";
import { renderWithProviders } from "@/test/helpers/render";

import { CartScreen } from "./cart-screen";

jest.mock("@/app/session", () => ({ useSession: () => mockSession }));
let mockSession: SessionContextValue;

type RequestConfig = { method?: string; url: string; data?: unknown };
type ApiSuccess = { success: true; message: string; data: unknown };
type TestApiClient = ApiClient & {
  requestMock: jest.Mock<Promise<ApiSuccess>, [RequestConfig, { parse(value: unknown): unknown }]>;
};

type ApiOptions = {
  empty?: boolean;
  error?: unknown;
  image?: { url: string } | null;
  malformed?: boolean;
  mutationError?: unknown;
  price?: number;
  role?: "customer" | "salesperson";
  availableQuantity?: number;
};

type RenderedCart = Awaited<ReturnType<typeof renderCart>>;

function cart(quantity = 2, options: { image?: { url: string } | null; price?: number; userType?: "customer" | "salesperson"; userId?: string; availableQuantity?: number } = {}) {
  const price = options.price ?? 91;
  return {
    cart: {
      id: "cart-1",
      userId: options.userId ?? "customer-1",
      userType: options.userType ?? "customer",
      items: quantity > 0
        ? [
            {
              productId: "product-1",
              name: "PVC Pipe",
              image: options.image === undefined ? { url: "https://example.test/pipe.png" } : options.image,
              quantity,
              price,
              subtotal: quantity * price,
              availableQuantity: options.availableQuantity ?? 8,
            },
          ]
        : [],
      totalQuantity: quantity,
      totalAmount: quantity * price,
    },
  };
}

function order(overrides: Record<string, unknown> = {}) {
  return {
    order: {
      id: "mongo-order-1",
      orderId: "ORD-1001",
      customerId: "customer-1",
      customerName: "Sri Stores",
      products: [{ productId: "product-1", productName: "PVC Pipe", quantity: 2, price: 20, subtotal: 40 }],
      totalQuantity: 2,
      totalAmount: 40,
      orderStatus: "pending",
      paymentStatus: "pending",
      placedBy: "customer",
      stockReduced: false,
      ...overrides,
    },
  };
}

function isQuantityPayload(data: unknown): data is { quantity: number } {
  return typeof data === "object" && data !== null && "quantity" in data && typeof data.quantity === "number";
}

function createTestQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        gcTime: Infinity,
      },
      mutations: {
        retry: false,
        gcTime: 0,
      },
    },
  });
}

function createApiClient(options: ApiOptions = {}): TestApiClient {
  let orderPlaced = false;
  const request: TestApiClient["requestMock"] = jest.fn(async (config, schema) => {
    if (options.error) throw options.error;
    if (options.malformed) return { success: true as const, message: "ok", data: schema.parse({ cart: { items: [{ productId: "bad" }], totalQuantity: 1, totalAmount: 0 } }) };
    if (options.mutationError && config.method !== "GET") throw options.mutationError;
    const userType = options.role ?? "customer";
    const userId = userType === "salesperson" ? "sales-1" : "customer-1";
    if (config.url === "/orders" && config.method === "POST") {
      orderPlaced = true;
      return { success: true as const, message: "ok", data: schema.parse(order()) };
    }
    if (config.url === "/orders/on-behalf" && config.method === "POST") {
      orderPlaced = true;
      return { success: true as const, message: "ok", data: schema.parse(order({ placedBy: "salesperson", customerId: "customer-b", customerName: "Build Mart" })) };
    }
    if (config.url === "/cart" && config.method === "DELETE") {
      return { success: true as const, message: "ok", data: schema.parse(cart(0, { image: options.image, userType, userId, price: options.price, availableQuantity: options.availableQuantity })) };
    }
    if (config.url === "/cart/items/product-1" && config.method === "PUT") {
      const quantity = isQuantityPayload(config.data) ? config.data.quantity : 1;
      return { success: true as const, message: "ok", data: schema.parse(cart(quantity, { image: options.image, userType, userId, price: options.price, availableQuantity: options.availableQuantity })) };
    }
    if (config.url === "/cart/items/product-1" && config.method === "DELETE") {
      return { success: true as const, message: "ok", data: schema.parse(cart(0, { image: options.image, userType, userId, price: options.price, availableQuantity: options.availableQuantity })) };
    }
    return { success: true as const, message: "ok", data: schema.parse(options.empty || orderPlaced ? cart(0, { image: options.image, userType, userId, price: options.price, availableQuantity: options.availableQuantity }) : cart(2, { image: options.image, userType, userId, price: options.price, availableQuantity: options.availableQuantity })) };
  });
  return { raw: {} as ApiClient["raw"], upload: jest.fn() as ApiClient["upload"], request: request as unknown as ApiClient["request"], requestMock: request };
}

function createDeferredApiClient(mode: "get" | "clear" | "order"): { api: TestApiClient; resolve: () => void } {
  let resolveRequest: (() => void) | null = null;
  const ready = new Promise<void>((resolve) => { resolveRequest = resolve; });
  const request: TestApiClient["requestMock"] = jest.fn(async (config, schema) => {
    if ((mode === "get" && config.method === "GET") || (mode === "clear" && config.method === "DELETE" && config.url === "/cart") || (mode === "order" && config.method === "POST" && config.url?.startsWith("/orders"))) {
      await ready;
    }
    if (config.method === "POST" && config.url?.startsWith("/orders")) return { success: true as const, message: "ok", data: schema.parse(order(config.url === "/orders/on-behalf" ? { placedBy: "salesperson", customerId: "customer-b", customerName: "Build Mart" } : {})) };
    const quantity = config.method === "DELETE" && config.url === "/cart" ? 0 : 2;
    return { success: true as const, message: "ok", data: schema.parse(cart(quantity)) };
  });
  return {
    api: { raw: {} as ApiClient["raw"], upload: jest.fn() as ApiClient["upload"], request: request as unknown as ApiClient["request"], requestMock: request },
    resolve: () => resolveRequest?.(),
  };
}

function setSession(role: "customer" | "salesperson", apiClient: ApiClient) {
  mockSession = {
    state: role === "customer"
      ? { status: "AUTHENTICATED_CUSTOMER", user: { id: "customer-1", role: "customer", isActive: true, name: "Sri Ram" }, isRefreshing: false }
      : { status: "AUTHENTICATED_SALESPERSON_ACTIVE", user: { id: "sales-1", role: "salesperson", isActive: true, status: "active", name: "Rakesh" }, isRefreshing: false },
    apiClient,
    logout: jest.fn(),
    refreshAccessToken: jest.fn(),
    establishSession: jest.fn(),
    enterSalespersonPending: jest.fn(),
    enterSalespersonBlocked: jest.fn(),
    getAccessToken: jest.fn(),
  } satisfies SessionContextValue;
}


function SelectedCustomerSeeder({ selectedCustomerId }: { selectedCustomerId?: string | null }) {
  const { selectCustomer } = useSalespersonCustomer();
  useEffect(() => {
    if (selectedCustomerId) {
      selectCustomer({ id: selectedCustomerId, displayName: "Build Mart", customerCode: "C-2", category: "B", city: "Chennai" });
    }
  }, [selectCustomer, selectedCustomerId]);
  return null;
}
async function renderCart(options: { role?: "customer" | "salesperson"; api?: TestApiClient; empty?: boolean; offline?: boolean; price?: number; image?: { url: string } | null; selectedCustomerId?: string | null; availableQuantity?: number } = {}) {
  const role = options.role ?? "customer";
  const api = options.api ?? createApiClient({ empty: options.empty, image: options.image, role, price: options.price, availableQuantity: options.availableQuantity });
  setSession(role, api);
  const queryClient = createTestQueryClient();
  const actions = { onOpenProduct: jest.fn(), onOpenProducts: jest.fn(), onOrderSuccess: jest.fn() };
  const view = await renderWithProviders(
    <QueryClientProvider client={queryClient}>
      <SalespersonCustomerProvider>
        <SelectedCustomerSeeder selectedCustomerId={options.selectedCustomerId} />
        <CartScreen onOpenProduct={actions.onOpenProduct} onOpenProducts={actions.onOpenProducts} onOrderSuccess={actions.onOrderSuccess} />
      </SalespersonCustomerProvider>
    </QueryClientProvider>,
    options.offline ? { connectivity: { isConnected: false, isInternetReachable: false, isInternetReachableKnown: true, isOffline: true, isLoading: false } } : undefined,
  );
  return { view, actions, api, queryClient };
}

async function cleanupCart(screen: RenderedCart) {
  await waitFor(() => expect(screen.queryClient.isFetching()).toBe(0));
  await waitFor(() => expect(screen.queryClient.isMutating()).toBe(0));
  await screen.view.unmount();
  screen.queryClient.clear();
  expect(screen.queryClient.getMutationCache().getAll()).toHaveLength(0);
  expect(screen.queryClient.getQueryCache().getAll()).toHaveLength(0);
}


beforeEach(() => {
  jest.restoreAllMocks();
  jest.spyOn(Alert, "alert").mockImplementation((_title, _message, buttons) => {
    const confirmButton = buttons?.find((button) => button.style === "destructive") ?? buttons?.[0];
    confirmButton?.onPress?.();
  });
});
describe("CartScreen", () => {
  it("renders loaded customer backend cart prices and totals", async () => {
    const screen = await renderCart({ role: "customer" });
    try {
      expect(await screen.view.findByTestId("customer-cart-screen")).toBeTruthy();
      expect(screen.view.getAllByText("Cart is synced.")).toHaveLength(1);
      expect(screen.view.queryByText("Synced")).toBeNull();
      expect(screen.view.getByText("PVC Pipe")).toBeTruthy();
      expect(screen.view.getByText("INR 91.00 each")).toBeTruthy();
      expect(screen.view.getAllByText("INR 182.00")).toHaveLength(2);
      expect(screen.view.getByTestId("cart-checkout-bar")).toBeTruthy();
      expect(screen.view.getByTestId("cart-items-list")).toBeTruthy();
      expect(screen.view.getByText(/1 product .* 2 units/)).toBeTruthy();
      expect(screen.view.getByLabelText("PVC Pipe cart image")).toBeTruthy();
    } finally {
      await cleanupCart(screen);
    }
  });


  it("keeps the checkout surface compact and leaves FlatList as the scroller", async () => {
    const screen = await renderCart({ role: "customer" });
    try {
      expect(await screen.view.findByTestId("customer-cart-screen")).toBeTruthy();
      const checkoutStyle = StyleSheet.flatten(screen.view.getByTestId("cart-checkout-bar").props.style);
      const listStyle = StyleSheet.flatten(screen.view.getByTestId("cart-items-list").props.style);
      const listContentStyle = StyleSheet.flatten(screen.view.getByTestId("cart-items-list").props.contentContainerStyle);
      const checkout = within(screen.view.getByTestId("cart-checkout-bar"));

      expect(checkout.getAllByText("INR 182.00")).toHaveLength(1);
      expect(checkout.getAllByLabelText("Place Order")).toHaveLength(1);
      expect(checkoutStyle.flex).toBeUndefined();
      expect(checkoutStyle.flexGrow).toBe(0);
      expect(checkoutStyle.flexShrink).toBe(0);
      expect(checkoutStyle.minHeight).toBeUndefined();
      expect(checkoutStyle.height).toBeUndefined();
      expect(checkoutStyle.marginBottom).toBeUndefined();
      expect(checkoutStyle.paddingBottom).toBe(theme.spacing.md);
      expect(listStyle.flex).toBe(1);
      expect(listContentStyle.paddingBottom).toBe(theme.spacing.xxl);
    } finally {
      await cleanupCart(screen);
    }
  });
  it("updates customer cart quantity", async () => {
    const screen = await renderCart({ role: "customer" });
    try {
      expect(await screen.view.findByTestId("customer-cart-screen")).toBeTruthy();
      await act(async () => { await fireEvent.press(screen.view.getByLabelText("+")); });
      await waitFor(() => expect(screen.api.requestMock.mock.calls.some(([config]) => config.method === "PUT" && isQuantityPayload(config.data) && config.data.quantity === 3)).toBe(true));
    } finally {
      await cleanupCart(screen);
    }
  });

  it("opens product detail from a cart item", async () => {
    const screen = await renderCart({ role: "customer" });
    try {
      expect(await screen.view.findByTestId("customer-cart-screen")).toBeTruthy();
      const card = screen.view.getByTestId("cart-item-card");
      await act(async () => { await fireEvent.press(within(card).getByLabelText("View PVC Pipe")); });
      expect(screen.actions.onOpenProduct).toHaveBeenCalledWith("product-1");
    } finally {
      await cleanupCart(screen);
    }
  });

  it("removes a customer cart item", async () => {
    const screen = await renderCart({ role: "customer" });
    try {
      expect(await screen.view.findByTestId("customer-cart-screen")).toBeTruthy();
      const card = screen.view.getByTestId("cart-item-card");
      await act(async () => { await fireEvent.press(within(card).getByLabelText("Remove")); });
      await waitFor(() => expect(screen.api.requestMock.mock.calls.some(([config]) => config.method === "DELETE" && config.url === "/cart/items/product-1")).toBe(true));
      expect(await screen.view.findByText("Your cart is empty")).toBeTruthy();
    } finally {
      await cleanupCart(screen);
    }
  });

  it("clears a customer cart", async () => {
    const screen = await renderCart({ role: "customer" });
    try {
      expect(await screen.view.findByTestId("customer-cart-screen")).toBeTruthy();
      await act(async () => { await fireEvent.press(screen.view.getByLabelText("Clear Cart")); });
      await waitFor(() => expect(screen.api.requestMock.mock.calls.some(([config]) => config.method === "DELETE" && config.url === "/cart")).toBe(true));
      expect(await screen.view.findByText("Your cart is empty")).toBeTruthy();
    } finally {
      await cleanupCart(screen);
    }
  });

  it("prevents repeated clear while disabling item controls during pending clear", async () => {
    const deferred = createDeferredApiClient("clear");
    const screen = await renderCart({ api: deferred.api });
    try {
      expect(await screen.view.findByTestId("customer-cart-screen")).toBeTruthy();
      await act(async () => {
        await fireEvent.press(screen.view.getByLabelText("Clear Cart"));
        await fireEvent.press(screen.view.getByLabelText("Clear Cart"));
      });

      expect(screen.api.requestMock.mock.calls.filter(([config]) => config.method === "DELETE" && config.url === "/cart")).toHaveLength(1);
      expect(screen.view.getByLabelText("+").props.accessibilityState.disabled).toBe(true);
      expect(screen.view.getByLabelText("-").props.accessibilityState.disabled).toBe(true);
      expect(screen.view.getByLabelText("Remove").props.accessibilityState.disabled).toBe(true);
      expect(screen.view.getByLabelText("Clear Cart").props.accessibilityState.disabled).toBe(true);

      await act(async () => { deferred.resolve(); });
      expect(await screen.view.findByText("Your cart is empty")).toBeTruthy();
    } finally {
      deferred.resolve();
      await cleanupCart(screen);
    }
  });

  it("preserves visible cart data and shows normalized mutation failure", async () => {
    const api = createApiClient({ mutationError: { kind: "server", message: "Server error. Please try again later.", fieldErrors: [], retryable: true } });
    const screen = await renderCart({ api });
    try {
      expect(await screen.view.findByText("PVC Pipe")).toBeTruthy();
      await act(async () => { await fireEvent.press(screen.view.getByLabelText("+")); });
      expect(await screen.view.findByText("Server error. Please try again later.")).toBeTruthy();
      expect(screen.view.getByText("PVC Pipe")).toBeTruthy();
      expect(screen.view.getAllByText("INR 182.00")).toHaveLength(2);
    } finally {
      await cleanupCart(screen);
    }
  });

  it("renders loading state and settles the deferred query", async () => {
    const deferred = createDeferredApiClient("get");
    const screen = await renderCart({ api: deferred.api });
    try {
      expect(screen.view.getByText("Loading cart")).toBeTruthy();
      await act(async () => { deferred.resolve(); });
      expect(await screen.view.findByTestId("customer-cart-screen")).toBeTruthy();
    } finally {
      deferred.resolve();
      await cleanupCart(screen);
    }
  });

  it("renders empty state and browse action", async () => {
    const screen = await renderCart({ empty: true });
    try {
      expect(await screen.view.findByText("Your cart is empty")).toBeTruthy();
      await act(async () => { await fireEvent.press(screen.view.getByLabelText("Browse Products")); });
      expect(screen.actions.onOpenProducts).toHaveBeenCalledTimes(1);
    } finally {
      await cleanupCart(screen);
    }
  });

  it("renders offline state", async () => {
    const screen = await renderCart({ offline: true });
    try {
      expect(await screen.view.findByText("Offline - showing saved cart")).toBeTruthy();
      expect(screen.view.queryByText("Cart is synced.")).toBeNull();
    } finally {
      await cleanupCart(screen);
    }
  });

  it("renders timeout error state", async () => {
    const screen = await renderCart({ api: createApiClient({ error: { kind: "timeout", message: "The request timed out. Please try again.", fieldErrors: [], retryable: true } }) });
    try {
      expect(await screen.view.findByText("The request timed out. Please try again.")).toBeTruthy();
    } finally {
      await cleanupCart(screen);
    }
  });

  it("renders server error state", async () => {
    const screen = await renderCart({ api: createApiClient({ error: { kind: "server", message: "Server error. Please try again later.", fieldErrors: [], retryable: true } }) });
    try {
      expect(await screen.view.findByText("Server error. Please try again later.")).toBeTruthy();
    } finally {
      await cleanupCart(screen);
    }
  });

  it("renders malformed response state", async () => {
    const screen = await renderCart({ api: createApiClient({ malformed: true }) });
    try {
      expect(await screen.view.findByText("Malformed server response. Please try again.")).toBeTruthy();
    } finally {
      await cleanupCart(screen);
    }
  });

  it("renders cart item image fallback", async () => {
    const screen = await renderCart({ image: null });
    try {
      expect(await screen.view.findByLabelText("PVC Pipe cart image fallback")).toBeTruthy();
      expect(screen.view.getByLabelText("Place Order")).toBeTruthy();
    } finally {
      await cleanupCart(screen);
    }
  });

  it("shows zero stock as informational cart state without mutating stock", async () => {
    const screen = await renderCart({ availableQuantity: 0 });
    try {
      expect(await screen.view.findByText("Stock unavailable")).toBeTruthy();
      expect(screen.view.getByLabelText("+").props.accessibilityState.disabled).toBe(true);
      expect(screen.api.requestMock.mock.calls.some(([config]) => config.method === "PUT")).toBe(false);
    } finally {
      await cleanupCart(screen);
    }
  });

  it("shows salesperson items and quantities while suppressing backend priceC and totals without selected customer", async () => {
    const screen = await renderCart({ role: "salesperson", price: 30 });
    try {
      expect(await screen.view.findByTestId("salesperson-cart-screen")).toBeTruthy();
      expect(screen.view.getByText("PVC Pipe")).toBeTruthy();
      expect(screen.view.getByLabelText("PVC Pipe quantity 2")).toBeTruthy();
      expect(screen.view.getAllByText("Selected customer pricing is not available in the current system. Cart prices will remain hidden.").length).toBeGreaterThan(0);
      expect(screen.view.queryByText("INR 30.00 each")).toBeNull();
      expect(screen.view.queryByText("INR 60.00")).toBeNull();
      expect(screen.view.queryByText("Catalog Price")).toBeNull();
      expect(screen.view.queryByText("Your Price")).toBeNull();
      expect(screen.view.getByTestId("cart-checkout-bar")).toBeTruthy();
      expect(screen.view.getByTestId("cart-items-list")).toBeTruthy();
      expect(screen.view.queryByLabelText("Place Order")).toBeNull();
      expect(screen.view.getByLabelText("Select Customer").props.accessibilityState.disabled).toBe(true);

      await act(async () => { await fireEvent.press(screen.view.getByLabelText("+")); });
      await waitFor(() => expect(screen.api.requestMock.mock.calls.some(([config]) => config.method === "PUT")).toBe(true));
    } finally {
      await cleanupCart(screen);
    }
  });

  it("keeps selected-customer salesperson cart pricing hidden because backend cart is not customer-associated", async () => {
    const screen = await renderCart({ role: "salesperson", selectedCustomerId: "customer-b", price: 30 });
    try {
      expect(await screen.view.findByTestId("salesperson-cart-screen")).toBeTruthy();
      expect(screen.view.getByText("PVC Pipe")).toBeTruthy();
      expect(screen.view.getByLabelText("PVC Pipe quantity 2")).toBeTruthy();
      expect(screen.view.getAllByText("Selected customer pricing is not available in the current system. Cart prices will remain hidden.").length).toBeGreaterThan(0);
      expect(screen.view.queryByText("Your Price")).toBeNull();
      expect(screen.view.queryByText("INR 30.00 each")).toBeNull();
      expect(screen.view.queryByText("INR 60.00")).toBeNull();
      expect(screen.view.getByTestId("cart-checkout-bar")).toBeTruthy();
      expect(screen.view.getByTestId("cart-items-list")).toBeTruthy();
      expect(screen.api.requestMock.mock.calls[0]![0]).toMatchObject({ url: "/cart" });
      expect(screen.api.requestMock.mock.calls[0]![0]).not.toHaveProperty("data");
    } finally {
      await cleanupCart(screen);
    }
  });

  it("blocks checkout for stale cart quantities while keeping decrement and remove available", async () => {
    const screen = await renderCart({ role: "customer", availableQuantity: 1 });
    try {
      expect(await screen.view.findByTestId("customer-cart-screen")).toBeTruthy();
      expect(screen.view.getByText("Only 1 units of PVC Pipe are currently available. Your cart contains 2. Reduce the quantity before placing the order.")).toBeTruthy();
      expect(screen.view.getByLabelText("Place Order").props.accessibilityState.disabled).toBe(true);
      expect(screen.view.getByLabelText("-").props.accessibilityState.disabled).toBe(false);
      expect(screen.view.getByLabelText("Remove").props.accessibilityState.disabled).toBe(false);
      await act(async () => { await fireEvent.press(screen.view.getByLabelText("Place Order")); });
      expect(screen.api.requestMock.mock.calls.some(([config]) => config.url === "/orders")).toBe(false);
    } finally {
      await cleanupCart(screen);
    }
  });

  it("shows structured stock conflict details and preserves the cart", async () => {
    const api = createApiClient({ mutationError: {
      kind: "conflict",
      status: 409,
      message: "Only 6 units are currently available.",
      fieldErrors: [],
      retryable: false,
      code: "INSUFFICIENT_AVAILABLE_STOCK",
      details: { productName: "Gloves", productId: "product-1", requestedQuantity: 10, availableQuantity: 6 },
    } });
    const screen = await renderCart({ role: "customer", api });
    try {
      expect(await screen.view.findByTestId("customer-cart-screen")).toBeTruthy();
      await act(async () => { await fireEvent.press(screen.view.getByLabelText("Place Order")); });

      expect(await screen.view.findByText("Only 6 units of Gloves are currently available. Your cart contains 10.")).toBeTruthy();
      expect(screen.actions.onOrderSuccess).not.toHaveBeenCalled();
      expect(screen.queryClient.getQueryData(["cart", "customer", "customer-1"])).toMatchObject({ totalQuantity: 2 });
      expect(screen.view.getByText("PVC Pipe")).toBeTruthy();
    } finally {
      await cleanupCart(screen);
    }
  });

  it("falls back to the normalized backend message when stock conflict details are malformed", async () => {
    const api = createApiClient({ mutationError: {
      kind: "conflict",
      status: 409,
      message: "Only 6 units are currently available.",
      fieldErrors: [],
      retryable: false,
      code: "INSUFFICIENT_STOCK",
      details: { productName: {}, requestedQuantity: "10", availableQuantity: 6 },
    } });
    const screen = await renderCart({ role: "customer", api });
    try {
      expect(await screen.view.findByTestId("customer-cart-screen")).toBeTruthy();
      await act(async () => { await fireEvent.press(screen.view.getByLabelText("Place Order")); });

      expect(await screen.view.findByText("Only 6 units are currently available.")).toBeTruthy();
      expect(screen.actions.onOrderSuccess).not.toHaveBeenCalled();
      expect(screen.queryClient.getQueryData(["cart", "customer", "customer-1"])).toMatchObject({ totalQuantity: 2 });
    } finally {
      await cleanupCart(screen);
    }
  });

  it("places a customer order once and navigates with returned order data", async () => {
    const screen = await renderCart({ role: "customer" });
    try {
      expect(await screen.view.findByTestId("customer-cart-screen")).toBeTruthy();
      await act(async () => {
        await fireEvent.press(screen.view.getByLabelText("Place Order"));
        await fireEvent.press(screen.view.getByLabelText("Place Order"));
      });

      await waitFor(() => expect(screen.api.requestMock.mock.calls.filter(([config]) => config.method === "POST" && config.url === "/orders")).toHaveLength(1));
      expect(screen.api.requestMock.mock.calls.find(([config]) => config.url === "/orders")![0]).not.toHaveProperty("data");
      await waitFor(() => expect(screen.actions.onOrderSuccess).toHaveBeenCalledWith(expect.objectContaining({ orderId: "ORD-1001", orderStatus: "pending", paymentStatus: "pending", stockReduced: false, totalAmount: 40 })));
      expect(screen.queryClient.getQueryData(["cart", "customer", "customer-1"])).toMatchObject({ items: [], totalQuantity: 0 });
    } finally {
      await cleanupCart(screen);
    }
  });

  it("preserves customer cart on failed order creation", async () => {
    const api = createApiClient({ mutationError: { kind: "server", message: "Server error. Please try again later.", fieldErrors: [], retryable: true } });
    const screen = await renderCart({ role: "customer", api });
    try {
      expect(await screen.view.findByTestId("customer-cart-screen")).toBeTruthy();
      await act(async () => { await fireEvent.press(screen.view.getByLabelText("Place Order")); });

      expect(await screen.view.findByText("Server error. Please try again later.")).toBeTruthy();
      expect(screen.actions.onOrderSuccess).not.toHaveBeenCalled();
      expect(screen.queryClient.getQueryData(["cart", "customer", "customer-1"])).toMatchObject({ totalQuantity: 2 });
      expect(screen.view.getByText("PVC Pipe")).toBeTruthy();
    } finally {
      await cleanupCart(screen);
    }
  });

  it("keeps customer order disabled while offline", async () => {
    const screen = await renderCart({ role: "customer", offline: true });
    try {
      expect(await screen.view.findByTestId("customer-cart-screen")).toBeTruthy();
      expect(screen.view.getByLabelText("Place Order").props.accessibilityState.disabled).toBe(true);
      expect(screen.api.requestMock.mock.calls.some(([config]) => config.url === "/orders")).toBe(false);
    } finally {
      await cleanupCart(screen);
    }
  });

  it("prevents salesperson submission without selected customer", async () => {
    const screen = await renderCart({ role: "salesperson", price: 30 });
    try {
      expect(await screen.view.findByTestId("salesperson-cart-screen")).toBeTruthy();
      expect(screen.view.queryByLabelText("Place Order")).toBeNull();
      expect(screen.view.getByLabelText("Select Customer").props.accessibilityState.disabled).toBe(true);
      expect(screen.api.requestMock.mock.calls.some(([config]) => config.url === "/orders/on-behalf")).toBe(false);
    } finally {
      await cleanupCart(screen);
    }
  });

  it("places a salesperson order for the selected customer despite hidden pricing", async () => {
    const screen = await renderCart({ role: "salesperson", selectedCustomerId: "customer-b", price: 30 });
    try {
      expect(await screen.view.findByText("Selected customer: Build Mart")).toBeTruthy();
      await act(async () => { await fireEvent.press(screen.view.getByLabelText("Place Order")); });

      await waitFor(() => expect(screen.api.requestMock.mock.calls.filter(([config]) => config.method === "POST" && config.url === "/orders/on-behalf")).toHaveLength(1));
      expect(screen.api.requestMock.mock.calls.find(([config]) => config.url === "/orders/on-behalf")![0].data).toEqual({ customerId: "customer-b" });
      expect(screen.view.queryByText("INR 30.00 each")).toBeNull();
      await waitFor(() => expect(screen.actions.onOrderSuccess).toHaveBeenCalledWith(expect.objectContaining({ placedBy: "salesperson", customerName: "Build Mart", totalAmount: 40, paymentStatus: "pending", stockReduced: false })));
    } finally {
      await cleanupCart(screen);
    }
  });

  it("preserves cart and selection on ambiguous order outcome", async () => {
    const api = createApiClient({ mutationError: { kind: "timeout", message: "The request timed out. Please try again.", fieldErrors: [], retryable: true } });
    const screen = await renderCart({ role: "salesperson", api, selectedCustomerId: "customer-b", price: 30 });
    try {
      expect(await screen.view.findByText("Selected customer: Build Mart")).toBeTruthy();
      await act(async () => { await fireEvent.press(screen.view.getByLabelText("Place Order")); });

      expect(await screen.view.findByText("We could not confirm whether the order was placed. Please check Orders before attempting again.")).toBeTruthy();
      expect(screen.actions.onOrderSuccess).not.toHaveBeenCalled();
      expect(screen.view.getByText("Selected customer: Build Mart")).toBeTruthy();
      expect(screen.queryClient.getQueryData(["cart", "salesperson", "sales-1"])).toMatchObject({ totalQuantity: 2 });
      expect(screen.view.queryByText("Pay Now")).toBeNull();
      expect(screen.view.queryByText("checkout gateway")).toBeNull();
    } finally {
      await cleanupCart(screen);
    }
  });
});
