import { fireEvent, render } from "@testing-library/react-native";
import type React from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ThemeProvider } from "@/shared/theme";

import { RoleSelectionScreen } from "./role-selection-screen";
import { SalespersonLoginScreen } from "./salesperson-login-screen";

jest.mock("@/app/session", () => {
  const actual = jest.requireActual("@/app/session");
  return { ...actual, useSession: () => ({ state: { status: "UNAUTHENTICATED", user: null, isRefreshing: false }, apiClient: {}, logout: jest.fn(), refreshAccessToken: jest.fn(), establishSession: jest.fn(), enterSalespersonPending: jest.fn(), enterSalespersonBlocked: jest.fn(), getAccessToken: jest.fn() }) };
});

function TestProviders({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <SafeAreaProvider>{children}</SafeAreaProvider>
    </ThemeProvider>
  );
}

function createNavigation() {
  return {
    navigate: jest.fn(),
    reset: jest.fn(),
    goBack: jest.fn(),
    canGoBack: jest.fn(() => false),
    setOptions: jest.fn(),
    addListener: jest.fn(() => jest.fn()),
  };
}

async function renderRoleSelection() {
  const navigation = createNavigation();
  const screen = await render(
    <TestProviders>
      <RoleSelectionScreen navigation={navigation as never} route={{ key: "RoleSelection", name: "RoleSelection" } as never} />
    </TestProviders>,
  );

  return { ...screen, navigation };
}

afterEach(() => {
  jest.clearAllMocks();
});

describe("RoleSelectionScreen", () => {
  it("navigates customers to customer login", async () => {
    const screen = await renderRoleSelection();

    expect(screen.getByLabelText("AGI GOLD")).toBeTruthy();
    expect(screen.getByTestId("role-selection-scroll").props.contentContainerStyle).toEqual(expect.objectContaining({ justifyContent: "flex-start" }));
    expect(screen.getByText("Welcome to AGI GOLD")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Customer"));

    expect(screen.navigation.navigate).toHaveBeenCalledWith("CustomerLogin");
  });

  it("navigates salespersons to salesperson login", async () => {
    const role = await renderRoleSelection();

    expect(role.getByText("Manage customers and place orders after admin approval.")).toBeTruthy();
    await fireEvent.press(role.getByLabelText("Salesperson"));

    expect(role.navigation.navigate).toHaveBeenCalledWith("SalespersonLogin");

    await role.unmount();
    const navigation = createNavigation();
    const login = await render(
      <TestProviders>
        <SalespersonLoginScreen navigation={navigation as never} route={{ key: "SalespersonLogin", name: "SalespersonLogin" } as never} />
      </TestProviders>,
    );

    expect(login.getByText("Salesperson login")).toBeTruthy();
  });
});
