import {
  AxiosError,
  AxiosHeaders,
  CanceledError,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from "axios";
import { z } from "zod";

import { createSessionAuthApi } from "@/app/session/session-api";
import { loginCustomer } from "@/features/auth/api/customer-login-api";
import { getCart } from "@/features/cart/api/cart-api";
import { listNotifications } from "@/features/notifications/api/notification-api";
import { getOrderDetail } from "@/features/orders/api/order-api";
import { listProducts } from "@/features/products/api/products-api";

import { createApiClient } from "./api-client";
import type { NormalizedError, NormalizedErrorKind } from "./api-contracts";
import {
  API_VERSION_PATH,
  STANDARD_API_TIMEOUT_MS,
  UPLOAD_API_TIMEOUT_MS,
  buildApiBaseUrl,
} from "./api-config";
import { isRequestCanceled, normalizeApiError } from "./api-errors";
import { parseApiError, parseApiSuccess } from "./api-parsing";
import { shouldRetryRequest } from "./request-policy";

const appEnv = { apiBaseUrl: "https://api.example.test/" };
const objectSchema = z.record(z.string(), z.unknown());

const requestConfig = (): InternalAxiosRequestConfig => ({
  headers: new AxiosHeaders(),
});

const responseFor = (config: InternalAxiosRequestConfig, data: unknown): AxiosResponse => ({
  data,
  status: 200,
  statusText: "OK",
  headers: {},
  config,
});

const headerValue = (config: InternalAxiosRequestConfig | undefined, name: string): unknown =>
  AxiosHeaders.from(config?.headers).get(name);

const hasHeader = (config: InternalAxiosRequestConfig | undefined, name: string): boolean =>
  AxiosHeaders.from(config?.headers).has(name);

const errorForStatus = (
  status: number,
  data: unknown = { success: false, message: "Server message", errors: [] },
): AxiosError =>
  new AxiosError("Request failed", undefined, requestConfig(), undefined, {
    data,
    status,
    statusText: "Error",
    headers: {},
    config: requestConfig(),
  });

const baseRetryableError: NormalizedError = {
  kind: "server",
  status: 500,
  message: "Server error. Please try again later.",
  fieldErrors: [],
  retryable: true,
};

describe("api configuration", () => {
  it("builds the API v1 base URL in one place", () => {
    expect(buildApiBaseUrl(appEnv)).toBe(`https://api.example.test${API_VERSION_PATH}`);
  });
});

describe("api client", () => {
  it("uses standard timeout, JSON headers, injected token and cancellation config", async () => {
    const controller = new AbortController();
    let seenConfig: InternalAxiosRequestConfig | undefined;
    const client = createApiClient({ appEnv, getAccessToken: () => "access-token" });

    client.raw.defaults.adapter = async (config) => {
      seenConfig = config;
      return responseFor(config, { success: true, message: "ok", data: {} });
    };

    await client.request({ method: "GET", url: "/health", signal: controller.signal }, objectSchema);

    expect(client.raw.defaults.baseURL).toBe("https://api.example.test/api/v1");
    expect(seenConfig?.timeout).toBe(STANDARD_API_TIMEOUT_MS);
    expect(seenConfig?.signal).toBe(controller.signal);
    expect(headerValue(seenConfig, "Accept")).toBe("application/json");
    expect(headerValue(seenConfig, "Content-Type")).toBe("application/json");
    expect(headerValue(seenConfig, "Authorization")).toBe("Bearer access-token");
  });

  it("omits Authorization when the token getter returns an empty value", async () => {
    let seenConfig: InternalAxiosRequestConfig | undefined;
    const client = createApiClient({ appEnv, getAccessToken: () => "   " });
    client.raw.defaults.adapter = async (config) => {
      seenConfig = config;
      return responseFor(config, { success: true, message: "ok", data: {} });
    };

    await client.request({ method: "GET", url: "/health" }, objectSchema);

    expect(hasHeader(seenConfig, "Authorization")).toBe(false);
  });

  it("uses upload timeout and multipart header for uploads", async () => {
    let seenConfig: InternalAxiosRequestConfig | undefined;
    const client = createApiClient({ appEnv });
    client.raw.defaults.adapter = async (config) => {
      seenConfig = config;
      return responseFor(config, { success: true, message: "uploaded", data: {} });
    };

    await client.upload({ method: "POST", url: "/uploads/single/banner", data: {} }, objectSchema);

    expect(seenConfig?.timeout).toBe(UPLOAD_API_TIMEOUT_MS);
    expect(headerValue(seenConfig, "Content-Type")).toBe("multipart/form-data");
  });

  it("normalizes malformed server responses instead of leaking raw payloads", async () => {
    const client = createApiClient({ appEnv });
    client.raw.defaults.adapter = async (config) => responseFor(config, { unexpected: true });

    await expect(client.request({ method: "GET", url: "/health" }, objectSchema)).rejects.toMatchObject({
      kind: "unknown",
      message: "Something went wrong. Please try again.",
      fieldErrors: [],
    });
  });

  it("logs API failure diagnostics without triggering console.warn LogBox", async () => {
    const logSpy = jest.spyOn(console, "log").mockImplementation(() => undefined);
    const warnSpy = jest.spyOn(console, "warn").mockImplementation(() => undefined);
    const client = createApiClient({ appEnv });
    client.raw.defaults.adapter = async () => {
      throw errorForStatus(502, "Bad gateway");
    };

    try {
      await expect(client.request({ method: "GET", url: "/categories" }, objectSchema)).rejects.toMatchObject({
        kind: "external_service",
        status: 502,
        retryable: true,
      });
      expect(logSpy).toHaveBeenCalledWith("API request failed", expect.objectContaining({
        endpoint: "/categories",
        failureCategory: "external_service",
        method: "GET",
        parsingReached: false,
        retryable: true,
        status: 502,
      }));
      expect(warnSpy).not.toHaveBeenCalled();
    } finally {
      logSpy.mockRestore();
      warnSpy.mockRestore();
    }
  });
  it("recognizes cancelled requests as non-retryable", () => {
    const error = new CanceledError("cancelled");

    expect(isRequestCanceled(error)).toBe(true);
    expect(normalizeApiError(error)).toMatchObject({
      kind: "network",
      message: "Request was cancelled.",
      retryable: false,
    });
  });
});

describe("api parsing", () => {
  it("parses success envelopes with missing metadata and empty object data", () => {
    expect(parseApiSuccess({ success: true, message: "ok", data: {} }, objectSchema)).toEqual({
      success: true,
      message: "ok",
      data: {},
    });
  });

  it("parses validation field errors from backend envelopes", () => {
    expect(
      parseApiError({
        success: false,
        message: "Validation failed",
        errors: [{ path: "email", message: "Invalid email" }, "General error"],
      }),
    ).toEqual({
      success: false,
      message: "Validation failed",
      errors: [{ path: "email", message: "Invalid email" }, { message: "General error" }],
      statusCode: undefined,
    });
  });

  it("preserves optional pagination metadata", () => {
    expect(
      parseApiSuccess(
        {
          success: true,
          message: "Products retrieved successfully",
          data: { products: [] },
          meta: { page: 1, limit: 20, total: 0, totalPages: 0 },
        },
        z.object({ products: z.array(z.unknown()) }),
      ),
    ).toEqual({
      success: true,
      message: "Products retrieved successfully",
      data: { products: [] },
      meta: { page: 1, limit: 20, total: 0, totalPages: 0 },
    });
  });

  it("rejects malformed success envelopes and the old double-nested data assumption", () => {
    const cartEnvelopeSchema = z.object({ cart: z.object({ items: z.array(z.unknown()) }) });

    expect(() => parseApiSuccess({ success: true, message: "ok" }, objectSchema)).toThrow();
    expect(() =>
      parseApiSuccess(
        { success: true, message: "ok", data: { data: { cart: { items: [] } } } },
        cartEnvelopeSchema,
      ),
    ).toThrow();
  });

  it("parses normal backend errors without requiring errors, statusCode, or code", () => {
    expect(parseApiError({ success: false, message: "Invalid credentials" })).toEqual({
      success: false,
      message: "Invalid credentials",
      errors: [],
      statusCode: undefined,
      code: undefined,
      details: undefined,
    });
  });
});

describe("representative backend contract parsing", () => {
  it("parses auth login from the backend data envelope", async () => {
    const client = createApiClient({ appEnv });
    client.raw.defaults.adapter = async (config) =>
      responseFor(config, {
        success: true,
        message: "Customer login successful",
        data: {
          user: { id: "customer-1", name: "Sri Stores", role: "customer", isActive: true },
          tokens: { accessToken: "access-token", refreshToken: "refresh-token" },
        },
      });

    await expect(loginCustomer(client, { email: "customer@example.test", password: "password123" })).resolves.toEqual({
      user: { id: "customer-1", name: "Sri Stores", email: undefined, phone: undefined, role: "customer", isActive: true, status: undefined },
      tokens: { accessToken: "access-token", refreshToken: "refresh-token" },
    });
  });

  it("parses product listing data and top-level pagination metadata", async () => {
    const client = createApiClient({ appEnv });
    client.raw.defaults.adapter = async (config) =>
      responseFor(config, {
        success: true,
        message: "Products retrieved successfully",
        data: {
          products: [
            {
              _id: "product-1",
              name: "PVC Pipe",
              categoryId: { _id: "category-1", name: "Pipes" },
              images: [{ url: "https://example.test/pipe.png" }],
              quantity: 10,
              availableQuantity: 7,
              effectivePrice: 91,
              customerCategory: "B",
              priceTier: "B",
            },
          ],
        },
        meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
      });

    await expect(
      listProducts(client, {
        role: "customer",
        userId: "customer-1",
        search: "pipe",
        categoryId: null,
        minPrice: null,
        maxPrice: null,
        minQuantity: null,
        lowStock: false,
        page: 1,
        limit: 20,
      }),
    ).resolves.toMatchObject({
      products: [{ _id: "product-1", availableQuantity: 7, effectivePrice: 91 }],
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
    });
  });

  it("parses cart totals from a direct cart payload", async () => {
    const client = createApiClient({ appEnv });
    client.raw.defaults.adapter = async (config) =>
      responseFor(config, {
        success: true,
        message: "Cart retrieved successfully",
        data: {
          cart: {
            id: null,
            userId: "customer-1",
            userType: "customer",
            items: [],
            totalQuantity: 0,
            totalAmount: 0,
            createdAt: null,
            updatedAt: null,
          },
        },
      });

    await expect(getCart(client, { role: "customer", userId: "customer-1" })).resolves.toMatchObject({
      id: null,
      items: [],
      totalQuantity: 0,
      totalAmount: 0,
    });
  });

  it("parses order detail with a business orderId and nullable invoice", async () => {
    const client = createApiClient({ appEnv });
    client.raw.defaults.adapter = async (config) =>
      responseFor(config, {
        success: true,
        message: "Order retrieved successfully",
        data: {
          order: {
            _id: "mongo-order-1",
            orderId: "ORD-1001",
            customerId: "customer-1",
            customerName: "Sri Stores",
            products: [
              {
                productId: "product-1",
                productName: "PVC Pipe",
                productImage: { url: "https://example.test/pipe.png" },
                quantity: 2,
                price: 50,
                subtotal: 100,
              },
            ],
            totalQuantity: 2,
            totalAmount: 100,
            orderStatus: "pending",
            paymentStatus: "pending",
            invoice: null,
            placedBy: "customer",
            stockReduced: false,
          },
        },
      });

    await expect(getOrderDetail(client, "ORD-1001")).resolves.toMatchObject({
      orderId: "ORD-1001",
      invoice: null,
      products: [{ productId: "product-1", subtotal: 100 }],
    });
  });

  it("normalizes notification _id to id and preserves orderCode", async () => {
    const client = createApiClient({ appEnv });
    client.raw.defaults.adapter = async (config) =>
      responseFor(config, {
        success: true,
        message: "Notifications retrieved successfully",
        data: {
          notifications: [
            {
              _id: "notification-1",
              orderId: "mongo-order-1",
              orderCode: "ORD-1001",
              title: "Order status updated",
              message: "Order ORD-1001 is now confirmed.",
              type: "order_status",
              isRead: false,
              createdAt: "2026-07-14T10:00:00.000Z",
            },
          ],
        },
        meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
      });

    await expect(listNotifications(client, { page: 1, limit: 20 })).resolves.toMatchObject({
      notifications: [{ id: "notification-1", orderCode: "ORD-1001", isRead: false }],
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
    });
  });
});
describe("api error normalization", () => {
  const cases: [number, NormalizedErrorKind][] = [
    [400, "validation"],
    [401, "authentication"],
    [403, "authorization"],
    [404, "not_found"],
    [409, "conflict"],
    [413, "upload_too_large"],
    [429, "rate_limit"],
    [502, "external_service"],
    [500, "server"],
    [418, "unknown"],
  ];

  it.each(cases)("maps HTTP %i to %s", (status, kind) => {
    expect(normalizeApiError(errorForStatus(status))).toMatchObject({ kind, status });
  });

  it("maps timeout, network and unknown errors", () => {
    expect(normalizeApiError(new AxiosError("timeout", "ECONNABORTED"))).toMatchObject({ kind: "timeout" });
    expect(normalizeApiError(new AxiosError("network", "ERR_NETWORK"))).toMatchObject({ kind: "network" });
    expect(normalizeApiError(new Error("boom"))).toMatchObject({ kind: "unknown" });
  });

  it("keeps tokens out of normalized diagnostics", () => {
    const error = new AxiosError("failed", "ERR_BAD_REQUEST", {
      headers: new AxiosHeaders({ Authorization: "Bearer secret-token" }),
    });

    expect(JSON.stringify(normalizeApiError(error))).not.toContain("secret-token");
  });

  it("preserves backend reservation and stock conflict codes with details", () => {
    const stockDetails = { productId: "product-1", requestedQuantity: 5, availableQuantity: 2 };

    expect(normalizeApiError(errorForStatus(409, {
      success: false,
      message: "Only 2 units are available.",
      errors: [],
      code: "INSUFFICIENT_AVAILABLE_STOCK",
      data: stockDetails,
    }))).toMatchObject({
      kind: "conflict",
      message: "Only 2 units are available.",
      code: "INSUFFICIENT_AVAILABLE_STOCK",
      details: stockDetails,
    });

    expect(normalizeApiError(errorForStatus(409, { success: false, message: "Reservation expired", errors: [], code: "RESERVATION_EXPIRED" })))
      .toMatchObject({ kind: "conflict", code: "RESERVATION_EXPIRED" });
    expect(normalizeApiError(errorForStatus(409, { success: false, message: "Reservation inactive", errors: [], code: "RESERVATION_NOT_ACTIVE" })))
      .toMatchObject({ kind: "conflict", code: "RESERVATION_NOT_ACTIVE" });
  });

  it("keeps malformed backend error details opaque without crashing normalization", () => {
    expect(normalizeApiError(errorForStatus(409, {
      success: false,
      message: "Conflict",
      errors: [],
      code: "INSUFFICIENT_AVAILABLE_STOCK",
      data: ["unexpected"],
    }))).toMatchObject({
      kind: "conflict",
      code: "INSUFFICIENT_AVAILABLE_STOCK",
      details: ["unexpected"],
    });
  });

  it("keeps validation field errors from error envelopes", () => {
    expect(
      normalizeApiError(
        errorForStatus(400, {
          success: false,
          message: "Validation failed",
          errors: [{ path: "phone", message: "Required" }],
        }),
      ),
    ).toMatchObject({
      kind: "validation",
      message: "Validation failed",
      fieldErrors: [{ path: "phone", message: "Required" }],
    });
  });
});

describe("request retry policy", () => {
  it("allows capped retries only for safe retryable GET queries", () => {
    expect(
      shouldRetryRequest({
        method: "GET",
        operation: "query",
        error: baseRetryableError,
        failureCount: 1,
      }),
    ).toBe(true);

    expect(
      shouldRetryRequest({
        method: "GET",
        operation: "query",
        error: baseRetryableError,
        failureCount: 2,
      }),
    ).toBe(false);
  });

  it("never retries non-retryable statuses, mutations, uploads or order creation", () => {
    const validationError = { ...baseRetryableError, kind: "validation" as const, status: 400 };

    expect(
      shouldRetryRequest({ method: "GET", operation: "query", error: validationError, failureCount: 0 }),
    ).toBe(false);
    expect(
      shouldRetryRequest({ method: "POST", operation: "mutation", error: baseRetryableError, failureCount: 0 }),
    ).toBe(false);
    expect(
      shouldRetryRequest({ method: "POST", operation: "upload", error: baseRetryableError, failureCount: 0 }),
    ).toBe(false);
    expect(
      shouldRetryRequest({ method: "POST", operation: "order_creation", error: baseRetryableError, failureCount: 0 }),
    ).toBe(false);
  });
});




type SessionRetryTestConfig = InternalAxiosRequestConfig & {
  sessionAuth?: { hasRetriedAfterRefresh?: boolean; skipAuthRefresh?: boolean };
};

const unauthorizedError = (config: InternalAxiosRequestConfig): AxiosError =>
  new AxiosError("Unauthorized", undefined, config, undefined, {
    data: { success: false, message: "Unauthorized", errors: [] },
    status: 401,
    statusText: "Unauthorized",
    headers: {},
    config,
  });

describe("api client auth refresh orchestration", () => {
  it("retries an eligible protected request once after refresh", async () => {
    const refreshAccessToken = jest.fn(async () => "new-access-token");
    const client = createApiClient({ appEnv, getAccessToken: () => "old-access-token", refreshAccessToken });
    let attempts = 0;
    let retriedAuthorization: unknown;

    client.raw.defaults.adapter = async (config) => {
      attempts += 1;
      const sessionConfig = config as SessionRetryTestConfig;

      if (!sessionConfig.sessionAuth?.hasRetriedAfterRefresh) {
        throw unauthorizedError(config);
      }

      retriedAuthorization = AxiosHeaders.from(config.headers as Record<string, string>).get("Authorization");
      return responseFor(config, { success: true, message: "ok", data: {} });
    };

    await expect(client.request({ method: "GET", url: "/protected" }, objectSchema)).resolves.toMatchObject({
      success: true,
    });

    expect(refreshAccessToken).toHaveBeenCalledTimes(1);
    expect(attempts).toBe(2);
    expect(retriedAuthorization).toBe("Bearer new-access-token");
  });

  it("retries each original request at most once", async () => {
    const refreshAccessToken = jest.fn(async () => "new-access-token");
    const client = createApiClient({ appEnv, getAccessToken: () => "old-access-token", refreshAccessToken });
    let attempts = 0;

    client.raw.defaults.adapter = async (config) => {
      attempts += 1;
      throw unauthorizedError(config);
    };

    await expect(client.request({ method: "GET", url: "/protected" }, objectSchema)).rejects.toMatchObject({
      kind: "authentication",
    });

    expect(refreshAccessToken).toHaveBeenCalledTimes(1);
    expect(attempts).toBe(2);
  });


  it("does not attach a stale Bearer header to session refresh requests", async () => {
    let seenAuthorization: unknown;
    const client = createApiClient({ appEnv, getAccessToken: () => "stale-access-token" });
    const sessionApi = createSessionAuthApi(client.raw);

    client.raw.defaults.adapter = async (config) => {
      seenAuthorization = AxiosHeaders.from(config.headers as Record<string, string>).get("Authorization");
      return responseFor(config, {
        success: true,
        message: "Tokens refreshed successfully",
        data: {
          user: { id: "customer-1", role: "customer", isActive: true },
          tokens: { accessToken: "new-access-token", refreshToken: "new-refresh-token" },
        },
      });
    };

    await sessionApi.refresh("refresh-token");

    expect(seenAuthorization).toBeUndefined();
  });

  it("does not attach a stale Bearer header to session logout requests", async () => {
    let seenAuthorization: unknown;
    const client = createApiClient({ appEnv, getAccessToken: () => "stale-access-token" });
    const sessionApi = createSessionAuthApi(client.raw);

    client.raw.defaults.adapter = async (config) => {
      seenAuthorization = AxiosHeaders.from(config.headers as Record<string, string>).get("Authorization");
      return responseFor(config, { success: true, message: "Logout successful", data: {} });
    };

    await sessionApi.logout?.("refresh-token");

    expect(seenAuthorization).toBeUndefined();
  });
  it("notifies session expiry once when concurrent protected requests share a failed refresh", async () => {
    let resolveCleanup!: () => void;
    const failedRefresh = Promise.reject(new Error("refresh failed"));
    failedRefresh.catch(() => undefined);
    const refreshAccessToken = jest.fn(() => failedRefresh);
    const onSessionExpired = jest.fn(() => new Promise<void>((resolve) => {
      resolveCleanup = resolve;
    }));
    const client = createApiClient({ appEnv, getAccessToken: () => "expired-access-token", refreshAccessToken, onSessionExpired });

    client.raw.defaults.adapter = async (config) => {
      throw unauthorizedError(config);
    };

    const combined = Promise.all([
      client.request({ method: "GET", url: "/protected/one" }, objectSchema),
      client.request({ method: "GET", url: "/protected/two" }, objectSchema),
    ]);

    for (let attempt = 0; attempt < 10 && onSessionExpired.mock.calls.length < 1; attempt += 1) {
      await Promise.resolve();
    }

    expect(refreshAccessToken).toHaveBeenCalledTimes(2);
    expect(onSessionExpired).toHaveBeenCalledTimes(1);
    resolveCleanup();
    await expect(combined).rejects.toMatchObject({ retryable: false });
  });

  it("does not recursively refresh a refresh request", async () => {
    const refreshAccessToken = jest.fn(async () => "new-access-token");
    const client = createApiClient({ appEnv, getAccessToken: () => "old-access-token", refreshAccessToken });

    client.raw.defaults.adapter = async (config) => {
      throw unauthorizedError(config);
    };

    await expect(
      client.request(
        {
          method: "POST",
          url: "/auth/refresh-token",
          data: { refreshToken: "refresh-token" },
          auth: { skipAuthRefresh: true, retryOnUnauthorized: false },
        },
        objectSchema,
      ),
    ).rejects.toMatchObject({ kind: "authentication" });

    expect(refreshAccessToken).not.toHaveBeenCalled();
  });
});
