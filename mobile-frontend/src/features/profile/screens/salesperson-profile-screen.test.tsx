import { fireEvent } from "@testing-library/react-native";

import type { SessionContextValue } from "@/app/session";
import type { ApiClient } from "@/shared/api";
import { renderWithProviders } from "@/test/helpers/render";

import { SalespersonProfileScreen } from "./salesperson-profile-screen";

jest.mock("@/app/session", () => ({ useSession: () => mockSession }));

let mockSession: SessionContextValue;

function setSession(role: "salesperson" | "customer" | "unauthenticated", apiClient: ApiClient = { raw: {} as ApiClient["raw"], request: jest.fn() as unknown as ApiClient["request"], upload: jest.fn() as unknown as ApiClient["upload"] }) {
  mockSession = {
    state: role === "salesperson"
      ? { status: "AUTHENTICATED_SALESPERSON_ACTIVE", user: { id: "salesperson-1", role: "salesperson", isActive: true, status: "active", name: "Rakesh", phone: "9876543210", email: "sales@example.test" }, isRefreshing: false }
      : role === "customer"
        ? { status: "AUTHENTICATED_CUSTOMER", user: { id: "customer-1", role: "customer", isActive: true, name: "Customer" }, isRefreshing: false }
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

describe("SalespersonProfileScreen", () => {
  it("renders read-only salesperson identity and no customer profile actions", async () => {
    const apiClient = { raw: {} as ApiClient["raw"], request: jest.fn() as unknown as ApiClient["request"], upload: jest.fn() as unknown as ApiClient["upload"] };
    setSession("salesperson", apiClient);
    const screen = await renderWithProviders(<SalespersonProfileScreen />);

    expect(screen.getByTestId("salesperson-profile-screen")).toBeTruthy();
    expect(screen.getByText("Rakesh")).toBeTruthy();
    expect(screen.getByText("Salesperson Mode")).toBeTruthy();
    expect(screen.getByText("9876543210")).toBeTruthy();
    expect(screen.getByText("sales@example.test")).toBeTruthy();
    expect(screen.getAllByText("Active").length).toBeGreaterThan(0);
    expect(screen.queryByText("Edit Profile")).toBeNull();
    expect(screen.queryByText("Select Profile Picture")).toBeNull();
    expect(screen.queryByText("Business Document")).toBeNull();
    expect(screen.queryByText("Notifications")).toBeNull();
    expect(screen.queryByText("Revenue")).toBeNull();
    expect(apiClient.request).not.toHaveBeenCalled();
    expect(apiClient.upload).not.toHaveBeenCalled();

    await screen.unmount();
  });

  it("blocks customer and unauthenticated sessions", async () => {
    const apiClient = { raw: {} as ApiClient["raw"], request: jest.fn() as unknown as ApiClient["request"], upload: jest.fn() as unknown as ApiClient["upload"] };
    setSession("customer", apiClient);
    const customer = await renderWithProviders(<SalespersonProfileScreen />);
    expect(customer.getByTestId("salesperson-profile-denied")).toBeTruthy();
    expect(apiClient.request).not.toHaveBeenCalled();
    await customer.unmount();

    setSession("unauthenticated", apiClient);
    const unauth = await renderWithProviders(<SalespersonProfileScreen />);
    expect(unauth.getByTestId("salesperson-profile-denied")).toBeTruthy();
    expect(apiClient.request).not.toHaveBeenCalled();
    await unauth.unmount();
  });

  it("uses the reusable logout confirmation", async () => {
    setSession("salesperson");
    const screen = await renderWithProviders(<SalespersonProfileScreen />);

    await fireEvent.press(screen.getByLabelText("Logout"));
    expect(screen.getByText("Logout?")).toBeTruthy();
    expect(screen.getByText("Are you sure you want to log out of your account?")).toBeTruthy();

    await fireEvent.press(screen.getByLabelText("Cancel"));
    expect(mockSession.logout).not.toHaveBeenCalled();
    await screen.unmount();
  });
});
