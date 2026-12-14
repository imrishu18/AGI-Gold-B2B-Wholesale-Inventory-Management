import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { waitFor } from "@testing-library/react-native";

import type { SessionContextValue } from "@/app/session";
import type { ApiClient } from "@/shared/api";
import { renderWithProviders } from "@/test/helpers/render";

import { CustomerProfileScreen } from "./customer-profile-screen";

jest.mock("@/app/session", () => ({ useSession: () => mockSession }));

let mockSession: SessionContextValue;

type RequestConfig = { method?: string; url: string; signal?: AbortSignal };
type ApiSuccess = { success: true; message: string; data: unknown };
type TestApiClient = ApiClient & {
  requestMock: jest.Mock<Promise<ApiSuccess>, [RequestConfig, { parse(value: unknown): unknown }]>;
  uploadMock: jest.Mock;
};

function customer() {
  return {
    id: "customer-1",
    name: "Shree Ram Hardware",
    phone: "9876543210",
    email: "customer@example.test",
    panOrGst: "ABCDE1234F",
    category: "C",
    role: "customer",
    isActive: true,
    profilePic: null,
    document: null,
  };
}

function createApiClient(): TestApiClient {
  const request: TestApiClient["requestMock"] = jest.fn(async (_config, schema) => ({ success: true as const, message: "ok", data: schema.parse({ customer: customer() }) }));
  const upload = jest.fn();
  return { raw: {} as ApiClient["raw"], request: request as unknown as ApiClient["request"], upload: upload as unknown as ApiClient["upload"], requestMock: request, uploadMock: upload };
}

function setSession(role: "customer" | "salesperson" | "unauthenticated", apiClient: ApiClient) {
  mockSession = {
    state: role === "customer"
      ? { status: "AUTHENTICATED_CUSTOMER", user: { id: "customer-1", role: "customer", isActive: true, name: "Customer" }, isRefreshing: false }
      : role === "salesperson"
        ? { status: "AUTHENTICATED_SALESPERSON_ACTIVE", user: { id: "salesperson-1", role: "salesperson", isActive: true, status: "active", name: "Sales" }, isRefreshing: false }
        : { status: "UNAUTHENTICATED", user: null, isRefreshing: false },
    apiClient,
    logout: jest.fn(async () => undefined),
    refreshAccessToken: jest.fn(async () => "access-token"),
    establishSession: jest.fn(async () => undefined),
    enterSalespersonPending: jest.fn(async () => undefined),
    enterSalespersonBlocked: jest.fn(async () => undefined),
    getAccessToken: jest.fn(() => null),
  } satisfies SessionContextValue;
}

function createQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: 0 } } });
}

async function renderProfile(api: TestApiClient) {
  const queryClient = createQueryClient();
  const view = await renderWithProviders(
    <QueryClientProvider client={queryClient}>
      <CustomerProfileScreen onEditProfile={jest.fn()} />
    </QueryClientProvider>,
  );
  return { view, queryClient, api };
}

async function cleanupProfile(screen: Awaited<ReturnType<typeof renderProfile>>) {
  await waitFor(() => expect(screen.queryClient.isFetching()).toBe(0));
  await screen.view.unmount();
  screen.queryClient.clear();
}

function hookOrderMessages(spy: jest.SpiedFunction<typeof console.error>) {
  return spy.mock.calls.filter(([message]) => typeof message === "string" && (
    message.includes("Rendered more hooks than during the previous render") ||
    message.includes("Rendered fewer hooks than expected") ||
    message.includes("React has detected a change in the order of Hooks")
  ));
}

describe("CustomerProfileScreen role hook boundary", () => {
  it("renders a verified customer and makes exactly one customer profile request", async () => {
    const api = createApiClient();
    setSession("customer", api);
    const screen = await renderProfile(api);
    try {
      expect(await screen.view.findByText("Shree Ram Hardware")).toBeTruthy();
      expect(screen.view.getByTestId("customer-profile-screen")).toBeTruthy();
      expect(screen.view.queryByText("Category C")).toBeNull();
      expect(screen.view.queryByText("Category")).toBeNull();
      await waitFor(() => expect(api.requestMock).toHaveBeenCalledTimes(1));
      expect(api.requestMock.mock.calls[0]![0]).toMatchObject({ method: "GET", url: "/customers/me" });
    } finally {
      await cleanupProfile(screen);
    }
  });

  it("blocks salesperson and unauthenticated states before customer profile requests", async () => {
    const salespersonApi = createApiClient();
    setSession("salesperson", salespersonApi);
    const salesperson = await renderProfile(salespersonApi);
    try {
      expect(salesperson.view.getByTestId("customer-profile-denied")).toBeTruthy();
      expect(salesperson.view.queryByText("Shree Ram Hardware")).toBeNull();
      expect(salespersonApi.requestMock).not.toHaveBeenCalled();
    } finally {
      await cleanupProfile(salesperson);
    }

    const unauthApi = createApiClient();
    setSession("unauthenticated", unauthApi);
    const unauth = await renderProfile(unauthApi);
    try {
      expect(unauth.view.getByTestId("customer-profile-denied")).toBeTruthy();
      expect(unauthApi.requestMock).not.toHaveBeenCalled();
    } finally {
      await cleanupProfile(unauth);
    }
  });

  it("does not emit hook-order warnings when session changes from customer to salesperson", async () => {
    const consoleError = jest.spyOn(console, "error").mockImplementation(() => undefined);
    const api = createApiClient();
    setSession("customer", api);
    const screen = await renderProfile(api);
    try {
      expect(await screen.view.findByText("Shree Ram Hardware")).toBeTruthy();
      setSession("salesperson", api);
      await screen.view.rerender(
        <QueryClientProvider client={screen.queryClient}>
          <CustomerProfileScreen onEditProfile={jest.fn()} />
        </QueryClientProvider>,
      );
      expect(screen.view.getByTestId("customer-profile-denied")).toBeTruthy();
      expect(hookOrderMessages(consoleError)).toEqual([]);
    } finally {
      consoleError.mockRestore();
      await cleanupProfile(screen);
    }
  });
});
