import { QueryClient, QueryClientProvider, type InfiniteData } from "@tanstack/react-query";
import { act, fireEvent, render, waitFor, type RenderResult } from "@testing-library/react-native";
import type React from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ConnectivityProvider } from "@/app/providers";
import { useSession, type SessionContextValue } from "@/app/session";
import type { ApiClient, NormalizedError, PaginationMeta } from "@/shared/api";
import { ThemeProvider } from "@/shared/theme";

import { NotificationsScreen } from "./notifications-screen";
import { notificationQueryKeys, type AppNotification, type NotificationsPage } from "../api/notification-api";

jest.mock("@/app/session", () => {
  const actual = jest.requireActual("@/app/session");
  return { ...actual, useSession: jest.fn() };
});

const mockedUseSession = useSession as jest.MockedFunction<typeof useSession>;

type RequestConfig = { method?: string; url: string; params?: { page?: number; limit?: number } };
type ApiSuccess = { success: true; message: string; data: unknown; meta?: PaginationMeta };
type TestApiClient = ApiClient & { requestMock: jest.Mock<Promise<ApiSuccess>, [RequestConfig, { parse(value: unknown): unknown }]> };
type RenderNotificationsResult = {
  view: RenderResult;
  api: TestApiClient;
  queryClient: QueryClient;
  onBack: jest.Mock;
  onOpenOrder: jest.Mock;
};

const customer = { id: "customer-1", role: "customer" as const, isActive: true, name: "Shree Ram" };
const salesperson = { id: "salesperson-1", role: "salesperson" as const, isActive: true, status: "active" as const, name: "Sales User" };
const activeRenders: RenderNotificationsResult[] = [];
const disposedRenders = new WeakSet<RenderNotificationsResult>();

function notification(overrides: Partial<AppNotification> = {}): AppNotification {
  return {
    id: "n-1",
    title: "Order packed",
    message: "Your order has been packed.",
    type: "order_status",
    isRead: false,
    createdAt: "2026-07-14T10:00:00.000Z",
    orderId: undefined,
    orderCode: "ORD-1001",
    ...overrides,
  };
}

function normalizedError(kind: NormalizedError["kind"]): NormalizedError {
  return { kind, message: "Request failed", fieldErrors: [], retryable: false };
}

function createQueryClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: 0 } } });
}

function createSessionMock(apiClient: ApiClient, role: "customer" | "salesperson" = "customer"): SessionContextValue {
  return {
    state: role === "customer"
      ? { status: "AUTHENTICATED_CUSTOMER", user: customer, isRefreshing: false }
      : { status: "AUTHENTICATED_SALESPERSON_ACTIVE", user: salesperson, isRefreshing: false },
    apiClient,
    logout: jest.fn(async () => undefined),
    refreshAccessToken: jest.fn(async () => "access-token"),
    establishSession: jest.fn(async () => undefined),
    enterSalespersonPending: jest.fn(async () => undefined),
    enterSalespersonBlocked: jest.fn(async () => undefined),
    getAccessToken: jest.fn(() => "access-token"),
  };
}

