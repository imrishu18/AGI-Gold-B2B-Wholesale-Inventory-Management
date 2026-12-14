import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, waitFor, type RenderResult } from "@testing-library/react-native";
import type React from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ConnectivityProvider } from "@/app/providers";
import { useSession, type SessionContextValue } from "@/app/session";
import type { ApiClient, NormalizedError } from "@/shared/api";
import { ThemeProvider } from "@/shared/theme";

import { HomeScreen } from "./home-screen";

jest.mock("@/app/session", () => {
  const actual = jest.requireActual("@/app/session");
  return { ...actual, useSession: jest.fn() };
});

const mockedUseSession = useSession as jest.MockedFunction<typeof useSession>;

type EndpointPayloads = Record<string, unknown>;
type TestApiClient = ApiClient & {
  requestMock: jest.Mock<Promise<{ success: true; message: string; data: unknown }>, [config: { url: string }, schema: { parse(value: unknown): unknown }]>;
};
type HomeActions = {
  onOpenNotifications: jest.Mock;
  onOpenProducts: jest.Mock;
  onOpenOrders: jest.Mock;
};
type RenderSalespersonHomeResult = {
  view: RenderResult;
  actions: HomeActions;
  api: TestApiClient;
  queryClient: QueryClient;
};
type RenderSalespersonHomeOptions = {
  overrides?: EndpointPayloads;
  offline?: boolean;
};

const disposedRenders = new WeakSet<RenderSalespersonHomeResult>();
const activeRenders: RenderSalespersonHomeResult[] = [];

const salespersonProfile = {
  id: "sales-1",
  name: "Anil Sales",
  email: "sales@example.test",
  phone: "9876543211",
  role: "salesperson" as const,
  status: "active" as const,
  isActive: true,
};

const salespersonEndpointPayloads: EndpointPayloads = {
  "/auth/me": { user: salespersonProfile },
  "/banners": { banners: [{ _id: "banner-1", image: { url: "https://example.test/banner.png" }, displayOrder: 1 }] },
  "/categories": { categories: [{ _id: "cat-1", name: "Tools", image: { url: "https://example.test/category.png" } }] },
  "/products": {
    products: [
      {
        _id: "product-1",
        name: "Hammer",
        categoryId: { _id: "cat-1", name: "Tools" },
        images: [{ url: "https://example.test/product.png" }],
        quantity: 7,
        availableQuantity: 7,
        priceA: 200,
        priceB: 190,
        priceC: 180,
      },
    ],
  },
  "/orders/my-orders": { orders: [{ id: "order-1", orderId: "SO-1", productSummary: "Hammer", totalAmount: 200, orderStatus: "confirmed", placedBy: "salesperson" }] },
};

function normalizedError(kind: NormalizedError["kind"]): NormalizedError {
  return { kind, message: "Request failed", fieldErrors: [], retryable: false };
}

function isNormalizedError(value: unknown): value is NormalizedError {
  return typeof value === "object" && value !== null && "kind" in value && "message" in value;
}

function createTestQueryClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
}

function createApiClient(overrides: EndpointPayloads = {}): TestApiClient {
  const request: TestApiClient["requestMock"] = jest.fn(async (config, schema) => {
    const hasOverride = Object.prototype.hasOwnProperty.call(overrides, config.url);
    const payload = hasOverride ? overrides[config.url] : salespersonEndpointPayloads[config.url];

    if (isNormalizedError(payload)) throw payload;
    if (payload === undefined) throw new Error(`Missing test fixture for ${config.url}`);

    return { success: true as const, message: "ok", data: schema.parse(payload) };
  });

  return {
    raw: {} as ApiClient["raw"],
    upload: jest.fn() as ApiClient["upload"],
    request: request as unknown as ApiClient["request"],
    requestMock: request,
  };
}

