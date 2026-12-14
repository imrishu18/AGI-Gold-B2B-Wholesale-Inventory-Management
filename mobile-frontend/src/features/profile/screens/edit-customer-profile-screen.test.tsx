import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, waitFor } from "@testing-library/react-native";

import type { SessionContextValue } from "@/app/session";
import type { ApiClient, NormalizedError } from "@/shared/api";
import { renderWithProviders } from "@/test/helpers/render";

import { EditCustomerProfileScreen } from "./edit-customer-profile-screen";

jest.mock("@/app/session", () => ({ useSession: () => mockSession }));

let mockSession: SessionContextValue;

type RequestConfig = { method?: string; url: string; signal?: AbortSignal; data?: unknown };
type ApiSuccess = { success: true; message: string; data: unknown };
type TestApiClient = ApiClient & {
  requestMock: jest.Mock<Promise<ApiSuccess>, [RequestConfig, { parse(value: unknown): unknown }]>;
  uploadMock: jest.Mock<Promise<ApiSuccess>, [RequestConfig, { parse(value: unknown): unknown }]>;
};

function customer(overrides: Record<string, unknown> = {}) {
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
    ...overrides,
  };
}

function formPartNames(formData: unknown): string[] {
  const candidate = formData as { _parts?: [string, unknown][]; entries?: () => IterableIterator<[string, unknown]> };
  if (candidate._parts) return candidate._parts.map(([name]) => name);
  if (candidate.entries) return Array.from(candidate.entries()).map(([name]) => name);
  return [];
}

function formPartValue(formData: unknown, name: string): unknown {
  const candidate = formData as { _parts?: [string, unknown][]; entries?: () => IterableIterator<[string, unknown]> };
  if (candidate._parts) return candidate._parts.find(([partName]) => partName === name)?.[1];
  if (candidate.entries) return Array.from(candidate.entries()).find(([partName]) => partName === name)?.[1];
  return undefined;
}

function normalizedError(kind: NormalizedError["kind"], fieldErrors: NormalizedError["fieldErrors"] = [], message = "Request failed"): NormalizedError {
  return { kind, message, fieldErrors, retryable: false };
}

function createApiClient(initialCustomer = customer()): TestApiClient {
  let persistedCustomer = initialCustomer;
  const request: TestApiClient["requestMock"] = jest.fn(async (_config, schema) => ({ success: true as const, message: "ok", data: schema.parse({ customer: persistedCustomer }) }));
  const upload: TestApiClient["uploadMock"] = jest.fn(async (config, schema) => {
    const updatedName = formPartValue(config.data, "name");
    const updatedPanOrGst = formPartValue(config.data, "panOrGst");
    persistedCustomer = {
      ...persistedCustomer,
      ...(typeof updatedName === "string" ? { name: updatedName } : {}),
      ...(typeof updatedPanOrGst === "string" ? { panOrGst: updatedPanOrGst } : {}),
    };
    return { success: true as const, message: "ok", data: schema.parse({ customer: persistedCustomer }) };
  });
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
    updateCurrentUser: jest.fn(),
  } satisfies SessionContextValue;
}

function createQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: 0 } } });
}

async function renderEdit(api: TestApiClient) {
  const queryClient = createQueryClient();
  const view = await renderWithProviders(
    <QueryClientProvider client={queryClient}>
      <EditCustomerProfileScreen onBack={jest.fn()} />
    </QueryClientProvider>,
  );
  return { view, queryClient, api };
}