function createApiClient(options: {
  notifications?: AppNotification[];
  unreadCount?: number;
  failList?: boolean;
  failMarkOne?: boolean;
  failMarkAll?: boolean;
} = {}): TestApiClient {
  let notifications = options.notifications ?? [
    notification({ id: "n 1/slash", title: "Order packed", isRead: false, orderCode: "ORD-1001" }),
    notification({ id: "n-2", title: "Invoice ready", message: "Your invoice is available.", type: "invoice", isRead: true, orderCode: "ORD-1002", createdAt: "2026-07-14T11:00:00.000Z" }),
    notification({ id: "n-3", title: "Order shipped", message: "Your order is on the way.", isRead: false, orderCode: "ORD-1003", createdAt: "2026-07-14T12:00:00.000Z" }),
  ];
  let unreadCount = options.unreadCount ?? notifications.filter((item) => !item.isRead).length;

  const request: TestApiClient["requestMock"] = jest.fn(async (config, schema) => {
    if (config.method === "GET" && config.url === "/notifications") {
      if (options.failList) throw normalizedError("server");
      const page = config.params?.page ?? 1;
      const limit = config.params?.limit ?? 20;
      const offset = (page - 1) * limit;
      const pageNotifications = notifications.slice(offset, offset + limit);
      return {
        success: true as const,
        message: "ok",
        data: schema.parse({ notifications: pageNotifications }),
        meta: { page, limit, total: notifications.length, totalPages: Math.max(1, Math.ceil(notifications.length / limit)) },
      };
    }

    if (config.method === "GET" && config.url === "/notifications/unread-count") {
      return { success: true as const, message: "ok", data: schema.parse({ unreadCount }) };
    }

    if (config.method === "PUT" && config.url.startsWith("/notifications/") && config.url.endsWith("/read")) {
      if (options.failMarkOne) throw normalizedError("server");
      const id = decodeURIComponent(config.url.replace("/notifications/", "").replace("/read", ""));
      notifications = notifications.map((item) => {
        if (item.id !== id) return item;
        if (!item.isRead) unreadCount = Math.max(0, unreadCount - 1);
        return { ...item, isRead: true };
      });
      const updated = notifications.find((item) => item.id === id);
      return { success: true as const, message: "ok", data: schema.parse({ notification: updated }) };
    }

    if (config.method === "PUT" && config.url === "/notifications/read-all") {
      if (options.failMarkAll) throw normalizedError("server");
      const modifiedCount = notifications.filter((item) => !item.isRead).length;
      notifications = notifications.map((item) => ({ ...item, isRead: true }));
      unreadCount = 0;
      return { success: true as const, message: "ok", data: schema.parse({ modifiedCount, unreadCount }) };
    }

    throw new Error(`Missing test fixture for ${config.method ?? "GET"} ${config.url}`);
  });

  return { raw: {} as ApiClient["raw"], upload: jest.fn() as ApiClient["upload"], request: request as unknown as ApiClient["request"], requestMock: request };
}

function TestProviders({ children, offline = false, queryClient }: { children: React.ReactNode; offline?: boolean; queryClient: QueryClient }) {
  return (
    <ThemeProvider>
      <SafeAreaProvider>
        <ConnectivityProvider
          initialState={{
            isConnected: !offline,
            isInternetReachable: !offline,
            isInternetReachableKnown: true,
            isOffline: offline,
            isLoading: false,
          }}
        >
          <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
        </ConnectivityProvider>
      </SafeAreaProvider>
    </ThemeProvider>
  );
}

async function renderNotifications(options: {
  api?: TestApiClient;
  offline?: boolean;
  role?: "customer" | "salesperson";
} = {}): Promise<RenderNotificationsResult> {
  const api = options.api ?? createApiClient();
  const queryClient = createQueryClient();
  const onBack = jest.fn();
  const onOpenOrder = jest.fn();
  mockedUseSession.mockReturnValue(createSessionMock(api, options.role ?? "customer"));

  const view = await render(
    <TestProviders offline={options.offline} queryClient={queryClient}>
      <NotificationsScreen onBack={onBack} onOpenOrder={onOpenOrder} />
    </TestProviders>,
  );
  const result = { view, api, queryClient, onBack, onOpenOrder };
  activeRenders.push(result);
  return result;
}

async function disposeRender(result: RenderNotificationsResult): Promise<void> {
  if (disposedRenders.has(result)) return;
  disposedRenders.add(result);
  await waitFor(() => expect(result.queryClient.isFetching()).toBe(0));
  await waitFor(() => expect(result.queryClient.isMutating()).toBe(0));
  await result.view.unmount();
  result.queryClient.clear();
}

afterEach(async () => {
  await Promise.all(activeRenders.map((result) => disposeRender(result)));
  activeRenders.length = 0;
  jest.clearAllMocks();
});

