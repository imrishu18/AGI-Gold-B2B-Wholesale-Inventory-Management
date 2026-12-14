import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { useState, type ReactNode } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ConnectivityProvider } from "../providers";
import { SalespersonCustomerProvider } from "@/features/customers";
import type { ConnectivitySnapshot } from "../providers";
import { theme, ThemeProvider } from "@/shared/theme";
import { useSession, type SessionContextValue } from "@/app/session";
import type { ApiClient } from "@/shared/api";
import type { RootAppState } from "./navigation-types";
import { AppTabButton, RootNavigator, TAB_ANDROID_RIPPLE } from "./root-navigator";

jest.mock("@/features/home", () => {
  const React = require("react");
  const { Pressable, Text, View } = require("react-native");
  return {
    HomeScreen: ({ onOpenNotifications }: { onOpenNotifications?: () => void }) => React.createElement(
      View,
      null,
      React.createElement(Text, null, "Home screen mock"),
      onOpenNotifications
        ? React.createElement(Pressable, { accessibilityLabel: "Mock open notifications", accessibilityRole: "button", onPress: onOpenNotifications }, React.createElement(Text, null, "Open notifications mock"))
        : null,
    ),
  };
});
jest.mock("@/features/notifications", () => {
  const React = jest.requireActual<typeof import("react")>("react");
  const { Pressable, Text } = jest.requireActual<typeof import("react-native")>("react-native");
  return {
    NotificationsScreen: ({ onBack }: { onBack: () => void }) => React.createElement(Pressable, { accessibilityLabel: "Mock notifications back", accessibilityRole: "button", onPress: onBack }, React.createElement(Text, null, "Notifications screen mock")),
  };
});
jest.mock("@/features/products", () => {
  const React = require("react");
  const { Pressable, Text } = require("react-native");
  return {
    ProductListScreen: ({ onOpenProduct }: { onOpenProduct: (productId: string) => void }) =>
      React.createElement(Pressable, { accessibilityLabel: "Mock open product", accessibilityRole: "button", onPress: () => onOpenProduct("product-1") }, React.createElement(Text, null, "Products list mock")),
    ProductDetailScreen: ({ productId, onBack }: { productId?: string | null; onBack: () => void }) =>
      React.createElement(Pressable, { accessibilityLabel: "Mock back", accessibilityRole: "button", onPress: onBack }, React.createElement(Text, null, `Detail ${productId ?? "missing"}`)),
  };
});
jest.mock("@/app/session", () => {
  const actual = jest.requireActual("@/app/session");
  return { ...actual, useSession: jest.fn() };
});

const mockedUseSession = useSession as jest.MockedFunction<typeof useSession>;

function createSessionMock(): SessionContextValue {
  return {
    state: { status: "UNAUTHENTICATED", user: null, isRefreshing: false },
    apiClient: {} as ApiClient,
    logout: jest.fn(async () => undefined),
    refreshAccessToken: jest.fn(async () => "access-token"),
    establishSession: jest.fn(async () => undefined),
    enterSalespersonPending: jest.fn(async () => undefined),
    enterSalespersonBlocked: jest.fn(async () => undefined),
    getAccessToken: jest.fn(() => null),
  };
}

function createCartApiClient(totalQuantity = 0): ApiClient {
  return {
    raw: {} as ApiClient["raw"],
    upload: jest.fn() as ApiClient["upload"],
    request: jest.fn(async (_config: { url: string }, schema: { parse(value: unknown): unknown }) => ({
      success: true as const,
      message: "ok",
      data: schema.parse({
        cart: {
          id: null,
          userId: "customer-1",
          userType: "customer",
          items: [],
          totalQuantity,
          totalAmount: 0,
        },
      }),
    })) as unknown as ApiClient["request"],
  };
}

function createAuthenticatedCustomerSession(totalQuantity = 0): SessionContextValue {
  return {
    ...createSessionMock(),
    state: { status: "AUTHENTICATED_CUSTOMER", user: { id: "customer-1", role: "customer", isActive: true, name: "Sri Ram" }, isRefreshing: false },
    apiClient: createCartApiClient(totalQuantity),
  };
}

