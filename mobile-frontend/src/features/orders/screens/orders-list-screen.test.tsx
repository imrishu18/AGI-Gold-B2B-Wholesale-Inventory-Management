import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, waitFor } from "@testing-library/react-native";

import type { SessionContextValue } from "@/app/session";
import type { ApiClient } from "@/shared/api";
import { renderWithProviders } from "@/test/helpers/render";

import { OrdersListScreen } from "./orders-list-screen";

jest.mock("@/app/session", () => ({ useSession: () => mockSession }));

let mockSession: SessionContextValue;

type RequestConfig = { method?: string; url: string; params?: { page?: number; limit?: number }; signal?: AbortSignal };
type ApiSuccess = { success: true; message: string; data: unknown; meta?: unknown };
type TestApiClient = ApiClient & {
  requestMock: jest.Mock<Promise<ApiSuccess>, [RequestConfig, { parse(value: unknown): unknown }]>;
};

type ApiOptions = {
  empty?: boolean;
  error?: unknown;
  malformed?: boolean;
  role?: "customer" | "salesperson";
  failPage?: number;
  summary?: Record<string, unknown>;
};

function orderSummary(orderId: string, options: { role?: "customer" | "salesperson"; productSummary?: string } & Record<string, unknown> = {}) {
  return {
    id: `mongo-${orderId}`,
    orderId,
    customerName: options.role === "salesperson" ? "Build Mart" : "Sri Stores",
    customerPhone: "9999999999",
    customerEmail: "private@example.test",
    productSummary: options.productSummary ?? "PVC Pipe +1 more",
    totalQuantity: 3,
    totalAmount: 55,
    orderStatus: "pending",
    paymentStatus: "pending",
    placedBy: options.role ?? "customer",
    invoice: null,
    createdAt: "2026-07-14T00:00:00.000Z",
    updatedAt: "2026-07-14T00:00:00.000Z",
    ...options,
  };
}

function createTestQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: 0 } } });
}

function createApiClient(options: ApiOptions = {}): TestApiClient {
  const request: TestApiClient["requestMock"] = jest.fn(async (config, schema) => {
    if (options.error) throw options.error;
    if (options.malformed) return { success: true as const, message: "ok", data: schema.parse({ orders: [{ orderId: "bad" }] }) };
    const role = options.role ?? "customer";
    const page = config.params?.page ?? 1;
    if (options.failPage === page) throw { kind: "server", message: "Server error. Please try again later.", fieldErrors: [], retryable: true };
    const orders = options.empty ? [] : page === 1 ? [orderSummary("ORD-1001", { role, ...options.summary })] : [orderSummary("ORD-1002", { role, productSummary: "Hammer" })];
    return { success: true as const, message: "ok", data: schema.parse({ orders }), meta: { page, limit: config.params?.limit ?? 10, total: options.empty ? 0 : 2, totalPages: options.empty ? 0 : 2 } };
  });
  return { raw: {} as ApiClient["raw"], upload: jest.fn() as ApiClient["upload"], request: request as unknown as ApiClient["request"], requestMock: request };
}

function setSession(role: "customer" | "salesperson" | "unauthenticated", apiClient: ApiClient) {
  mockSession = {
    state: role === "customer"
      ? { status: "AUTHENTICATED_CUSTOMER", user: { id: "customer-1", role: "customer", isActive: true, name: "Sri Ram" }, isRefreshing: false }
      : role === "salesperson"
        ? { status: "AUTHENTICATED_SALESPERSON_ACTIVE", user: { id: "sales-1", role: "salesperson", isActive: true, status: "active", name: "Rakesh" }, isRefreshing: false }
        : { status: "UNAUTHENTICATED", user: null, isRefreshing: false },
    apiClient,
    logout: jest.fn(),
    refreshAccessToken: jest.fn(),
    establishSession: jest.fn(),
    enterSalespersonPending: jest.fn(),
    enterSalespersonBlocked: jest.fn(),
    getAccessToken: jest.fn(),
  } satisfies SessionContextValue;
}

