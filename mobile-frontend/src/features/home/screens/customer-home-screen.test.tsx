import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, waitFor, type RenderResult } from "@testing-library/react-native";
import type React from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ConnectivityProvider } from "@/app/providers";
import { useSession, type SessionContextValue } from "@/app/session";
import type { ApiClient, NormalizedError } from "@/shared/api";
import { ThemeProvider } from "@/shared/theme";

import { HomeScreen, chunkCategories } from "./home-screen";

jest.mock("@/app/session", () => {
  const actual = jest.requireActual("@/app/session");
  return { ...actual, useSession: jest.fn() };
});

const mockedUseSession = useSession as jest.MockedFunction<typeof useSession>;

type EndpointPayloads = Record<string, unknown | Promise<unknown>>;
type TestApiClient = ApiClient & {
  requestMock: jest.Mock<Promise<{ success: true; message: string; data: unknown }>, [config: { url: string }, schema: { parse(value: unknown): unknown }]>;
};
type HomeActions = {
  onOpenNotifications: jest.Mock;
  onOpenProducts: jest.Mock;
  onOpenOrders: jest.Mock;
};
type RenderCustomerHomeResult = {
  view: RenderResult;
  actions: HomeActions;
  api: TestApiClient;
  queryClient: QueryClient;
};
type RenderCustomerHomeOptions = {
  overrides?: EndpointPayloads;
  offline?: boolean;
};
type Deferred<T> = {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason: unknown) => void;
};

const customerProfile = {
  id: "customer-1",
  name: "Shree Ram",
  email: "customer@example.test",
  phone: "9876543210",
  role: "customer" as const,
  isActive: true,
  category: "C" as const,
};

type RawHomeProfileEnvelope = { user: typeof customerProfile };

const customerEndpointPayloads: EndpointPayloads = {
  "/auth/me": { user: customerProfile } satisfies RawHomeProfileEnvelope,
  "/banners": { banners: [{ _id: "banner-1", image: { url: "https://example.test/banner.png" }, displayOrder: 1 }] },
  "/categories": { categories: [{ _id: "cat-1", name: "Pipes", image: { url: "https://example.test/category.png" } }] },
  "/products": {
    products: [
      {
        _id: "product-1",
        name: "PVC Pipe",
        categoryId: { _id: "cat-1", name: "Pipes" },
        images: [{ url: "https://example.test/product.png" }],
        quantity: 12,
        availableQuantity: 12,
        effectivePrice: 120,
        customerCategory: "C",
        priceTier: "C",
      },
    ],
  },
  "/notifications/unread-count": { unreadCount: 2 },
};

const disposedRenders = new WeakSet<RenderCustomerHomeResult>();
const activeRenders: RenderCustomerHomeResult[] = [];

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((promiseResolve, promiseReject) => {
    resolve = promiseResolve;
    reject = promiseReject;
  });
  return { promise, resolve, reject };
}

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
    const payload = hasOverride ? overrides[config.url] : customerEndpointPayloads[config.url];
    const resolvedPayload = await payload;

    if (isNormalizedError(resolvedPayload)) throw resolvedPayload;
    if (resolvedPayload === undefined) throw new Error(`Missing test fixture for ${config.url}`);

    return { success: true as const, message: "ok", data: schema.parse(resolvedPayload) };
  });

  return {
    raw: {} as ApiClient["raw"],
    upload: jest.fn() as ApiClient["upload"],
    request: request as unknown as ApiClient["request"],
    requestMock: request,
  };
}

function createCustomerSessionMock(apiClient: ApiClient): SessionContextValue {
  return {
    state: { status: "AUTHENTICATED_CUSTOMER", user: customerProfile, isRefreshing: false },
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
        <ConnectivityProvider initialState={{ isConnected: !offline, isInternetReachable: !offline, isInternetReachableKnown: true, isOffline: offline, isLoading: false }}>
          <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
        </ConnectivityProvider>
      </SafeAreaProvider>
    </ThemeProvider>
  );
}

