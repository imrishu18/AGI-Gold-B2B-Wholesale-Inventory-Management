import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, waitFor } from "@testing-library/react-native";
import { Linking } from "react-native";

import type { SessionContextValue } from "@/app/session";
import type { ApiClient, NormalizedError } from "@/shared/api";
import { renderWithProviders } from "@/test/helpers/render";

import type { OrderDetail } from "../api/order-api";
import { OrderDetailScreen } from "./order-detail-screen";

jest.mock("@/app/session", () => ({ useSession: () => mockSession }));

let mockSession: SessionContextValue;

type RequestConfig = { method?: string; url: string; signal?: AbortSignal };
type ApiSuccess = { success: true; message: string; data: unknown };
type TestApiClient = ApiClient & {
  requestMock: jest.Mock<Promise<ApiSuccess>, [RequestConfig, { parse(value: unknown): unknown }]>;
};

type Role = "customer" | "salesperson" | "unauthenticated";

function normalizedError(kind: NormalizedError["kind"], message: string, status?: number): NormalizedError {
  return { kind, status, message, fieldErrors: [], retryable: kind === "network" || kind === "timeout" || kind === "server" };
}

function orderDetail(overrides: Partial<OrderDetail> = {}): OrderDetail {
  return {
    id: "mongo-order-1",
    orderId: "ORD-1001",
    customerId: "customer-1",
    customerName: "Sri Stores",
    customerPhone: "9999999999",
    customerEmail: "sri@example.test",
    products: [
      {
        productId: "product-1",
        productName: "PVC Pipe",
        productImage: { url: "https://example.test/pipe.png", publicId: "pipe" },
        quantity: 2,
        price: 20,
        subtotal: 40,
      },
      { productId: "product-2", productName: "Brass Valve", quantity: 1, price: 15, subtotal: 15 },
    ],
    totalQuantity: 3,
    totalAmount: 55,
    orderStatus: "confirmed",
    paymentStatus: "partially_paid",
    invoice: null,
    placedBy: "customer",
    stockReduced: true,
    adminNote: "Packed after confirmation.",
    createdAt: "2026-07-14T10:30:00.000Z",
    updatedAt: "2026-07-14T10:35:00.000Z",
    ...overrides,
  };
}

function createApiClient(options: { detail?: Partial<OrderDetail>; error?: unknown; malformed?: boolean } = {}): TestApiClient {
  const request: TestApiClient["requestMock"] = jest.fn(async (_config, schema) => {
    if (options.error) throw options.error;
    if (options.malformed) return { success: true as const, message: "ok", data: schema.parse({ order: { orderId: "bad" } }) };
    return { success: true as const, message: "ok", data: schema.parse({ order: orderDetail(options.detail) }) };
  });
  return { raw: {} as ApiClient["raw"], upload: jest.fn() as ApiClient["upload"], request: request as unknown as ApiClient["request"], requestMock: request };
}

function setSession(role: Role, apiClient: ApiClient) {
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

function createQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: 0 } } });
}

async function renderOrderDetail(options: { role?: Role; api?: TestApiClient; detail?: Partial<OrderDetail>; error?: unknown; malformed?: boolean; offline?: boolean; orderId?: string | null } = {}) {
  const api = options.api ?? createApiClient({ detail: options.detail, error: options.error, malformed: options.malformed });
  setSession(options.role ?? "customer", api);
  const queryClient = createQueryClient();
  const onBack = jest.fn();
  const view = await renderWithProviders(
    <QueryClientProvider client={queryClient}>
      <OrderDetailScreen orderId={options.orderId ?? "ORD-1001"} onBack={onBack} />
    </QueryClientProvider>,
    options.offline ? { connectivity: { isConnected: false, isInternetReachable: false, isInternetReachableKnown: true, isOffline: true, isLoading: false } } : undefined,
  );
  return { view, api, queryClient, onBack };
}

async function cleanupDetail(screen: Awaited<ReturnType<typeof renderOrderDetail>>) {
  await waitFor(() => expect(screen.queryClient.isFetching()).toBe(0));
  await screen.view.unmount();
  screen.queryClient.clear();
}

beforeEach(() => {
  jest.restoreAllMocks();
});