async function renderOrders(options: { role?: "customer" | "salesperson" | "unauthenticated"; api?: TestApiClient; empty?: boolean; offline?: boolean; error?: unknown; malformed?: boolean; failPage?: number; summary?: Record<string, unknown> } = {}) {
  const role = options.role ?? "customer";
  const api = options.api ?? createApiClient({ empty: options.empty, error: options.error, malformed: options.malformed, role: role === "salesperson" ? "salesperson" : "customer", failPage: options.failPage, summary: options.summary });
  setSession(role, api);
  const queryClient = createTestQueryClient();
  const actions = { onOpenOrder: jest.fn() };
  const view = await renderWithProviders(
    <QueryClientProvider client={queryClient}>
      <OrdersListScreen onOpenOrder={actions.onOpenOrder} />
    </QueryClientProvider>,
    options.offline ? { connectivity: { isConnected: false, isInternetReachable: false, isInternetReachableKnown: true, isOffline: true, isLoading: false } } : undefined,
  );
  return { view, actions, api, queryClient };
}

async function cleanupOrders(screen: Awaited<ReturnType<typeof renderOrders>>) {
  await waitFor(() => expect(screen.queryClient.isFetching()).toBe(0));
  await screen.view.unmount();
  screen.queryClient.clear();
}

describe("OrdersListScreen", () => {
  it("renders customer orders and opens detail using only orderId", async () => {
    const screen = await renderOrders({ role: "customer" });
    try {
      expect(await screen.view.findByTestId("customer-orders-screen")).toBeTruthy();
      expect(screen.view.getByText("ORD-1001")).toBeTruthy();
      expect(screen.view.getByText("PVC Pipe +1 more")).toBeTruthy();
      expect(screen.view.getByText("Items: 3")).toBeTruthy();
      expect(screen.view.getByText("INR 55.00")).toBeTruthy();
      expect(screen.view.getByLabelText("Order status Pending")).toBeTruthy();
      expect(screen.view.getByLabelText("Payment status Pending")).toBeTruthy();
      expect(screen.view.queryByText("Pay Now")).toBeNull();
      expect(screen.view.queryByText("Cancel Order")).toBeNull();
      expect(screen.view.queryByText("Edit Order")).toBeNull();

      await act(async () => { await fireEvent.press(screen.view.getByLabelText("Order ORD-1001")); });
      expect(screen.actions.onOpenOrder).toHaveBeenCalledWith("ORD-1001");
    } finally {
      await cleanupOrders(screen);
    }
  });

  it("shows compact reservation labels from backend metadata", async () => {
    const active = await renderOrders({ summary: { orderStatus: "pending", reservation: { status: "active", reservedAt: "2026-07-14T10:30:00.000Z", expiresAt: "2020-01-01T00:00:00.000Z", completedAt: null, reason: "order_placed" } } });
    try {
      expect(await active.view.findByText("Stock reserved")).toBeTruthy();
      expect(active.view.getByLabelText("Order status Pending")).toBeTruthy();
    } finally {
      await cleanupOrders(active);
    }

    const expired = await renderOrders({ summary: { orderStatus: "cancelled", reservation: { status: "expired", reservedAt: "2026-07-14T10:30:00.000Z", expiresAt: "2026-07-16T10:30:00.000Z", completedAt: "2026-07-16T10:30:00.000Z", reason: "reservation_expired" } } });
    try {
      expect(await expired.view.findByText("Reservation expired")).toBeTruthy();
      expect(expired.view.getByLabelText("Order status Cancelled")).toBeTruthy();
    } finally {
      await cleanupOrders(expired);
    }

    const manual = await renderOrders({ summary: { orderStatus: "cancelled", reservation: { status: "released", reservedAt: "2026-07-14T10:30:00.000Z", expiresAt: "2026-07-16T10:30:00.000Z", completedAt: "2026-07-14T12:00:00.000Z", reason: "order_cancelled" } } });
    try {
      expect(await manual.view.findByLabelText("Order status Cancelled")).toBeTruthy();
      expect(manual.view.queryByText("Reservation expired")).toBeNull();
    } finally {
      await cleanupOrders(manual);
    }
  });

  it("renders future backend statuses safely", async () => {
    const screen = await renderOrders({ summary: { orderStatus: "awaiting_admin_review", paymentStatus: "manual-review" } });
    try {
      expect(await screen.view.findByLabelText("Order status Awaiting Admin Review")).toBeTruthy();
      expect(screen.view.getByLabelText("Payment status Manual Review")).toBeTruthy();
    } finally {
      await cleanupOrders(screen);
    }
  });
  it("renders empty list", async () => {
    const screen = await renderOrders({ empty: true });
    try {
      expect(await screen.view.findByText("No orders yet")).toBeTruthy();
    } finally {
      await cleanupOrders(screen);
    }
  });

  it("loads the next page and prevents duplicate request while loading", async () => {
    const screen = await renderOrders();
    try {
      expect(await screen.view.findByText("ORD-1001")).toBeTruthy();
      await act(async () => {
        await fireEvent.press(screen.view.getByLabelText("Load More"));
        await fireEvent.press(screen.view.getByLabelText("Load More"));
      });
      expect(await screen.view.findByText("ORD-1002")).toBeTruthy();
      expect(screen.api.requestMock.mock.calls.map(([config]) => config.params?.page)).toEqual([1, 2]);
    } finally {
      await cleanupOrders(screen);
    }
  });

  it("shows offline cached data and offline empty guidance", async () => {
    const cached = await renderOrders({ offline: true });
    try {
      expect(await cached.view.findByText("Offline. Showing saved Orders data if available.")).toBeTruthy();
      expect(cached.view.getByText("ORD-1001")).toBeTruthy();
    } finally {
      await cleanupOrders(cached);
    }

    const empty = await renderOrders({ offline: true, empty: true });
    try {
      expect(await empty.view.findByText("Offline. Orders are unavailable without saved data.")).toBeTruthy();
      expect(empty.view.getByText("No orders yet")).toBeTruthy();
    } finally {
      await cleanupOrders(empty);
    }
  });

  it("renders timeout, server, and malformed errors", async () => {
    const timeout = await renderOrders({ error: { kind: "timeout", message: "The request timed out. Please try again.", fieldErrors: [], retryable: true } });
    try {
      expect(await timeout.view.findByText("The request timed out. Please try again.")).toBeTruthy();
    } finally {
      await cleanupOrders(timeout);
    }

    const server = await renderOrders({ error: { kind: "server", message: "Server error. Please try again later.", fieldErrors: [], retryable: true } });
    try {
      expect(await server.view.findByText("Server error. Please try again later.")).toBeTruthy();
    } finally {
      await cleanupOrders(server);
    }

    const malformed = await renderOrders({ malformed: true });
    try {
      expect(await malformed.view.findByText("Malformed server response. Please try again.")).toBeTruthy();
    } finally {
      await cleanupOrders(malformed);
    }
  });

  it("preserves first page when pagination fails", async () => {
    const screen = await renderOrders({ failPage: 2 });
    try {
      expect(await screen.view.findByText("ORD-1001")).toBeTruthy();
      await act(async () => { await fireEvent.press(screen.view.getByLabelText("Load More")); });
      expect(screen.view.getByText("ORD-1001")).toBeTruthy();
      expect(await screen.view.findByText("Server error. Please try again later.")).toBeTruthy();
    } finally {
      await cleanupOrders(screen);
    }
  });

  it("renders salesperson owner-scoped orders without private customer fields", async () => {
    const screen = await renderOrders({ role: "salesperson" });
    try {
      expect(await screen.view.findByTestId("salesperson-orders-screen")).toBeTruthy();
      expect(screen.view.getByText("Build Mart")).toBeTruthy();
      expect(screen.api.requestMock.mock.calls[0]![0]).toMatchObject({ method: "GET", url: "/orders/my-orders" });
      expect(screen.view.queryByText("private@example.test")).toBeNull();
      expect(screen.view.queryByText("9999999999")).toBeNull();
      expect(screen.view.queryByText("Notifications")).toBeNull();
    } finally {
      await cleanupOrders(screen);
    }
  });

  it("blocks unauthenticated sessions before requesting orders", async () => {
    const api = createApiClient();
    const screen = await renderOrders({ role: "unauthenticated", api });
    try {
      expect(screen.view.getByText("Sign in required")).toBeTruthy();
      expect(api.requestMock).not.toHaveBeenCalled();
    } finally {
      await cleanupOrders(screen);
    }
  });
});