async function cleanupEdit(screen: Awaited<ReturnType<typeof renderEdit>>) {
  await waitFor(() => expect(screen.queryClient.isFetching()).toBe(0));
  await waitFor(() => expect(screen.queryClient.isMutating()).toBe(0));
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

describe("EditCustomerProfileScreen role hook boundary", () => {
  it("renders the edit form for a verified customer and initializes profile/update hooks", async () => {
    const api = createApiClient();
    setSession("customer", api);
    const screen = await renderEdit(api);
    try {
      expect(await screen.view.findByTestId("edit-customer-profile-screen")).toBeTruthy();
      expect(screen.view.getByText("Edit Profile")).toBeTruthy();
      expect(screen.view.getByDisplayValue("Shree Ram Hardware")).toBeTruthy();
      expect(screen.view.getByDisplayValue("ABCDE1234F")).toBeTruthy();
      expect(screen.view.getByText("Category: C")).toBeTruthy();
      expect(screen.view.queryByText("Category: Not provided")).toBeNull();
      expect(screen.view.queryByLabelText("Phone")).toBeNull();
      expect(screen.view.queryByLabelText("Email")).toBeNull();
      expect(screen.view.queryByLabelText("Category")).toBeNull();
      expect(api.requestMock).toHaveBeenCalledTimes(1);
      expect(api.requestMock.mock.calls[0]![0]).toMatchObject({ method: "GET", url: "/customers/me" });
      expect(api.uploadMock).not.toHaveBeenCalled();
    } finally {
      await cleanupEdit(screen);
    }
  });

  it("updates session identity after a successful name-only customer profile update", async () => {
    const api = createApiClient();
    const updatedCustomer = { ...customer(), name: "New Shop Name" };
    api.uploadMock.mockImplementationOnce(async (_config, schema) => ({
      success: true as const,
      message: "ok",
      data: schema.parse({ customer: updatedCustomer }),
    }));
    setSession("customer", api);
    const onBack = jest.fn();
    const queryClient = createQueryClient();
    const view = await renderWithProviders(
      <QueryClientProvider client={queryClient}>
        <EditCustomerProfileScreen onBack={onBack} />
      </QueryClientProvider>,
    );
    try {
      expect(await view.findByTestId("edit-customer-profile-screen")).toBeTruthy();
      fireEvent.changeText(view.getByDisplayValue("Shree Ram Hardware"), "New Shop Name");
      await waitFor(() => expect(view.getByDisplayValue("New Shop Name")).toBeTruthy());
      await act(async () => { fireEvent.press(view.getByLabelText("Save")); });

      await waitFor(() => expect(api.uploadMock).toHaveBeenCalledTimes(1));
      expect(mockSession.updateCurrentUser).toHaveBeenCalledWith(expect.objectContaining({ name: "New Shop Name", email: "customer@example.test", phone: "9876543210" }));
      expect(formPartNames(api.uploadMock.mock.calls[0]![0].data)).toEqual(["name"]);
      expect(formPartNames(api.uploadMock.mock.calls[0]![0].data)).not.toEqual(expect.arrayContaining(["panOrGst", "phone", "email", "category", "role", "status", "isActive"]));
      expect(onBack).toHaveBeenCalled();
    } finally {
      await waitFor(() => expect(queryClient.isFetching()).toBe(0));
      await waitFor(() => expect(queryClient.isMutating()).toBe(0));
      await view.unmount();
      queryClient.clear();
    }
  });

  it("adds PAN/GST for customers who do not have one and sends no locked fields", async () => {
    const api = createApiClient(customer({ panOrGst: null }));
    setSession("customer", api);
    const screen = await renderEdit(api);
    try {
      expect(await screen.view.findByTestId("edit-customer-profile-screen")).toBeTruthy();
      expect(screen.view.getByLabelText("PAN / GST").props.value).toBe("");

      await act(async () => { fireEvent.changeText(screen.view.getByLabelText("PAN / GST"), " 29abcde1234f1z5 "); });
      await waitFor(() => expect(screen.view.getByLabelText("Save").props.accessibilityState.disabled).toBe(false));
      await act(async () => { fireEvent.press(screen.view.getByLabelText("Save")); });

      await waitFor(() => expect(api.uploadMock).toHaveBeenCalledTimes(1));
      expect(formPartNames(api.uploadMock.mock.calls[0]![0].data)).toEqual(["panOrGst"]);
      expect(formPartValue(api.uploadMock.mock.calls[0]![0].data, "panOrGst")).toBe("29ABCDE1234F1Z5");
      expect(formPartNames(api.uploadMock.mock.calls[0]![0].data)).not.toEqual(expect.arrayContaining(["phone", "email", "category"]));
    } finally {
      await cleanupEdit(screen);
    }
  });

  it("replaces PAN/GST, handles same own value as unchanged, and refetches the persisted value", async () => {
    const api = createApiClient();
    setSession("customer", api);
    const screen = await renderEdit(api);
    try {
      expect(await screen.view.findByTestId("edit-customer-profile-screen")).toBeTruthy();
      await act(async () => { fireEvent.changeText(screen.view.getByLabelText("PAN / GST"), " abcde1234f "); });
      await waitFor(() => expect(screen.view.getByLabelText("Save").props.accessibilityState.disabled).toBe(true));
      expect(api.uploadMock).not.toHaveBeenCalled();

      await act(async () => { fireEvent.changeText(screen.view.getByLabelText("PAN / GST"), "gstin98765z"); });
      await waitFor(() => expect(screen.view.getByLabelText("Save").props.accessibilityState.disabled).toBe(false));
      await act(async () => { fireEvent.press(screen.view.getByLabelText("Save")); });
      await waitFor(() => expect(api.uploadMock).toHaveBeenCalledTimes(1));
      expect(formPartValue(api.uploadMock.mock.calls[0]![0].data, "panOrGst")).toBe("GSTIN98765Z");

      await act(async () => {
        await screen.queryClient.invalidateQueries({ queryKey: ["customer-profile", "customer-1"] });
      });
      await waitFor(() => expect(screen.view.getByDisplayValue("GSTIN98765Z")).toBeTruthy());
    } finally {
      await cleanupEdit(screen);
    }
  });

  it("shows duplicate PAN/GST field errors and preserves the old value on failed update", async () => {
    const api = createApiClient();
    api.uploadMock.mockRejectedValueOnce(normalizedError("conflict", [{ path: "body.panOrGst", message: "PAN/GST is already in use" }], "PAN/GST is already in use"));
    setSession("customer", api);
    const screen = await renderEdit(api);
    try {
      expect(await screen.view.findByTestId("edit-customer-profile-screen")).toBeTruthy();
      await act(async () => { fireEvent.changeText(screen.view.getByLabelText("PAN / GST"), "DUPLICATE123"); });
      await waitFor(() => expect(screen.view.getByLabelText("Save").props.accessibilityState.disabled).toBe(false));
      await act(async () => { fireEvent.press(screen.view.getByLabelText("Save")); });

      expect(await screen.view.findByText("PAN/GST is already in use")).toBeTruthy();
      expect(screen.view.getByLabelText("PAN / GST").props.value).toBe("DUPLICATE123");
      expect(screen.queryClient.getQueryData(["profile", "customer", "customer-1", "detail"])).toMatchObject({ panOrGst: "ABCDE1234F" });
      expect(mockSession.updateCurrentUser).not.toHaveBeenCalled();
    } finally {
      await cleanupEdit(screen);
    }
  });

  it("blocks salesperson and unauthenticated states before profile GET or PUT requests", async () => {
    const salespersonApi = createApiClient();
    setSession("salesperson", salespersonApi);
    const salesperson = await renderEdit(salespersonApi);
    try {
      expect(salesperson.view.getByTestId("edit-profile-denied")).toBeTruthy();
      expect(salesperson.view.queryByText("Edit Profile")).toBeNull();
      expect(salespersonApi.requestMock).not.toHaveBeenCalled();
      expect(salespersonApi.uploadMock).not.toHaveBeenCalled();
    } finally {
      await cleanupEdit(salesperson);
    }

    const unauthApi = createApiClient();
    setSession("unauthenticated", unauthApi);
    const unauth = await renderEdit(unauthApi);
    try {
      expect(unauth.view.getByTestId("edit-profile-denied")).toBeTruthy();
      expect(unauthApi.requestMock).not.toHaveBeenCalled();
      expect(unauthApi.uploadMock).not.toHaveBeenCalled();
    } finally {
      await cleanupEdit(unauth);
    }
  });

  it("does not emit hook-order warnings when session changes from customer to salesperson", async () => {
    const consoleError = jest.spyOn(console, "error").mockImplementation(() => undefined);
    const api = createApiClient();
    setSession("customer", api);
    const screen = await renderEdit(api);
    try {
      expect(await screen.view.findByTestId("edit-customer-profile-screen")).toBeTruthy();
      setSession("salesperson", api);
      await screen.view.rerender(
        <QueryClientProvider client={screen.queryClient}>
          <EditCustomerProfileScreen onBack={jest.fn()} />
        </QueryClientProvider>,
      );
      expect(screen.view.getByTestId("edit-profile-denied")).toBeTruthy();
      expect(hookOrderMessages(consoleError)).toEqual([]);
    } finally {
      consoleError.mockRestore();
      await cleanupEdit(screen);
    }
  });
});