const onlineConnectivity: ConnectivitySnapshot = {
  isConnected: true,
  isInternetReachable: true,
  isInternetReachableKnown: true,
  isOffline: false,
  isLoading: false,
};

function createTestQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        gcTime: Infinity,
      },
      mutations: {
        retry: false,
        gcTime: 0,
      },
    },
  });
}

beforeEach(() => {
  mockedUseSession.mockReturnValue(createSessionMock());
});

function NavigationTestProviders({ children, queryClient }: { children: ReactNode; queryClient: QueryClient }) {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider>
        <SafeAreaProvider>
          <ConnectivityProvider initialState={onlineConnectivity}>
            <QueryClientProvider client={queryClient}>
              <SalespersonCustomerProvider>{children}</SalespersonCustomerProvider>
            </QueryClientProvider>
          </ConnectivityProvider>
        </SafeAreaProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}

async function renderRoot(children: ReactNode) {
  const queryClient = createTestQueryClient();
  const screen = await render(<NavigationTestProviders queryClient={queryClient}>{children}</NavigationTestProviders>);
  return { ...screen, queryClient };
}

async function cleanupRoot(screen: Awaited<ReturnType<typeof renderRoot>>) {
  await waitFor(() => expect(screen.queryClient.isFetching()).toBe(0));
  await waitFor(() => expect(screen.queryClient.isMutating()).toBe(0));
  await screen.unmount();
  screen.queryClient.clear();
}

function StatusHarness({ initialState }: { initialState: RootAppState }) {
  const [state, setState] = useState<RootAppState>(initialState);

  return <RootNavigator appState={state} onClearSession={() => setState("UNAUTHENTICATED")} />;
}

