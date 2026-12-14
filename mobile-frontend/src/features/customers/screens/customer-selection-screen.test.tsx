import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import type React from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ConnectivityProvider } from "@/app/providers";
import { useSession, type SessionContextValue } from "@/app/session";
import type { ApiClient, NormalizedError } from "@/shared/api";
import { ThemeProvider } from "@/shared/theme";

import { SalespersonCustomerProvider } from "../context/salesperson-customer-context";
import { CustomerSelectionScreen } from "./customer-selection-screen";

jest.mock("@/app/session", () => ({ useSession: jest.fn() }));

const mockedUseSession = useSession as jest.MockedFunction<typeof useSession>;

type RequestConfig = { method?: string; url: string; params?: unknown; signal?: AbortSignal };
type TestApiClient = ApiClient & {
  requestMock: jest.Mock<Promise<{ success: true; message: string; data: unknown; meta?: unknown }>, [RequestConfig, { parse(value: unknown): unknown }]>;
};

type RenderSelectionOptions = {
  api?: TestApiClient;
  offline?: boolean;
  session?: SessionContextValue;
};

const customersPayload = {
  customers: [
    { id: "customer-1", name: "Bharat Traders", phone: "9999999999", email: "owner@example.test", panOrGst: "ABCDE1234F", category: "B" },
    { id: "customer-2", name: "City Hardware", phone: "8888888888", email: "city@example.test", category: "A" },
  ],
};

function normalizedError(kind: NormalizedError["kind"]): NormalizedError {
  return { kind, message: "Request failed", fieldErrors: [], retryable: false };
}

function createTestQueryClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: 0 } } });
}

function createApiClient(payload: unknown = customersPayload): TestApiClient {
  const request: TestApiClient["requestMock"] = jest.fn(async (_config, schema) => {
    if (typeof payload === "object" && payload !== null && "kind" in payload) throw payload;
    const customers = (payload as { customers?: unknown[] }).customers ?? [];
    return { success: true as const, message: "ok", data: schema.parse(payload), meta: { page: 1, limit: 10, total: customers.length, totalPages: customers.length > 0 ? 1 : 0 } };
  });
  return { raw: {} as ApiClient["raw"], upload: jest.fn() as ApiClient["upload"], request: request as unknown as ApiClient["request"], requestMock: request };
}

function createPagedApiClient(): TestApiClient {
  const pages: Record<number, unknown[]> = {
    1: [
      { id: "customer-1", name: "Bharat Traders", category: "B" },
      { id: "customer-2", name: "City Hardware", category: "A" },
    ],
    2: [
      { id: "customer-2", name: "City Hardware", category: "A" },
      { id: "customer-3", name: "Delta Traders", category: "C" },
    ],
  };
  const request: TestApiClient["requestMock"] = jest.fn(async (config, schema) => {
    const params = config.params as { page?: number; search?: string };
    if (params.search === "Delta") {
      return { success: true as const, message: "ok", data: schema.parse({ customers: [{ id: "customer-3", name: "Delta Traders", category: "C" }] }), meta: { page: 1, limit: 10, total: 1, totalPages: 1 } };
    }
    const page = params.page ?? 1;
    return { success: true as const, message: "ok", data: schema.parse({ customers: pages[page] ?? [] }), meta: { page, limit: 2, total: 3, totalPages: 2 } };
  });
  return { raw: {} as ApiClient["raw"], upload: jest.fn() as ApiClient["upload"], request: request as unknown as ApiClient["request"], requestMock: request };
}

function activeSalespersonSession(apiClient: ApiClient, userId = "sales-1"): SessionContextValue {
  return {
    state: { status: "AUTHENTICATED_SALESPERSON_ACTIVE", user: { id: userId, role: "salesperson", isActive: true, status: "active", name: "Sales" }, isRefreshing: false },
    apiClient,
    logout: jest.fn(async () => undefined),
    refreshAccessToken: jest.fn(async () => "token"),
    establishSession: jest.fn(async () => undefined),
    enterSalespersonPending: jest.fn(async () => undefined),
    enterSalespersonBlocked: jest.fn(async () => undefined),
    getAccessToken: jest.fn(() => "token"),
  };
}