describe("NotificationsScreen", () => {
  it("renders notifications newest-first, opens order codes, marks one unread row read, and loads the next page", async () => {
    const api = createApiClient({
      notifications: [
        notification({ id: "n 1/slash", title: "Order packed", isRead: false, orderCode: "ORD-1001" }),
        notification({ id: "n-2", title: "Invoice ready", message: "Your invoice is available.", type: "invoice", isRead: true, orderCode: "ORD-1002" }),
        ...Array.from({ length: 18 }, (_, index) => notification({ id: `n-fill-${index}`, title: `Older update ${index}`, isRead: true, orderCode: `ORD-FILL-${index}` })),
        notification({ id: "n-3", title: "Order shipped", message: "Your order is on the way.", isRead: false, orderCode: "ORD-1003" }),
      ],
    });
    const { view, onOpenOrder, queryClient } = await renderNotifications({ api });

    expect(await view.findByText("Order packed")).toBeTruthy();
    expect(view.getByText("Invoice ready")).toBeTruthy();

    await act(async () => {
      await fireEvent.press(view.getByLabelText("Unread notification: Order packed"));
    });

    await waitFor(() => expect(api.requestMock).toHaveBeenCalledWith(expect.objectContaining({ method: "PUT", url: "/notifications/n%201%2Fslash/read" }), expect.anything()));
    expect(onOpenOrder).toHaveBeenCalledWith("ORD-1001");
    expect(await view.findByLabelText("Read notification: Order packed")).toBeTruthy();

    await act(async () => {
      await fireEvent.press(view.getByText("Load More"));
    });

    await waitFor(() => expect(api.requestMock).toHaveBeenCalledWith(expect.objectContaining({ method: "GET", url: "/notifications", params: expect.objectContaining({ page: 2, limit: 20 }) }), expect.anything()));

    const exactListKey = notificationQueryKeys.listPage({ customerId: "customer-1" }, { page: 1, limit: 20 });
    await waitFor(() => {
      const cached = queryClient.getQueryData<InfiniteData<NotificationsPage>>(exactListKey);
      expect(cached?.pages).toHaveLength(2);
    });

    const cached = queryClient.getQueryData<InfiniteData<NotificationsPage>>(exactListKey);
    expect(cached?.pageParams).toEqual([1, 2]);
    const pageTwo = cached?.pages[1];
    expect(pageTwo?.meta).toMatchObject({ page: 2, totalPages: 2 });
    expect(pageTwo?.notifications).toEqual(expect.arrayContaining([expect.objectContaining({ id: "n-3", title: "Order shipped" })]));

    const flattened = cached?.pages.flatMap((page) => page.notifications) ?? [];
    const ids = flattened.map((item) => item.id);
    expect(ids).toContain("n-3");
    expect(new Set(ids).size).toBe(ids.length);
    expect(flattened).toHaveLength(21);
    expect(await view.findByText("No more notifications")).toBeTruthy();
  });

  it("renders unknown notification types as generic informational notifications", async () => {
    const { view } = await renderNotifications({ api: createApiClient({ notifications: [notification({ type: "future_backend_type", title: "Backend update" })] }) });

    expect(await view.findByText("Backend update")).toBeTruthy();
    expect(view.getByText("Type: Informational")).toBeTruthy();
    expect(view.queryByText("Type: future_backend_type")).toBeNull();
  });
  it("marks all unread notifications read and disables the bulk action", async () => {
    const { view, api } = await renderNotifications();
    expect(await view.findByText("Order packed")).toBeTruthy();

    await act(async () => {
      await fireEvent.press(view.getByText("Mark All as Read"));
    });

    await waitFor(() => expect(api.requestMock).toHaveBeenCalledWith(expect.objectContaining({ method: "PUT", url: "/notifications/read-all" }), expect.anything()));
    await waitFor(() => expect(view.getByLabelText("Mark All as Read").props.accessibilityState?.disabled).toBe(true));
    expect(view.getAllByText("Read").length).toBeGreaterThanOrEqual(2);
  });

  it("renders empty, offline, and initial error states", async () => {
    const empty = await renderNotifications({ api: createApiClient({ notifications: [] }), offline: true });
    expect(await empty.view.findByText("No notifications")).toBeTruthy();
    expect(empty.view.getByText("Offline. Notifications are unavailable without saved data.")).toBeTruthy();
    await disposeRender(empty);

    const failed = await renderNotifications({ api: createApiClient({ failList: true }) });
    expect(await failed.view.findByTestId("customer-notifications-error")).toBeTruthy();
    expect(failed.view.getByText("Notifications unavailable")).toBeTruthy();
    expect(failed.view.getByText("Server error. Please try again later.")).toBeTruthy();
  });

  it("blocks non-customer sessions before calling customer-only notification endpoints", async () => {
    const api = createApiClient();
    const { view, onBack } = await renderNotifications({ api, role: "salesperson" });

    expect(view.getByTestId("notifications-denied")).toBeTruthy();
    expect(api.requestMock).not.toHaveBeenCalled();

    await act(async () => {
      await fireEvent.press(view.getByText("Back"));
    });
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});
