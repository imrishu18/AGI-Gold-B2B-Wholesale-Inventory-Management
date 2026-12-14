import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, waitFor, within } from "@testing-library/react-native";
import type React from "react";

import type { SessionContextValue } from "@/app/session";
import type { ApiClient, ApiMeta } from "@/shared/api";
import { renderWithProviders } from "@/test/helpers/render";

import type { ProductListItem } from "../api/products-api";
import { buildAdvancedProductFilters, hasInvalidAdvancedPriceRange, parseOptionalNonNegativeNumber, ProductListScreen } from "./product-list-screen";

jest.mock("@/app/session", () => ({
  useSession: () => mockSession,
}));

let mockSession: SessionContextValue;

type RequestConfig = { method?: string; url: string; data?: unknown; params?: { page?: number; limit?: number; search?: string; categoryId?: string; minPrice?: number; maxPrice?: number; minQuantity?: number; lowStock?: string } };
type TestApiClient = ApiClient & {
  requestMock: jest.Mock<Promise<{ success: true; message: string; data: unknown; meta?: ApiMeta }>, [RequestConfig, { parse(value: unknown): unknown }]>;
};

type Deferred<T> = {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason: unknown) => void;
};

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((promiseResolve, promiseReject) => {
    resolve = promiseResolve;
    reject = promiseReject;
  });
  return { promise, resolve, reject };
}

const categories = [
  { _id: "category-1", name: "Pipes", image: { url: "https://example.test/pipes.png" } },
  { _id: "category-2", name: "Tools", image: { url: "https://example.test/tools.png" } },
];

const products = [
  {
    _id: "product-1",
    name: "PVC Pipe",
    description: "pipe fitting",
    categoryId: { _id: "category-1", name: "Pipes" },
    images: [{ url: "https://example.test/pipe.png" }],
    quantity: 100,
    availableQuantity: 6,
    effectivePrice: 91,
    customerCategory: "B" as const,
  },
  {
    _id: "product-2",
    name: "Hammer",
    description: "hand tool",
    categoryId: { _id: "category-2", name: "Tools" },
    images: [],
    quantity: 30,
    availableQuantity: 30,
    priceA: 120,
  },
  {
    _id: "product-3",
    name: "Wrench",
    description: "spanner tool",
    categoryId: { _id: "category-2", name: "Tools" },
    images: [],
    quantity: 100,
    availableQuantity: 0,
    effectivePrice: 40,
  },
  {
    _id: "product-4",
    name: "Plastic Elbow",
    description: "plast plumbing connector",
    categoryId: { _id: "category-1", name: "Pipes" },
    images: [],
    quantity: 25,
    availableQuantity: 25,
    priceA: 44,
  },
  {
    _id: "product-5",
    name: "yt",
    description: "unrelated item",
    categoryId: { _id: "category-2", name: "Tools" },
    images: [],
    quantity: 10,
    availableQuantity: 10,
    priceA: 10,
  },
  {
    _id: "product-6",
    name: "Cement Bag",
    description: "cement mix",
    categoryId: { _id: "category-1", name: "Pipes" },
    images: [],
    quantity: 80,
    availableQuantity: 80,
    priceA: 310,
  },
];

function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false, gcTime: Infinity },
    },
  });
}

type TestCartItem = {
  productId: string | { _id?: string; id?: string };
  name: string;
  quantity: number;
  price?: number;
  subtotal?: number;
  availableQuantity?: number;
};

type ApiOptions = {
  failProducts?: boolean;
  malformed?: boolean;
  initialCartItems?: TestCartItem[];
  mutationDelay?: Promise<void>;
  productCatalog?: ProductListItem[];
  failNextMutationProductId?: string;
  disableServerFiltering?: boolean;
};

function normalizeProductId(productId: TestCartItem["productId"]): string {
  return typeof productId === "string" ? productId : productId._id ?? productId.id ?? "";
}

function cartPayload(items: TestCartItem[] = []) {
  const normalizedItems = items.map((item) => ({
    productId: item.productId,
    name: item.name,
    image: null,
    quantity: item.quantity,
    price: item.price ?? 91,
    subtotal: item.subtotal ?? item.quantity * (item.price ?? 91),
    availableQuantity: item.availableQuantity ?? item.quantity,
  }));
  return {
    cart: {
      id: "cart-1",
      userId: "customer-1",
      userType: "customer",
      items: normalizedItems,
      totalQuantity: normalizedItems.reduce((total, item) => total + item.quantity, 0),
      totalAmount: normalizedItems.reduce((total, item) => total + item.subtotal, 0),
    },
  };
}