function customerSession(apiClient: ApiClient): SessionContextValue {
  return {
    ...activeSalespersonSession(apiClient),
    state: { status: "AUTHENTICATED_CUSTOMER", user: { id: "customer-1", role: "customer", isActive: true, name: "Customer" }, isRefreshing: false },
  };
}

function TestProviders({ children, offline, queryClient }: { children: React.ReactNode; offline?: boolean; queryClient: QueryClient }) {
  return (
    <ThemeProvider>
      <SafeAreaProvider>
        <ConnectivityProvider initialState={{ isConnected: !offline, isInternetReachable: !offline, isInternetReachableKnown: true, isOffline: Boolean(offline), isLoading: false }}>
          <QueryClientProvider client={queryClient}>
            <SalespersonCustomerProvider>{children}</SalespersonCustomerProvider>
          </QueryClientProvider>
        </ConnectivityProvider>
      </SafeAreaProvider>
    </ThemeProvider>
  );
}

async function renderSelection(options: RenderSelectionOptions = {}) {
  const api = options.api ?? createApiClient();
  const queryClient = createTestQueryClient();
  mockedUseSession.mockReturnValue(options.session ?? activeSalespersonSession(api));
  const onBack = jest.fn();
  const view = await render(
    <TestProviders offline={options.offline} queryClient={queryClient}>
      <CustomerSelectionScreen onBack={onBack} />
    </TestProviders>,
  );
  return { view, api, queryClient, onBack };
}

async function cleanup(screen: Awaited<ReturnType<typeof renderSelection>>) {
  await waitFor(() => expect(screen.queryClient.isFetching()).toBe(0));
  await screen.view.unmount();
  screen.queryClient.clear();
}