describe("OrderDetailScreen", () => {
  it("renders customer order detail snapshots, statuses, admin note, offline payment note, and no unsupported actions", async () => {
    const screen = await renderOrderDetail({ role: "customer" });
    try {
      expect(await screen.view.findByTestId("customer-order-detail-screen")).toBeTruthy();
      expect(screen.view.getByLabelText("Order ID ORD-1001")).toBeTruthy();
      expect(screen.view.getByText("Sri Stores")).toBeTruthy();
      expect(screen.view.getByText("Placed by: Customer")).toBeTruthy();
      expect(screen.view.getByLabelText("Order status Confirmed")).toBeTruthy();
      expect(screen.view.getByLabelText("Payment status Partially Paid")).toBeTruthy();
      expect(screen.view.getByText("Admin note: Packed after confirmation.")).toBeTruthy();
      expect(screen.view.getByText("PVC Pipe")).toBeTruthy();
      expect(screen.view.getByText("Brass Valve")).toBeTruthy();
      expect(screen.view.getByText("Total quantity: 3")).toBeTruthy();
      expect(screen.view.getByText("Total: INR 55.00")).toBeTruthy();
      expect(screen.view.getByText("Payment and delivery will be handled offline by the business team.")).toBeTruthy();
      expect(screen.view.getByText("Legacy order - no reservation information")).toBeTruthy();
      expect(screen.view.getByText("Admin has not uploaded the invoice yet. You will see it here once available.")).toBeTruthy();
      expect(screen.view.queryByText("Pay Now")).toBeNull();
      expect(screen.view.queryByText("Cancel Order")).toBeNull();
      expect(screen.view.queryByText("Edit Order")).toBeNull();
      expect(screen.view.queryByText("Upload Invoice")).toBeNull();
      expect(screen.api.requestMock.mock.calls[0]![0]).toMatchObject({ method: "GET", url: "/orders/ORD-1001" });
    } finally {
      await cleanupDetail(screen);
    }
  });

  it("renders active reservation information without using device time as business status", async () => {
    const screen = await renderOrderDetail({ detail: {
      orderStatus: "pending",
      reservation: { status: "active", reservedAt: "2026-07-14T10:30:00.000Z", expiresAt: "2020-01-01T00:00:00.000Z", completedAt: null, reason: "order_placed" },
    } });
    try {
      expect(await screen.view.findByTestId("order-detail-reservation")).toBeTruthy();
      expect(screen.view.getByLabelText("Reservation status Stock reserved")).toBeTruthy();
      expect(screen.view.getByText(/Stock reserved until/)).toBeTruthy();
      expect(screen.view.queryByText("Reservation expired")).toBeNull();
    } finally {
      await cleanupDetail(screen);
    }
  });

  it("renders consumed, manual release, and expired reservation results distinctly", async () => {
    const consumed = await renderOrderDetail({ detail: { reservation: { status: "consumed", reservedAt: "2026-07-14T10:30:00.000Z", expiresAt: "2026-07-16T10:30:00.000Z", completedAt: "2026-07-14T11:00:00.000Z", reason: "order_confirmed" } } });
    try {
      expect(await consumed.view.findByText("The stock reservation was consumed when this order was confirmed.")).toBeTruthy();
      expect(consumed.view.getByLabelText("Reservation status Reservation consumed")).toBeTruthy();
    } finally {
      await cleanupDetail(consumed);
    }

    const released = await renderOrderDetail({ detail: { orderStatus: "cancelled", reservation: { status: "released", reservedAt: "2026-07-14T10:30:00.000Z", expiresAt: "2026-07-16T10:30:00.000Z", completedAt: "2026-07-14T12:00:00.000Z", reason: "order_cancelled" } } });
    try {
      expect(await released.view.findByText("The reserved stock was released when this order was cancelled.")).toBeTruthy();
      expect(released.view.getByText("This order was cancelled.")).toBeTruthy();
    } finally {
      await cleanupDetail(released);
    }

    const expired = await renderOrderDetail({ detail: { orderStatus: "cancelled", reservation: { status: "expired", reservedAt: "2026-07-14T10:30:00.000Z", expiresAt: "2026-07-16T10:30:00.000Z", completedAt: "2026-07-16T10:30:00.000Z", reason: "reservation_expired" } } });
    try {
      expect(await expired.view.findByText("The order was not confirmed within 48 hours, so the reserved stock was released.")).toBeTruthy();
      expect(expired.view.getByText("This order was cancelled after the reservation expired.")).toBeTruthy();
    } finally {
      await cleanupDetail(expired);
    }
  });

  it("renders future backend statuses safely", async () => {
    const screen = await renderOrderDetail({ detail: { orderStatus: "awaiting_admin_review", paymentStatus: "manual-review" } });
    try {
      expect(await screen.view.findByLabelText("Order status Awaiting Admin Review")).toBeTruthy();
      expect(screen.view.getByLabelText("Payment status Manual Review")).toBeTruthy();
    } finally {
      await cleanupDetail(screen);
    }
  });
  it("renders salesperson order detail from the returned owner-scoped snapshot", async () => {
    const screen = await renderOrderDetail({ role: "salesperson", detail: { placedBy: "salesperson", salespersonId: "sales-1", salespersonName: "Rakesh", customerName: "Build Mart" } });
    try {
      expect(await screen.view.findByTestId("salesperson-order-detail-screen")).toBeTruthy();
      expect(screen.view.getByText("Build Mart")).toBeTruthy();
      expect(screen.view.getByText("Placed by: Salesperson")).toBeTruthy();
      expect(screen.view.getByText("Salesperson: Rakesh")).toBeTruthy();
      expect(screen.view.queryByText("9999999999")).toBeNull();
      expect(screen.view.queryByText("sri@example.test")).toBeNull();
    } finally {
      await cleanupDetail(screen);
    }
  });

  it("shows cached detail guidance while offline", async () => {
    const screen = await renderOrderDetail({ offline: true });
    try {
      expect(await screen.view.findByText("Offline. Showing saved Order data if available.")).toBeTruthy();
      expect(screen.view.getByText("ORD-1001")).toBeTruthy();
    } finally {
      await cleanupDetail(screen);
    }
  });

  it("securely opens an HTTPS invoice once while a launch is pending", async () => {
    let resolveCanOpen: ((value: boolean) => void) | undefined;
    const canOpenURL = jest.spyOn(Linking, "canOpenURL").mockImplementation(() => new Promise((resolve) => { resolveCanOpen = resolve; }));
    const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    const screen = await renderOrderDetail({ detail: { invoice: { url: "https://example.test/invoice.pdf", publicId: "invoice" } } });
    try {
      const invoiceButton = await screen.view.findByLabelText("View Invoice");
      await fireEvent.press(invoiceButton);
      expect(canOpenURL).toHaveBeenCalledTimes(1);
      expect(openURL).not.toHaveBeenCalled();

      await fireEvent.press(screen.view.getByLabelText("View Invoice"));
      expect(canOpenURL).toHaveBeenCalledTimes(1);
      expect(openURL).not.toHaveBeenCalled();

      await act(async () => { resolveCanOpen?.(true); });
      await waitFor(() => expect(openURL).toHaveBeenCalledTimes(1));
      expect(openURL).toHaveBeenCalledWith("https://example.test/invoice.pdf");
      await waitFor(() => expect(screen.view.getByLabelText("View Invoice").props.accessibilityState.busy).toBe(false));
      await waitFor(() => expect(screen.queryClient.isFetching()).toBe(0));
    } finally {
      await cleanupDetail(screen);
    }
  });

  it("blocks insecure invoice URLs before calling Linking", async () => {
    const canOpenURL = jest.spyOn(Linking, "canOpenURL").mockResolvedValue(true);
    const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    const screen = await renderOrderDetail({ detail: { invoice: { url: "http://example.test/invoice.pdf", publicId: "invoice" } } });
    try {
      expect(await screen.view.findByLabelText("View Invoice")).toBeTruthy();
      canOpenURL.mockClear();
      openURL.mockClear();
      await act(async () => { await fireEvent.press(screen.view.getByLabelText("View Invoice")); });
      expect(await screen.view.findByText("Invoice link must use HTTPS.")).toBeTruthy();
      expect(canOpenURL).not.toHaveBeenCalled();
      expect(openURL).not.toHaveBeenCalled();
    } finally {
      await cleanupDetail(screen);
    }
  });

  it("shows invoice launch failures without hiding the order", async () => {
    const canOpenURL = jest.spyOn(Linking, "canOpenURL").mockResolvedValue(false);
    const screen = await renderOrderDetail({ detail: { invoice: { url: "https://example.test/invoice.pdf", publicId: "invoice" } } });
    try {
      expect(await screen.view.findByLabelText("View Invoice")).toBeTruthy();
      canOpenURL.mockClear();
      await act(async () => { await fireEvent.press(screen.view.getByLabelText("View Invoice")); });
      expect(await screen.view.findByText("This device cannot open the invoice link.")).toBeTruthy();
      expect(screen.view.getByText("ORD-1001")).toBeTruthy();
    } finally {
      await cleanupDetail(screen);
    }
  });

  it("renders owner-scope and malformed-response errors safely", async () => {
    const notFound = await renderOrderDetail({ error: normalizedError("not_found", "Order not found", 404) });
    try {
      expect(await notFound.view.findByText("Order unavailable.")).toBeTruthy();
      expect(notFound.view.queryByText("ORD-1001")).toBeNull();
    } finally {
      await cleanupDetail(notFound);
    }

    const malformed = await renderOrderDetail({ malformed: true });
    try {
      expect(await malformed.view.findByText("Malformed server response. Please try again.")).toBeTruthy();
    } finally {
      await cleanupDetail(malformed);
    }
  });

  it("blocks unauthenticated sessions before requesting detail", async () => {
    const api = createApiClient();
    const screen = await renderOrderDetail({ role: "unauthenticated", api });
    try {
      expect(screen.view.getByTestId("order-detail-denied")).toBeTruthy();
      expect(screen.view.getByText("Please sign in with an eligible account to view this order.")).toBeTruthy();
      expect(api.requestMock).not.toHaveBeenCalled();
    } finally {
      await cleanupDetail(screen);
    }
  });
});