function productMatchesSearch(product: ProductListItem, search: string): boolean {
  const normalizedSearch = search.trim().toLowerCase();
  if (!normalizedSearch) return true;
  return product.name.toLowerCase().includes(normalizedSearch) || (product.description ?? "").toLowerCase().includes(normalizedSearch);
}

function productMatchesCategory(product: ProductListItem, categoryId?: string): boolean {
  if (!categoryId) return true;
  return typeof product.categoryId === "object" && product.categoryId._id === categoryId;
}

function createApiClient(options: ApiOptions = {}): TestApiClient {
  let cartItems = [...(options.initialCartItems ?? [])];
  let failNextMutationProductId = options.failNextMutationProductId;
  const productCatalog = options.productCatalog ?? products;
  const request: TestApiClient["requestMock"] = jest.fn(async (config, schema) => {
    if (config.url === "/categories") {
      return { success: true as const, message: "ok", data: schema.parse({ categories }) };
    }
    if (config.url === "/products") {
      if (options.failProducts) throw { kind: "server", message: "Server error. Please try again later.", fieldErrors: [], retryable: true };
      if (options.malformed) return { success: true as const, message: "ok", data: schema.parse({ products: [{ _id: "bad" }] }), meta: { page: 1, limit: 20, total: 1, totalPages: 1 } };
      const page = config.params?.page ?? 1;
      const limit = config.params?.limit ?? 20;
      const filteredProducts = options.disableServerFiltering
        ? productCatalog
        : productCatalog.filter((product) => productMatchesSearch(product, config.params?.search ?? "") && productMatchesCategory(product, config.params?.categoryId));
      const start = (page - 1) * limit;
      const pageProducts = filteredProducts.slice(start, start + limit);
      return {
        success: true as const,
        message: "ok",
        data: schema.parse({ products: pageProducts }),
        meta: { page, limit, total: filteredProducts.length, totalPages: Math.ceil(filteredProducts.length / limit) || 0 },
      };
    }
    if (config.url === "/cart" && config.method === "GET") {
      return { success: true as const, message: "ok", data: schema.parse(cartPayload(cartItems)) };
    }
    if (options.mutationDelay && config.method !== "GET") await options.mutationDelay;
    if (failNextMutationProductId && config.method !== "GET") {
      const data = config.data as { productId?: string } | undefined;
      const productId = data?.productId ?? config.url?.replace("/cart/items/", "");
      if (productId === failNextMutationProductId) {
        failNextMutationProductId = undefined;
        throw { kind: "server", message: "Server error. Please try again later.", fieldErrors: [], retryable: true };
      }
    }
    if (config.url === "/cart/items" && config.method === "POST") {
      const data = config.data as { productId: string; quantity: number };
      const product = productCatalog.find((catalogProduct) => catalogProduct._id === data.productId);
      cartItems = [{ productId: data.productId, name: product?.name ?? "Product", quantity: data.quantity, price: product?.effectivePrice ?? product?.priceA ?? 91, availableQuantity: product?.availableQuantity ?? data.quantity }, ...cartItems];
      return { success: true as const, message: "ok", data: schema.parse(cartPayload(cartItems)) };
    }
    if (config.url?.startsWith("/cart/items/") && config.method === "PUT") {
      const productId = config.url.replace("/cart/items/", "");
      const data = config.data as { quantity: number };
      cartItems = cartItems.map((item) => normalizeProductId(item.productId) === productId ? { ...item, productId, quantity: data.quantity } : item);
      return { success: true as const, message: "ok", data: schema.parse(cartPayload(cartItems)) };
    }
    if (config.url?.startsWith("/cart/items/") && config.method === "DELETE") {
      const productId = config.url.replace("/cart/items/", "");
      cartItems = cartItems.filter((item) => normalizeProductId(item.productId) !== productId);
      return { success: true as const, message: "ok", data: schema.parse(cartPayload(cartItems)) };
    }
    throw new Error(`Unexpected URL ${config.url}`);
  });

  return {
    raw: {} as ApiClient["raw"],
    upload: jest.fn() as ApiClient["upload"],
    request: request as unknown as ApiClient["request"],
    requestMock: request,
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

async function renderProducts(options: { role?: "customer" | "salesperson"; api?: TestApiClient; offline?: boolean; selectedCustomerId?: string | null } = {}) {
  const api = options.api ?? createApiClient();
  setSession(options.role ?? "customer", api);
  const queryClient = createQueryClient();
  const actions = { onOpenProduct: jest.fn() };
  const view = await renderWithProviders(
    <QueryClientProvider client={queryClient}>
      <ProductListScreen selectedCustomerId={options.selectedCustomerId ?? null} onOpenProduct={actions.onOpenProduct} />
    </QueryClientProvider>,
    options.offline
      ? { connectivity: { isConnected: false, isInternetReachable: false, isInternetReachableKnown: true, isOffline: true, isLoading: false } }
      : undefined,
  );
  return { view, actions, api, queryClient };
}

async function cleanupProducts(screen: Awaited<ReturnType<typeof renderProducts>>) {
  await screen.view.unmount();
  await screen.queryClient.cancelQueries();
  screen.queryClient.clear();
}

afterEach(() => {
  jest.useRealTimers();
});

describe("ProductListScreen", () => {
  it("renders customer products with Your Price, category filters, image fallback, and typed detail navigation", async () => {
    const screen = await renderProducts({ role: "customer" });

    expect(await screen.view.findByTestId("customer-products-screen")).toBeTruthy();
    const cards = screen.view.getAllByTestId("product-card");
    expect(within(cards[0]!).getByText("PVC Pipe")).toBeTruthy();
    expect(screen.view.getAllByText("Your Price").length).toBeGreaterThan(0);
    expect(screen.view.getByText("INR 91.00")).toBeTruthy();
    expect(screen.view.queryByText("INR 120.00")).toBeNull();
    expect(screen.view.getByText("6 available")).toBeTruthy();
    expect(screen.view.getByText("Out of stock")).toBeTruthy();
    expect(screen.view.queryByText("100 available")).toBeNull();
    expect(screen.view.getAllByText("Price unavailable").length).toBeGreaterThan(0);
    expect(screen.view.getAllByText("H").length).toBeGreaterThan(0);

    await act(async () => {
      fireEvent.press(screen.view.getByLabelText("Open PVC Pipe"));
    });
    expect(screen.actions.onOpenProduct).toHaveBeenCalledWith("product-1");
    await screen.view.unmount();
    screen.queryClient.clear();
  });

  it("adds a product through the existing cart-items mutation from the listing card", async () => {
    const screen = await renderProducts({ role: "customer" });

    try {
      await screen.view.findByText("PVC Pipe");

      await act(async () => {
        fireEvent.press(screen.view.getByLabelText("Add PVC Pipe to cart"));
      });

      await waitFor(() => expect(screen.api.requestMock.mock.calls.some(([config]) => config.url === "/cart/items" && config.method === "POST" && JSON.stringify(config.data) === JSON.stringify({ productId: "product-1", quantity: 1 }))).toBe(true));
      await waitFor(() => {
        expect(screen.queryClient.isMutating()).toBe(0);
      });
    } finally {
      jest.useRealTimers();
      await cleanupProducts(screen);
    }
  });

  it("shows real cart quantity and updates existing cart items without adding duplicates", async () => {
    const screen = await renderProducts({ role: "customer", api: createApiClient({ initialCartItems: [{ productId: "product-1", name: "PVC Pipe", quantity: 2, availableQuantity: 6 }] }) });

    try {
      expect(await screen.view.findByLabelText("PVC Pipe quantity 2")).toBeTruthy();
      expect(screen.view.queryByLabelText("Add PVC Pipe to cart")).toBeNull();

      await act(async () => {
        fireEvent.press(screen.view.getByLabelText("Increase PVC Pipe quantity"));
      });

      await waitFor(() => expect(screen.api.requestMock.mock.calls.some(([config]) => config.method === "PUT" && config.url === "/cart/items/product-1" && JSON.stringify(config.data) === JSON.stringify({ quantity: 3 }))).toBe(true));
      expect(screen.api.requestMock.mock.calls.some(([config]) => config.method === "POST" && config.url === "/cart/items")).toBe(false);
    } finally {
      jest.useRealTimers();
      await cleanupProducts(screen);
    }
  });

  it("decrements existing cart items and removes quantity-one items", async () => {
    const quantityTwo = await renderProducts({ role: "customer", api: createApiClient({ initialCartItems: [{ productId: "product-1", name: "PVC Pipe", quantity: 2, availableQuantity: 6 }] }) });
    try {
      expect(await quantityTwo.view.findByLabelText("PVC Pipe quantity 2")).toBeTruthy();
      await act(async () => {
        fireEvent.press(quantityTwo.view.getByLabelText("Decrease PVC Pipe quantity"));
      });
      await waitFor(() => expect(quantityTwo.api.requestMock.mock.calls.some(([config]) => config.method === "PUT" && config.url === "/cart/items/product-1" && JSON.stringify(config.data) === JSON.stringify({ quantity: 1 }))).toBe(true));
    } finally {
      await cleanupProducts(quantityTwo);
    }

    const quantityOne = await renderProducts({ role: "customer", api: createApiClient({ initialCartItems: [{ productId: "product-1", name: "PVC Pipe", quantity: 1, availableQuantity: 6 }] }) });
    try {
      expect(await quantityOne.view.findByLabelText("PVC Pipe quantity 1")).toBeTruthy();
      await act(async () => {
        fireEvent.press(quantityOne.view.getByLabelText("Decrease PVC Pipe quantity"));
      });
      await waitFor(() => expect(quantityOne.api.requestMock.mock.calls.some(([config]) => config.method === "DELETE" && config.url === "/cart/items/product-1")).toBe(true));
      expect(await quantityOne.view.findByLabelText("Add PVC Pipe to cart")).toBeTruthy();
    } finally {
      await cleanupProducts(quantityOne);
    }
  });

  it("keeps pending cart state scoped to one product and prevents duplicate taps", async () => {
    const pending = deferred<void>();
    const screen = await renderProducts({ role: "customer", api: createApiClient({ mutationDelay: pending.promise }) });

    try {
      await screen.view.findByText("PVC Pipe");
      await act(async () => {
        fireEvent.press(screen.view.getByLabelText("Add PVC Pipe to cart"));
        fireEvent.press(screen.view.getByLabelText("Add PVC Pipe to cart"));
      });

      expect(screen.api.requestMock.mock.calls.filter(([config]) => config.method === "POST" && config.url === "/cart/items" && JSON.stringify(config.data) === JSON.stringify({ productId: "product-1", quantity: 1 }))).toHaveLength(1);
      await waitFor(() => expect(screen.view.getByLabelText("Add PVC Pipe to cart").props.accessibilityState.disabled).toBe(true));
      expect(screen.view.getByLabelText("Add Hammer to cart").props.accessibilityState.disabled).toBe(false);
      await act(async () => {
        fireEvent.press(screen.view.getByLabelText("Add Hammer to cart"));
      });
      expect(screen.api.requestMock.mock.calls.filter(([config]) => config.method === "POST" && config.url === "/cart/items" && JSON.stringify(config.data) === JSON.stringify({ productId: "product-2", quantity: 1 }))).toHaveLength(1);

      await act(async () => {
        pending.resolve(undefined);
        await pending.promise;
      });
      await waitFor(() => expect(screen.queryClient.isMutating()).toBe(0));
    } finally {
      pending.resolve(undefined);
      await cleanupProducts(screen);
    }
  });

  it("runs independent high-stock product quantity mutations without cross-product locks or stale totals", async () => {
    const highStockProducts = [
      { ...products[0]!, _id: "product-a", name: "Cement Ultra", quantity: 900, availableQuantity: 850, effectivePrice: 315 },
      { ...products[1]!, _id: "product-b", name: "Steel Coupler", quantity: 100, availableQuantity: 80, priceA: 45 },
      { ...products[2]!, _id: "product-c", name: "Brass Valve", quantity: 50, availableQuantity: 42, effectivePrice: 120 },
    ];
    const screen = await renderProducts({ role: "customer", api: createApiClient({ productCatalog: highStockProducts }) });

    try {
      expect(await screen.view.findByText("Cement Ultra")).toBeTruthy();

      await act(async () => { fireEvent.press(screen.view.getByLabelText("Add Cement Ultra to cart")); });
      await waitFor(() => expect(screen.view.getByLabelText("Cement Ultra quantity 1")).toBeTruthy());
      await act(async () => { fireEvent.press(screen.view.getByLabelText("Increase Cement Ultra quantity")); });
      await waitFor(() => expect(screen.view.getByLabelText("Cement Ultra quantity 2")).toBeTruthy());
      await act(async () => { fireEvent.press(screen.view.getByLabelText("Increase Cement Ultra quantity")); });
      await waitFor(() => expect(screen.view.getByLabelText("Cement Ultra quantity 3")).toBeTruthy());
      await act(async () => { fireEvent.press(screen.view.getByLabelText("Add Steel Coupler to cart")); });
      await waitFor(() => expect(screen.view.getByLabelText("Steel Coupler quantity 1")).toBeTruthy());
      await act(async () => { fireEvent.press(screen.view.getByLabelText("Increase Steel Coupler quantity")); });
      await waitFor(() => expect(screen.view.getByLabelText("Steel Coupler quantity 2")).toBeTruthy());
      await act(async () => { fireEvent.press(screen.view.getByLabelText("Increase Cement Ultra quantity")); });
      await waitFor(() => expect(screen.view.getByLabelText("Cement Ultra quantity 4")).toBeTruthy());

      expect(screen.api.requestMock.mock.calls.some(([config]) => config.method === "POST" && config.url === "/cart/items" && JSON.stringify(config.data) === JSON.stringify({ productId: "product-a", quantity: 1 }))).toBe(true);
      expect(screen.api.requestMock.mock.calls.some(([config]) => config.method === "PUT" && config.url === "/cart/items/product-a" && JSON.stringify(config.data) === JSON.stringify({ quantity: 2 }))).toBe(true);
      expect(screen.api.requestMock.mock.calls.some(([config]) => config.method === "PUT" && config.url === "/cart/items/product-a" && JSON.stringify(config.data) === JSON.stringify({ quantity: 3 }))).toBe(true);
      expect(screen.api.requestMock.mock.calls.some(([config]) => config.method === "POST" && config.url === "/cart/items" && JSON.stringify(config.data) === JSON.stringify({ productId: "product-b", quantity: 1 }))).toBe(true);
      expect(screen.api.requestMock.mock.calls.some(([config]) => config.method === "PUT" && config.url === "/cart/items/product-b" && JSON.stringify(config.data) === JSON.stringify({ quantity: 2 }))).toBe(true);
      expect(screen.api.requestMock.mock.calls.some(([config]) => config.method === "PUT" && config.url === "/cart/items/product-a" && JSON.stringify(config.data) === JSON.stringify({ quantity: 4 }))).toBe(true);
      expect(screen.queryClient.getQueryData(["cart", "customer", "customer-1"])).toMatchObject({ totalQuantity: 6 });
    } finally {
      await cleanupProducts(screen);
    }
  });

  it("unlocks a failed product quantity mutation so it can be retried", async () => {
    const screen = await renderProducts({
      role: "customer",
      api: createApiClient({
        failNextMutationProductId: "product-1",
        initialCartItems: [{ productId: "product-1", name: "PVC Pipe", quantity: 1, availableQuantity: 6 }],
      }),
    });

    try {
      expect(await screen.view.findByLabelText("PVC Pipe quantity 1")).toBeTruthy();
      await act(async () => { fireEvent.press(screen.view.getByLabelText("Increase PVC Pipe quantity")); });
      expect(await screen.view.findByText("Server error. Please try again later.")).toBeTruthy();
      await waitFor(() => expect(screen.view.getByLabelText("Increase PVC Pipe quantity").props.accessibilityState.disabled).toBe(false));

      await act(async () => { fireEvent.press(screen.view.getByLabelText("Increase PVC Pipe quantity")); });
      await waitFor(() => expect(screen.api.requestMock.mock.calls.filter(([config]) => config.method === "PUT" && config.url === "/cart/items/product-1" && JSON.stringify(config.data) === JSON.stringify({ quantity: 2 }))).toHaveLength(2));
      await waitFor(() => expect(screen.view.getByLabelText("PVC Pipe quantity 2")).toBeTruthy());
    } finally {
      await cleanupProducts(screen);
    }
  });

  it("does not add out-of-stock products or navigate from quantity controls", async () => {
    const screen = await renderProducts({ role: "customer", api: createApiClient({ initialCartItems: [{ productId: { _id: "product-1" }, name: "PVC Pipe", quantity: 6, availableQuantity: 6 }] }) });

    try {
      expect(await screen.view.findByLabelText("PVC Pipe quantity 6")).toBeTruthy();
      await act(async () => {
        fireEvent.press(screen.view.getByLabelText("Increase PVC Pipe quantity"));
      });
      expect(screen.actions.onOpenProduct).not.toHaveBeenCalled();
      expect(screen.api.requestMock.mock.calls.some(([config]) => config.method === "PUT" && JSON.stringify(config.data) === JSON.stringify({ quantity: 7 }))).toBe(false);

      const before = screen.api.requestMock.mock.calls.length;
      expect(screen.view.getByLabelText("Add Wrench to cart").props.accessibilityState.disabled).toBe(true);
      await act(async () => {
        fireEvent.press(screen.view.getByLabelText("Add Wrench to cart"));
      });
      expect(screen.api.requestMock.mock.calls.length).toBe(before);
      expect(screen.api.requestMock.mock.calls.some(([config]) => config.method === "POST" && JSON.stringify(config.data) === JSON.stringify({ productId: "product-3", quantity: 1 }))).toBe(false);
    } finally {
      jest.useRealTimers();
      await cleanupProducts(screen);
    }
  });
  it("converts advanced filter values without opening the modal", () => {
    expect(parseOptionalNonNegativeNumber("")).toBeNull();
    expect(parseOptionalNonNegativeNumber(" 50 ")).toBe(50);
    expect(parseOptionalNonNegativeNumber("bad")).toBeNull();
    expect(parseOptionalNonNegativeNumber("-1")).toBeNull();
  });

  it("validates invalid min and max advanced filter ranges", () => {
    expect(hasInvalidAdvancedPriceRange({ minPriceText: "150", maxPriceText: "50", inStockOnly: false, lowStockOnly: false })).toBe(true);
    expect(hasInvalidAdvancedPriceRange({ minPriceText: "50", maxPriceText: "150", inStockOnly: false, lowStockOnly: false })).toBe(false);
  });

  it("builds applied advanced Product query filters deterministically", () => {
    expect(buildAdvancedProductFilters({ minPriceText: "50", maxPriceText: "150", inStockOnly: true, lowStockOnly: true })).toEqual({
      minPrice: 50,
      maxPrice: 150,
      minQuantity: 1,
      lowStock: true,
    });
    expect(buildAdvancedProductFilters({ minPriceText: "150", maxPriceText: "50", inStockOnly: false, lowStockOnly: false })).toEqual({
      minPrice: null,
      maxPrice: null,
      minQuantity: null,
      lowStock: false,
    });
  });

  it("debounces search, clears immediately, and sends category filter", async () => {
    jest.useFakeTimers();
    const screen = await renderProducts({ role: "customer" });
    await screen.view.findByText("PVC Pipe");

    await act(async () => {
      fireEvent.changeText(screen.view.getByLabelText("Search products"), "pipe");
      await jest.advanceTimersByTimeAsync(300);
    });
    await waitFor(() => expect(screen.api.requestMock.mock.calls.some(([config]) => config.params?.search === "pipe")).toBe(true));

    await act(async () => {
      fireEvent.press(screen.view.getByLabelText("Pipes category filter"));
    });
    await waitFor(() => expect(screen.api.requestMock.mock.calls.some(([config]) => config.params?.categoryId === "category-1")).toBe(true));

    await act(async () => {
      fireEvent.press(screen.view.getByLabelText("Clear search"));
      await jest.advanceTimersByTimeAsync(0);
    });
    await waitFor(() => expect(screen.view.getByLabelText("Search products").props.value).toBe(""));
    await screen.view.unmount();
    screen.queryClient.clear();
  });

  it("renders salesperson catalog pricing without Your Price leakage", async () => {
    const screen = await renderProducts({ role: "salesperson" });

    expect(await screen.view.findByTestId("salesperson-products-screen")).toBeTruthy();
    expect(screen.view.getAllByText("Catalog Price").length).toBeGreaterThan(0);
    expect(screen.view.queryByText("Your Price")).toBeNull();
    expect(screen.view.getByText("Catalog prices are shown until customer-specific pricing is supported.")).toBeTruthy();
    await screen.view.unmount();
    screen.queryClient.clear();
  });

  it("keeps salesperson selected-customer product data isolated without fabricating final pricing", async () => {
    const screen = await renderProducts({ role: "salesperson", selectedCustomerId: "customer-b" });

    expect(await screen.view.findByTestId("salesperson-products-screen")).toBeTruthy();
    expect(screen.view.getAllByText("Catalog Price").length).toBeGreaterThan(0);
    expect(screen.view.queryByText("Your Price")).toBeNull();
    expect(screen.view.getByText("INR 120.00")).toBeTruthy();
    expect(screen.view.queryByText("INR 91.00")).toBeNull();
    expect(screen.view.getByText("Selected-customer pricing is not available from the current backend contract. Catalog prices are shown.")).toBeTruthy();
    expect(screen.api.requestMock.mock.calls.filter(([config]) => config.url === "/products").at(-1)![0].params).toEqual({ page: 1, limit: 20 });
    await cleanupProducts(screen);
  });

  it("salesperson search sends the debounced server query and hides unrelated stale rows", async () => {
    jest.useFakeTimers();
    const screen = await renderProducts({ role: "salesperson" });

    try {
      expect(await screen.view.findByText("yt")).toBeTruthy();

      await act(async () => {
        fireEvent.changeText(screen.view.getByLabelText("Search products"), "plast");
      });

      expect(screen.view.getByText("Searching products")).toBeTruthy();
      expect(screen.view.queryByText("yt")).toBeNull();

      await act(async () => {
        await jest.advanceTimersByTimeAsync(300);
      });

      await waitFor(() => expect(screen.api.requestMock.mock.calls.some(([config]) => config.url === "/products" && config.params?.search === "plast" && config.params?.page === 1)).toBe(true));
      expect(await screen.view.findByText("Plastic Elbow")).toBeTruthy();
      expect(screen.view.queryByText("yt")).toBeNull();
      expect(screen.view.getByText("1 products")).toBeTruthy();
    } finally {
      jest.useRealTimers();
      await cleanupProducts(screen);
    }
  });

  it("uses one final visible dataset and count when a search response is stale or unfiltered", async () => {
    jest.useFakeTimers();
    const screen = await renderProducts({ role: "salesperson", api: createApiClient({ disableServerFiltering: true }) });

    try {
      expect(await screen.view.findByText("yt")).toBeTruthy();
      expect(screen.view.getByText("6 products")).toBeTruthy();

      await act(async () => {
        fireEvent.changeText(screen.view.getByLabelText("Search products"), "plast");
        await jest.advanceTimersByTimeAsync(300);
      });

      await waitFor(() => expect(screen.api.requestMock.mock.calls.some(([config]) => config.url === "/products" && config.params?.search === "plast" && config.params?.page === 1)).toBe(true));
      expect(await screen.view.findByText("Plastic Elbow")).toBeTruthy();
      expect(screen.view.queryByText("yt")).toBeNull();
      expect(screen.view.queryByText("PVC Pipe")).toBeNull();
      expect(screen.view.getByText("1 products")).toBeTruthy();

      await act(async () => {
        fireEvent.press(screen.view.getByLabelText("Clear search"));
        await jest.advanceTimersByTimeAsync(0);
      });

      expect(await screen.view.findByText("yt")).toBeTruthy();
      expect(screen.view.getByText("6 products")).toBeTruthy();
    } finally {
      jest.useRealTimers();
      await cleanupProducts(screen);
    }
  });

  it("salesperson rapid typing only settles the latest debounced search", async () => {
    jest.useFakeTimers();
    const screen = await renderProducts({ role: "salesperson" });

    try {
      await screen.view.findByText("PVC Pipe");

      await act(async () => {
        for (const value of ["p", "pl", "pla", "plas", "plast"]) {
          fireEvent.changeText(screen.view.getByLabelText("Search products"), value);
          await jest.advanceTimersByTimeAsync(80);
        }
      });

      expect(screen.view.queryByText("PVC Pipe")).toBeNull();
      await act(async () => {
        await jest.advanceTimersByTimeAsync(300);
      });

      await waitFor(() => expect(screen.api.requestMock.mock.calls.some(([config]) => config.url === "/products" && config.params?.search === "plast")).toBe(true));
      expect(screen.api.requestMock.mock.calls.some(([config]) => config.url === "/products" && config.params?.search === "pla")).toBe(false);
      expect(await screen.view.findByText("Plastic Elbow")).toBeTruthy();
      expect(screen.view.queryByText("yt")).toBeNull();
    } finally {
      await cleanupProducts(screen);
    }
  });

  it("salesperson clear search restores the complete server catalogue", async () => {
    jest.useFakeTimers();
    const screen = await renderProducts({ role: "salesperson" });

    try {
      await screen.view.findByText("yt");
      await act(async () => {
        fireEvent.changeText(screen.view.getByLabelText("Search products"), "plast");
        await jest.advanceTimersByTimeAsync(300);
      });
      expect(await screen.view.findByText("Plastic Elbow")).toBeTruthy();
      expect(screen.view.queryByText("yt")).toBeNull();

      await act(async () => {
        fireEvent.press(screen.view.getByLabelText("Clear search"));
        await jest.advanceTimersByTimeAsync(0);
      });

      await waitFor(() => expect(screen.api.requestMock.mock.calls.some(([config]) => config.url === "/products" && !config.params?.search && config.params?.page === 1)).toBe(true));
      expect(await screen.view.findByText("yt")).toBeTruthy();
      expect(screen.view.getByText("PVC Pipe")).toBeTruthy();
    } finally {
      await cleanupProducts(screen);
    }
  });

  it("salesperson search combines with category and switches terms without retaining old pages", async () => {
    jest.useFakeTimers();
    const screen = await renderProducts({ role: "salesperson" });

    try {
      await screen.view.findByText("PVC Pipe");

      await act(async () => {
        fireEvent.changeText(screen.view.getByLabelText("Search products"), "plast");
        await jest.advanceTimersByTimeAsync(300);
      });
      expect(await screen.view.findByText("Plastic Elbow")).toBeTruthy();

      await act(async () => {
        fireEvent.press(screen.view.getByLabelText("Pipes category filter"));
      });
      await waitFor(() => expect(screen.api.requestMock.mock.calls.some(([config]) => config.url === "/products" && config.params?.search === "plast" && config.params?.categoryId === "category-1")).toBe(true));
      expect(await screen.view.findByText("Plastic Elbow")).toBeTruthy();
      expect(screen.view.queryByText("yt")).toBeNull();
      expect(screen.view.getByText("1 products")).toBeTruthy();

      await act(async () => {
        fireEvent.changeText(screen.view.getByLabelText("Search products"), "cement");
      });
      expect(screen.view.queryByText("Plastic Elbow")).toBeNull();
      await act(async () => {
        await jest.advanceTimersByTimeAsync(300);
      });

      await waitFor(() => expect(screen.api.requestMock.mock.calls.some(([config]) => config.url === "/products" && config.params?.search === "cement" && config.params?.categoryId === "category-1")).toBe(true));
      expect(await screen.view.findByText("Cement Bag")).toBeTruthy();
      expect(screen.view.queryByText("Plastic Elbow")).toBeNull();
    } finally {
      await cleanupProducts(screen);
    }
  });

  it("salesperson search paginates matching server results without duplicate product IDs", async () => {
    jest.useFakeTimers();
    const matchingProducts = Array.from({ length: 25 }, (_, index) => ({
      _id: `plast-product-${index + 1}`,
      name: `Plastic Connector ${index + 1}`,
      description: "plast plumbing connector",
      categoryId: { _id: "category-1", name: "Pipes" },
      images: [],
      quantity: 30,
      availableQuantity: 30,
      priceA: 50 + index,
    }));
    const api = createApiClient({ productCatalog: [products[4]!, ...matchingProducts] });
    const screen = await renderProducts({ role: "salesperson", api });

    try {
      await screen.view.findByText("yt");

      await act(async () => {
        fireEvent.changeText(screen.view.getByLabelText("Search products"), "plast");
        await jest.advanceTimersByTimeAsync(300);
      });

      await waitFor(() => expect(screen.api.requestMock.mock.calls.some(([config]) => config.url === "/products" && config.params?.search === "plast" && config.params?.page === 1)).toBe(true));
      expect(await screen.view.findByText("Plastic Connector 1")).toBeTruthy();
      expect(screen.view.queryByText("yt")).toBeNull();

      await act(async () => {
        screen.view.getByTestId("products-list").props.onEndReached();
      });

      await waitFor(() => expect(screen.api.requestMock.mock.calls.some(([config]) => config.url === "/products" && config.params?.search === "plast" && config.params?.page === 2)).toBe(true));
      await waitFor(() => {
        const plastQuery = screen.queryClient.getQueryCache().findAll({ queryKey: ["products", "salesperson", "sales-1", "list"] }).find((query) => {
          const filters = query.queryKey[4];
          return typeof filters === "object" && filters !== null && "search" in filters && filters.search === "plast";
        });
        const cachedProducts = (plastQuery?.state.data as { pages?: { products: { _id: string; name: string }[] }[] } | undefined)?.pages?.flatMap((page) => page.products) ?? [];
        const cachedIds = cachedProducts.map((product) => product._id);
        expect(cachedProducts.some((product) => product.name === "Plastic Connector 25")).toBe(true);
        expect(new Set(cachedIds).size).toBe(cachedIds.length);
      });

      const renderedProductNames = screen.view.queryAllByText(/^Plastic Connector \d+$/).map((node) => node.props.children);
      expect(new Set(renderedProductNames).size).toBe(renderedProductNames.length);
    } finally {
      await cleanupProducts(screen);
    }
  });

  it("shows offline and server error states without converting failures into empty products", async () => {
    const offline = await renderProducts({ role: "customer", offline: true });
    expect(await offline.view.findByText("Offline. Showing saved Products data if available.")).toBeTruthy();
    await offline.view.unmount();
    offline.queryClient.clear();

    const error = await renderProducts({ role: "customer", api: createApiClient({ failProducts: true }) });
    expect(await error.view.findByText("Products unavailable")).toBeTruthy();
    expect(error.view.getByText("Server error. Please try again later.")).toBeTruthy();
    expect(error.view.queryByText("No products yet")).toBeNull();
    await error.view.unmount();
    error.queryClient.clear();
  });
});