describe("CustomerSelectionScreen", () => {
  beforeEach(() => jest.clearAllMocks());

  it("renders loading then customer results without private fields", async () => {
    const screen = await renderSelection();
    try {
      expect(screen.view.getByText("Loading customers")).toBeTruthy();
      expect(await screen.view.findByText("Bharat Traders")).toBeTruthy();
      expect(screen.view.getByText("Category B")).toBeTruthy();
      expect(screen.view.getByText("2 eligible customers")).toBeTruthy();
      expect(screen.view.queryByText("Loading customers")).toBeNull();
      expect(screen.view.queryByText("9999999999")).toBeNull();
      expect(screen.view.queryByText("owner@example.test")).toBeNull();
      expect(screen.view.queryByText("ABCDE1234F")).toBeNull();
      expect(screen.api.requestMock.mock.calls[0]![0]).toMatchObject({ method: "GET", url: "/customers/search", params: { page: 1, limit: 10 } });
      expect(screen.api.requestMock.mock.calls[0]![0].signal).toBeInstanceOf(AbortSignal);
    } finally {
      await cleanup(screen);
    }
  });

  it("searches, selects, switches, clears, and returns", async () => {
    const screen = await renderSelection();
    try {
      const bharatButton = await screen.view.findByLabelText("Select Bharat Traders");
      await act(async () => { await fireEvent.press(bharatButton); });
      expect(screen.view.getByText("Selected customer")).toBeTruthy();
      expect(screen.view.getByText("Bharat Traders | Category B")).toBeTruthy();
      expect(screen.view.getByText("Selected")).toBeTruthy();

      const requestCountBeforeSearch = screen.api.requestMock.mock.calls.length;
      await act(async () => { await fireEvent.changeText(screen.view.getByLabelText("Search customers"), "  City  "); });
      expect(screen.api.requestMock.mock.calls.length).toBe(requestCountBeforeSearch);
      await waitFor(() => expect(screen.api.requestMock.mock.calls.some(([config]) => JSON.stringify(config.params) === JSON.stringify({ page: 1, limit: 10, search: "City" }))).toBe(true));
      const cityButton = await screen.view.findByLabelText("Select City Hardware");

      await act(async () => { await fireEvent.press(cityButton); });
      expect(screen.view.getByText("City Hardware | Category A")).toBeTruthy();

      await act(async () => { await fireEvent.press(screen.view.getByLabelText("Clear Selection")); });
      expect(screen.view.queryByText("Selected customer")).toBeNull();

      await act(async () => { await fireEvent.press(screen.view.getByLabelText("Back")); });
      expect(screen.onBack).toHaveBeenCalledTimes(1);
    } finally {
      await cleanup(screen);
    }
  });

  it("loads additional pages, deduplicates by customer ID, and searches beyond the first page", async () => {
    const screen = await renderSelection({ api: createPagedApiClient() });
    try {
      expect(await screen.view.findByText("Bharat Traders")).toBeTruthy();
      await act(async () => {
        screen.view.getByTestId("customer-selection-screen").props.children.props.onEndReached();
      });
      expect(await screen.view.findByText("Delta Traders")).toBeTruthy();
      expect(screen.view.getAllByText("City Hardware")).toHaveLength(1);
      expect(screen.api.requestMock.mock.calls.some(([config]) => JSON.stringify(config.params) === JSON.stringify({ page: 2, limit: 10 }))).toBe(true);

      await act(async () => { await fireEvent.changeText(screen.view.getByLabelText("Search customers"), "Delta"); });
      await waitFor(() => expect(screen.api.requestMock.mock.calls.some(([config]) => JSON.stringify(config.params) === JSON.stringify({ page: 1, limit: 10, search: "Delta" }))).toBe(true));
      expect(await screen.view.findByText("Delta Traders")).toBeTruthy();
    } finally {
      await cleanup(screen);
    }
  });

  it("separates cached customer search results by active salesperson", async () => {
    const queryClient = createTestQueryClient();
    const firstApi = createApiClient({ customers: [{ id: "customer-1", name: "Bharat Traders", category: "B" }] });
    const onBack = jest.fn();
    mockedUseSession.mockReturnValue(activeSalespersonSession(firstApi, "sales-1"));

    const firstView = await render(
      <TestProviders queryClient={queryClient}>
        <CustomerSelectionScreen onBack={onBack} />
      </TestProviders>,
    );
    expect(await firstView.findByText("Bharat Traders")).toBeTruthy();
    await waitFor(() => expect(queryClient.isFetching()).toBe(0));
    await firstView.unmount();

    const secondApi = createApiClient({ customers: [{ id: "customer-9", name: "Nava Traders", category: "A" }] });
    mockedUseSession.mockReturnValue(activeSalespersonSession(secondApi, "sales-2"));
    const secondView = await render(
      <TestProviders queryClient={queryClient}>
        <CustomerSelectionScreen onBack={onBack} />
      </TestProviders>,
    );

    try {
      expect(await secondView.findByText("Nava Traders")).toBeTruthy();
      expect(secondView.queryByText("Bharat Traders")).toBeNull();
      expect(secondApi.requestMock).toHaveBeenCalledTimes(1);
    } finally {
      await waitFor(() => expect(queryClient.isFetching()).toBe(0));
      await secondView.unmount();
      queryClient.clear();
    }
  });

  it("renders empty, offline, timeout, server, malformed, and denied states", async () => {
    const empty = await renderSelection({ api: createApiClient({ customers: [] }) });
    try {
      expect(await empty.view.findByText("No customers found")).toBeTruthy();
    } finally {
      await cleanup(empty);
    }

    const offline = await renderSelection({ offline: true });
    try {
      expect(await offline.view.findByText("Offline. Showing saved customer results if available.")).toBeTruthy();
    } finally {
      await cleanup(offline);
    }

    const timeout = await renderSelection({ api: createApiClient(normalizedError("timeout")) });
    try {
      expect(await timeout.view.findByText("The request timed out. Please try again.")).toBeTruthy();
    } finally {
      await cleanup(timeout);
    }

    const server = await renderSelection({ api: createApiClient(normalizedError("server")) });
    try {
      expect(await server.view.findByText("Server error. Please try again later.")).toBeTruthy();
    } finally {
      await cleanup(server);
    }

    const malformed = await renderSelection({ api: createApiClient({ customers: [{ id: "bad" }] }) });
    try {
      expect(await malformed.view.findByText("Malformed server response. Please try again.")).toBeTruthy();
    } finally {
      await cleanup(malformed);
    }

    const deniedApi = createApiClient();
    const denied = await renderSelection({ api: deniedApi, session: customerSession(deniedApi) });
    try {
      expect(denied.view.getByText("Customer selection unavailable")).toBeTruthy();
      expect(deniedApi.requestMock).not.toHaveBeenCalled();
    } finally {
      await cleanup(denied);
    }
  });
});