function createSalespersonSessionMock(apiClient: ApiClient): SessionContextValue {
  return {
    state: { status: "AUTHENTICATED_SALESPERSON_ACTIVE", user: salespersonProfile, isRefreshing: false },
    apiClient,
    logout: jest.fn(async () => undefined),
    refreshAccessToken: jest.fn(async () => "access-token"),
    establishSession: jest.fn(async () => undefined),
    enterSalespersonPending: jest.fn(async () => undefined),
    enterSalespersonBlocked: jest.fn(async () => undefined),
    getAccessToken: jest.fn(() => "access-token"),
  };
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

async function renderSalespersonHome(options: RenderSalespersonHomeOptions = {}): Promise<RenderSalespersonHomeResult> {
  const api = createApiClient(options.overrides);
  const queryClient = createTestQueryClient();
  mockedUseSession.mockReturnValue(createSalespersonSessionMock(api));
  const actions: HomeActions = {
    onOpenNotifications: jest.fn(),
    onOpenProducts: jest.fn(),
    onOpenOrders: jest.fn(),
  };
  const view = await render(
    <TestProviders offline={options.offline} queryClient={queryClient}>
      <HomeScreen {...actions} />
    </TestProviders>,
  );
  const result = { view, actions, api, queryClient };
  activeRenders.push(result);
  return result;
}

async function disposeHomeRender(result: RenderSalespersonHomeResult): Promise<void> {
  if (disposedRenders.has(result)) return;
  disposedRenders.add(result);
  await waitFor(() => expect(result.queryClient.isFetching()).toBe(0));
  await result.view.unmount();
  result.queryClient.clear();
}

afterEach(async () => {
  await Promise.all(activeRenders.map((result) => disposeHomeRender(result)));
  activeRenders.length = 0;
  jest.clearAllMocks();
});

describe("Salesperson Home", () => {
  it("renders active salesperson identity, catalog pricing and no unsupported analytics", async () => {
    const { view } = await renderSalespersonHome();

    expect(await view.findByText("Anil Sales")).toBeTruthy();
    expect(view.getByText("Salesperson Mode")).toBeTruthy();
    expect(view.getByText("Catalog Price")).toBeTruthy();
    expect(view.getByText("Customer-specific preview pricing is not available from the current backend contract.")).toBeTruthy();
    expect(view.queryByText("Your Price")).toBeNull();
    expect(view.queryByLabelText("Open notifications")).toBeNull();
    expect(view.queryByText("Revenue")).toBeNull();
    expect(view.queryByText("Targets")).toBeNull();
    expect(view.queryByText("Commission")).toBeNull();
  });


  it("does not call customer-only notifications or redundant profile endpoints", async () => {
    const { view, api } = await renderSalespersonHome();
    await view.findByText("Anil Sales");

    expect(api.requestMock.mock.calls.map(([config]) => config.url)).not.toContain("/notifications/unread-count");
    expect(api.requestMock.mock.calls.map(([config]) => config.url)).not.toContain("/auth/me");
  });

  it("shows offline and optional partial-failure states", async () => {
    const offline = await renderSalespersonHome({ offline: true });
    expect(await offline.view.findByText("Offline. Showing saved Home data if available.")).toBeTruthy();
    await disposeHomeRender(offline);

    const partial = await renderSalespersonHome({ overrides: { "/products": normalizedError("network") } });
    expect(await partial.view.findByText("Tools")).toBeTruthy();
    expect(partial.view.getAllByText("Tools").length).toBeGreaterThanOrEqual(1);
    expect(partial.view.getByText("Products unavailable")).toBeTruthy();
  });

  it("navigates through typed placeholder actions", async () => {
    const { view, actions } = await renderSalespersonHome();
    await view.findByText("Anil Sales");

    await fireEvent.press(view.getByLabelText("Search products"));
    await fireEvent.press(view.getByLabelText("Open Tools products"));
    await fireEvent.press(view.getByLabelText("View products"));

    expect(actions.onOpenProducts).toHaveBeenCalledTimes(3);
    expect(actions.onOpenProducts.mock.calls[0][0]).toEqual(expect.objectContaining({ focusSearchToken: expect.any(Number) }));
    expect(actions.onOpenProducts.mock.calls[1][0]).toEqual({ categoryId: "cat-1" });
    expect(actions.onOpenOrders).not.toHaveBeenCalled();
  });
});