async function renderCustomerHome(options: RenderCustomerHomeOptions = {}): Promise<RenderCustomerHomeResult> {
  const api = createApiClient(options.overrides);
  const queryClient = createTestQueryClient();
  mockedUseSession.mockReturnValue(createCustomerSessionMock(api));
  const actions: HomeActions = { onOpenNotifications: jest.fn(), onOpenProducts: jest.fn(), onOpenOrders: jest.fn() };
  const view = await render(
    <TestProviders offline={options.offline} queryClient={queryClient}>
      <HomeScreen {...actions} />
    </TestProviders>,
  );
  const result = { view, actions, api, queryClient };
  activeRenders.push(result);
  return result;
}

async function disposeHomeRender(result: RenderCustomerHomeResult): Promise<void> {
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

describe("Customer Home", () => {
  it("renders the compact customer Home layout and customer pricing", async () => {
    const { view } = await renderCustomerHome();

    expect(await view.findByText("Shree Ram")).toBeTruthy();
    expect(view.getByText("Customer")).toBeTruthy();
    expect(view.queryByText("Category A Price")).toBeNull();
    expect(view.queryByText("Category B Price")).toBeNull();
    expect(view.queryByText("Category C Price")).toBeNull();
    expect(view.getByText("Search products...")).toBeTruthy();
    expect(await view.findByTestId("home-banner-card")).toBeTruthy();
    expect(view.getByText("Categories")).toBeTruthy();
    expect(view.getByTestId("category-page")).toBeTruthy();
    expect(view.getAllByText("Pipes").length).toBeGreaterThanOrEqual(1);
    expect(view.getByText("Featured products")).toBeTruthy();
    expect(view.getByText("PVC Pipe")).toBeTruthy();
    expect(view.getByText("Your Price")).toBeTruthy();
    expect(view.getByText("INR 120.00")).toBeTruthy();
    expect(view.queryByText("Offers")).toBeNull();
    expect(view.queryByText("See all products")).toBeNull();
    expect(view.queryByText("Hardware")).toBeNull();
    expect(view.queryByText("Salesperson Mode")).toBeNull();
  });

  it("uses only a compact ending gap above the bottom tab bar", async () => {
    const { view } = await renderCustomerHome();

    expect(await view.findByTestId("customer-home-screen")).toBeTruthy();
    expect(await view.findByTestId("home-products-list")).toBeTruthy();
    expect(view.getByTestId("home-scroll").props.contentContainerStyle).toEqual(expect.objectContaining({ paddingBottom: 16 }));
    expect(view.getByTestId("home-products-list").props.style).not.toEqual(expect.objectContaining({ flex: 1, minHeight: expect.any(Number) }));
  });
  it("shows a safe customer price fallback without using tier prices", async () => {
    const { view } = await renderCustomerHome({
      overrides: {
        "/products": {
          products: [{ _id: "product-missing-effective-price", name: "Valve", categoryId: { _id: "cat-1", name: "Pipes" }, images: [], quantity: 8, availableQuantity: 8, priceA: 999, priceB: 888, priceC: 777, basePrice: 666 }],
        },
      },
    });

    expect(await view.findByText("Valve")).toBeTruthy();
    expect(view.getByText("Your Price")).toBeTruthy();
    expect(view.getByText("Price on request")).toBeTruthy();
    expect(view.queryByText("INR 999.00")).toBeNull();
    expect(view.queryByText("INR 666.00")).toBeNull();
  });

  it("preserves search, category, product and notification navigation", async () => {
    const { view, actions } = await renderCustomerHome();
    await view.findByText("Shree Ram");

    await fireEvent.press(view.getByLabelText("Search products"));
    await fireEvent.press(view.getByLabelText("Open Pipes products"));
    await fireEvent.press(view.getByLabelText("View products"));
    await fireEvent.press(view.getByLabelText("Open notifications, 2 unread"));

    expect(actions.onOpenProducts).toHaveBeenCalledTimes(3);
    expect(actions.onOpenProducts.mock.calls[0][0]).toEqual(expect.objectContaining({ focusSearchToken: expect.any(Number) }));
    expect(actions.onOpenProducts.mock.calls[1][0]).toEqual({ categoryId: "cat-1" });
    expect(actions.onOpenNotifications).toHaveBeenCalledTimes(1);
    expect(actions.onOpenOrders).not.toHaveBeenCalled();
  });

  it("renders unread notification badge labels and caps large counts", async () => {
    const { view } = await renderCustomerHome({ overrides: { "/notifications/unread-count": { unreadCount: 100 } } });

    expect(await view.findByLabelText("Open notifications, 99+ unread")).toBeTruthy();
    expect(view.getByLabelText("Unread notifications 99+")).toBeTruthy();
  });

  it("hides the unread notification badge when the customer has no unread notifications", async () => {
    const { view } = await renderCustomerHome({ overrides: { "/notifications/unread-count": { unreadCount: 0 } } });
    await view.findByText("Shree Ram");

    expect(view.getByLabelText("Open notifications")).toBeTruthy();
    expect(view.queryByLabelText(/Unread notifications/)).toBeNull();
  });

  it("renders Home from session identity without waiting for a profile request", async () => {
    const profileRequest = deferred<RawHomeProfileEnvelope>();
    const { view, api } = await renderCustomerHome({ overrides: { "/auth/me": profileRequest.promise } });

    expect(await view.findByText("Shree Ram")).toBeTruthy();
    expect(view.queryByText("Loading Home")).toBeNull();
    expect(api.requestMock.mock.calls.map(([config]) => config.url)).not.toContain("/auth/me");

    await act(async () => {
      profileRequest.resolve({ user: customerProfile });
      await profileRequest.promise;
    });

    expect(await view.findByText("Shree Ram")).toBeTruthy();
  });

  it("renders compact empty Home section states without a recent-orders spacer", async () => {
    const { view } = await renderCustomerHome({ overrides: { "/banners": { banners: [] }, "/categories": { categories: [] }, "/products": { products: [] } } });

    expect(await view.findByText("New offers will appear here")).toBeTruthy();
    expect(view.getByText("No categories yet")).toBeTruthy();
    expect(view.getByText("No products yet")).toBeTruthy();
    expect(view.queryByText("No recent orders")).toBeNull();
    expect(view.queryByText("Loading Home")).toBeNull();
  });

  it("shows offline state without requiring a profile request", async () => {
    const offline = await renderCustomerHome({ offline: true });
    expect(await offline.view.findByText("Offline. Showing saved Home data if available.")).toBeTruthy();
    expect(offline.api.requestMock.mock.calls.map(([config]) => config.url)).not.toContain("/auth/me");
    await disposeHomeRender(offline);
  });

  it("keeps successful sections when an optional section fails", async () => {
    const { view } = await renderCustomerHome({ overrides: { "/products": normalizedError("server") } });

    expect(await view.findByText("Pipes")).toBeTruthy();
    expect(view.getAllByText("Pipes").length).toBeGreaterThanOrEqual(1);
    expect(view.getByText("Products unavailable")).toBeTruthy();
    expect(view.getByText("Server error. Please try again later.")).toBeTruthy();
  });

  it("pull-to-refresh refetches only rendered Home section queries", async () => {
    const { view, api } = await renderCustomerHome();
    await view.findByText("Shree Ram");
    const before = api.requestMock.mock.calls.length;

    await act(async () => {
      await view.getByTestId("home-scroll").props.refreshControl.props.onRefresh();
    });

    await waitFor(() => expect(api.requestMock.mock.calls.length).toBeGreaterThan(before));
    expect(api.requestMock.mock.calls.map(([config]) => config.url)).toEqual(expect.arrayContaining(["/banners", "/categories", "/products", "/notifications/unread-count"]));
    expect(api.requestMock.mock.calls.map(([config]) => config.url)).not.toContain("/auth/me");
    expect(api.requestMock.mock.calls.map(([config]) => config.url)).not.toContain("/orders/my-orders");
  });

  it("divides categories into pages of at most nine", () => {
    const categories = Array.from({ length: 10 }, (_, index) => ({ _id: `cat-${index}`, name: `Category ${index}`, image: {} }));

    const pages = chunkCategories(categories);

    expect(pages).toHaveLength(2);
    expect(pages[0]).toHaveLength(9);
    expect(pages[1]).toHaveLength(1);
  });
});