describe("root navigation state rendering", () => {
  it("renders role selection for unauthenticated state", async () => {
    const screen = await renderRoot(<RootNavigator appState="UNAUTHENTICATED" />);
    try {
      expect(screen.getByText("Welcome to AGI GOLD")).toBeTruthy();
    } finally {
      await cleanupRoot(screen);
    }
  });

  it("prevents protected-screen flash during bootstrap", async () => {
    const screen = await renderRoot(<RootNavigator appState="BOOTSTRAPPING" />);
    try {
      expect(screen.getByText("Starting AGI GOLD")).toBeTruthy();
      expect(screen.queryByText("Welcome to AGI GOLD")).toBeNull();
      expect(screen.queryByText("Home")).toBeNull();
    } finally {
      await cleanupRoot(screen);
    }
  });

  it("renders protected tabs for authenticated customers", async () => {
    const screen = await renderRoot(<RootNavigator appState="AUTHENTICATED_CUSTOMER" />);
    try {
      expect(screen.getAllByText("Home").length).toBeGreaterThan(0);
    } finally {
      await cleanupRoot(screen);
    }
  });

  it("renders protected tabs for active salespersons", async () => {
    const screen = await renderRoot(<RootNavigator appState="AUTHENTICATED_SALESPERSON_ACTIVE" />);
    try {
      expect(screen.getAllByText("Home").length).toBeGreaterThan(0);
    } finally {
      await cleanupRoot(screen);
    }
  });

  it("renders the authenticated bottom tabs in the exact approved order", async () => {
    const screen = await renderRoot(<RootNavigator appState="AUTHENTICATED_CUSTOMER" />);
    try {
      const labels = ["Home tab", "Products tab", "Cart tab", "Orders tab", "Profile tab"];
      const indexes = labels.map((label) => screen.getByLabelText(label).props.accessibilityLabel);

      expect(indexes).toEqual(labels);
      expect(screen.queryByLabelText("Admin tab")).toBeNull();
      expect(screen.queryByLabelText("Payment tab")).toBeNull();
      expect(screen.queryByLabelText("Delivery Tracking tab")).toBeNull();
    } finally {
      await cleanupRoot(screen);
    }
  });

  it("renders real tab icon components for all approved tabs", async () => {
    const screen = await renderRoot(<RootNavigator appState="AUTHENTICATED_CUSTOMER" />);
    try {
      expect(screen.getAllByTestId("tab-icon-home").length).toBeGreaterThan(0);
      expect(screen.getAllByTestId("tab-icon-products").length).toBeGreaterThan(0);
      expect(screen.getAllByTestId("tab-icon-cart").length).toBeGreaterThan(0);
      expect(screen.getAllByTestId("tab-icon-orders").length).toBeGreaterThan(0);
      expect(screen.getAllByTestId("tab-icon-profile").length).toBeGreaterThan(0);
      expect(screen.queryByText("H")).toBeNull();
      expect(screen.queryByText("P")).toBeNull();
      expect(screen.queryByText("C")).toBeNull();
      expect(screen.queryByText("O")).toBeNull();
    } finally {
      await cleanupRoot(screen);
    }
  });
  it("starts authenticated sessions on the Home tab", async () => {
    const screen = await renderRoot(<RootNavigator appState="AUTHENTICATED_CUSTOMER" />);
    try {
      expect(screen.getByText("Home screen mock")).toBeTruthy();
      expect(screen.queryByText("Products")).toBeTruthy();
    } finally {
      await cleanupRoot(screen);
    }
  });



  it("uses a bounded non-borderless ripple in the custom tab button", async () => {
    const screen = await render(
      <ThemeProvider>
        <AppTabButton testID="bounded-tab-button"><></></AppTabButton>
      </ThemeProvider>,
    );
    expect(screen.getByTestId("bounded-tab-button")).toBeTruthy();
    expect(TAB_ANDROID_RIPPLE).toMatchObject({ borderless: false, color: theme.colors.primaryLight });
    expect(TAB_ANDROID_RIPPLE.color).not.toBe("black");
    expect(TAB_ANDROID_RIPPLE.color).not.toBe("#000000");
  });
  it("opens the authenticated customer Cart tab with the real Cart screen", async () => {
    mockedUseSession.mockReturnValue(createAuthenticatedCustomerSession());
    const screen = await renderRoot(<RootNavigator appState="AUTHENTICATED_CUSTOMER" />);
    try {
      const labels = ["Home tab", "Products tab", "Cart tab", "Orders tab", "Profile tab"];
      expect(labels.map((label) => screen.getByLabelText(label).props.accessibilityLabel)).toEqual(labels);
      await fireEvent.press(screen.getByLabelText("Cart tab"));
      expect(await screen.findByTestId("customer-cart-screen")).toBeTruthy();
      expect(screen.getByText("Your cart is empty")).toBeTruthy();
      expect(screen.queryByText("Sign in required")).toBeNull();
      expect(screen.queryByText("Temporary typed placeholder for the foundation phase.")).toBeNull();
    } finally {
      await cleanupRoot(screen);
    }
  });

  it("shows the backend cart quantity on the Cart tab badge", async () => {
    mockedUseSession.mockReturnValue(createAuthenticatedCustomerSession(3));
    const screen = await renderRoot(<RootNavigator appState="AUTHENTICATED_CUSTOMER" />);
    try {
      expect(await screen.findByText("3")).toBeTruthy();
    } finally {
      await cleanupRoot(screen);
    }
  });

  it("opens customer Notifications from Home and supports back through the root stack", async () => {
    const screen = await renderRoot(<RootNavigator appState="AUTHENTICATED_CUSTOMER" />);
    try {
      await fireEvent.press(screen.getByLabelText("Mock open notifications"));
      expect(await screen.findByText("Notifications screen mock")).toBeTruthy();

      await fireEvent.press(screen.getByLabelText("Mock notifications back"));
      await waitFor(() => expect(screen.getByText("Home screen mock")).toBeTruthy());
    } finally {
      await cleanupRoot(screen);
    }
  });


  it("opens Product Detail from Products with only the productId route param and supports back", async () => {
    const screen = await renderRoot(<RootNavigator appState="AUTHENTICATED_CUSTOMER" />);
    try {
      await fireEvent.press(screen.getByLabelText("Products tab"));
      expect(await screen.findByText("Products list mock")).toBeTruthy();

      await fireEvent.press(screen.getByLabelText("Mock open product"));
      expect(await screen.findByText("Detail product-1")).toBeTruthy();
      expect(screen.queryByText("Temporary typed placeholder for the foundation phase.")).toBeNull();

      await fireEvent.press(screen.getByLabelText("Mock back"));
      await waitFor(() => expect(screen.getByText("Products list mock")).toBeTruthy());
    } finally {
      await cleanupRoot(screen);
    }
  });

  it("renders final pending hard-stop state without tabs or protected content", async () => {
    const screen = await renderRoot(<RootNavigator appState="SALESPERSON_PENDING_INFORMATION" />);
    try {
      expect(screen.getByLabelText("Approval pending status")).toBeTruthy();
      expect(screen.getByText("Approval Pending")).toBeTruthy();
      expect(screen.getByText("Your salesperson account has been created. Admin approval is required before you can use the app.")).toBeTruthy();
      expect(screen.getByText("Protected app features are unavailable until approval is complete.")).toBeTruthy();
      expect(screen.getByLabelText("Return to Salesperson Login")).toBeTruthy();
      expect(screen.queryByText("Home")).toBeNull();
      expect(screen.queryByText("Products")).toBeNull();
      expect(screen.queryByText("Cart")).toBeNull();
    } finally {
      await cleanupRoot(screen);
    }
  });

  it("renders final blocked hard-stop state without tabs or protected content", async () => {
    const screen = await renderRoot(<RootNavigator appState="SALESPERSON_BLOCKED" />);
    try {
      expect(screen.getByLabelText("Account unavailable status")).toBeTruthy();
      expect(screen.getByText("Account Unavailable")).toBeTruthy();
      expect(screen.getByText("This salesperson account cannot use the app right now.")).toBeTruthy();
      expect(screen.getByText("Protected app features remain unavailable. Please return to login when your account status changes.")).toBeTruthy();
      expect(screen.getByLabelText("Return to Salesperson Login")).toBeTruthy();
      expect(screen.queryByText("Home")).toBeNull();
      expect(screen.queryByText("Products")).toBeNull();
      expect(screen.queryByText("Cart")).toBeNull();
    } finally {
      await cleanupRoot(screen);
    }
  });

  it("returns from pending state to salesperson login without exposing protected history", async () => {
    const screen = await renderRoot(<StatusHarness initialState="SALESPERSON_PENDING_INFORMATION" />);
    try {
      await fireEvent.press(screen.getByLabelText("Return to Salesperson Login"));

      await waitFor(() => expect(screen.getByText("Salesperson login")).toBeTruthy());
      expect(screen.queryByText("Approval Pending")).toBeNull();
      expect(screen.queryByText("Home")).toBeNull();
    } finally {
      await cleanupRoot(screen);
    }
  });

  it("returns from blocked state to salesperson login without exposing protected history", async () => {
    const screen = await renderRoot(<StatusHarness initialState="SALESPERSON_BLOCKED" />);
    try {
      await fireEvent.press(screen.getByLabelText("Return to Salesperson Login"));

      await waitFor(() => expect(screen.getByText("Salesperson login")).toBeTruthy());
      expect(screen.queryByText("Account Unavailable")).toBeNull();
      expect(screen.queryByText("Home")).toBeNull();
    } finally {
      await cleanupRoot(screen);
    }
  });

  it("renders pending and blocked states with distinct content", async () => {
    const pending = await renderRoot(<RootNavigator appState="SALESPERSON_PENDING_INFORMATION" />);
    try {
      expect(pending.getByText("Approval Pending")).toBeTruthy();
      expect(pending.queryByText("Account Unavailable")).toBeNull();
    } finally {
      await cleanupRoot(pending);
    }

    const blocked = await renderRoot(<RootNavigator appState="SALESPERSON_BLOCKED" />);
    try {
      expect(blocked.getByText("Account Unavailable")).toBeTruthy();
      expect(blocked.queryByText("Approval Pending")).toBeNull();
    } finally {
      await cleanupRoot(blocked);
    }
  });

  it("renders session-expired reset state without protected history", async () => {
    const screen = await renderRoot(<RootNavigator appState="SESSION_EXPIRED" />);
    try {
      expect(screen.getByText("Session expired")).toBeTruthy();
      expect(screen.queryByText("Home")).toBeNull();
    } finally {
      await cleanupRoot(screen);
    }
  });
});
