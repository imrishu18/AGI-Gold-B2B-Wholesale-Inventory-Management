import { fireEvent, render, waitFor } from "@testing-library/react-native";
import type React from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { useSession, type SessionContextValue } from "@/app/session";
import type { SessionRestoreResult } from "@/app/session/session-types";
import type { ApiClient, NormalizedError } from "@/shared/api";
import { ThemeProvider } from "@/shared/theme";

import { loginCustomer } from "../api";
import type { CustomerLoginInput } from "../api/customer-login-api";
import { CustomerLoginScreen } from "./customer-login-screen";

jest.mock("@/app/session", () => {
  const actual = jest.requireActual("@/app/session");
  return { ...actual, useSession: jest.fn() };
});

jest.mock("../api", () => {
  const actual = jest.requireActual("../api");
  return { ...actual, loginCustomer: jest.fn() };
});

const mockedUseSession = useSession as jest.MockedFunction<typeof useSession>;
const mockedLoginCustomer = loginCustomer as jest.MockedFunction<typeof loginCustomer>;

type CustomerLoginRender = Awaited<ReturnType<typeof renderCustomerLogin>>;

function TestProviders({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <SafeAreaProvider>{children}</SafeAreaProvider>
    </ThemeProvider>
  );
}

function successfulSession(): SessionRestoreResult {
  return {
    user: { id: "customer-1", email: "customer@example.test", role: "customer", isActive: true },
    tokens: { accessToken: "access-token", refreshToken: "refresh-token" },
  };
}

function normalizedError(kind: NormalizedError["kind"]): NormalizedError {
  return { kind, message: "Request failed", status: undefined, fieldErrors: [], retryable: false };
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

async function renderCustomerLogin() {
  const navigation = createNavigation();
  const session = createSessionMock();
  mockedUseSession.mockReturnValue(session);
  mockedLoginCustomer.mockResolvedValue(successfulSession());

  const screen = await render(
    <TestProviders>
      <CustomerLoginScreen navigation={navigation as never} route={{ key: "CustomerLogin", name: "CustomerLogin" } as never} />
    </TestProviders>,
  );

  return { ...screen, navigation, session };
}

async function submitValidLogin(screen: CustomerLoginRender, identifier: string) {
  await fireEvent.changeText(screen.getByLabelText("Email or phone"), identifier);
  await fireEvent.changeText(screen.getByLabelText("Password"), "password123");
  await fireEvent.press(screen.getByLabelText("Log in"));
}

afterEach(() => {
  jest.clearAllMocks();
});

describe("CustomerLoginScreen submit", () => {
  it("sends email login payloads", async () => {
    const screen = await renderCustomerLogin();

    await submitValidLogin(screen, " Customer@Example.Test ");

    await waitFor(() => expect(mockedLoginCustomer).toHaveBeenCalledWith(screen.session.apiClient, {
      email: "customer@example.test",
      password: "password123",
    } satisfies CustomerLoginInput));
  });

  it("sends phone login payloads", async () => {
    const screen = await renderCustomerLogin();

    await submitValidLogin(screen, "9876543210");

    await waitFor(() => expect(mockedLoginCustomer).toHaveBeenCalledWith(screen.session.apiClient, {
      phone: "9876543210",
      password: "password123",
    } satisfies CustomerLoginInput));
  });

  it("establishes a session after successful login", async () => {
    const restored = successfulSession();
    mockedLoginCustomer.mockResolvedValue(restored);
    const screen = await renderCustomerLogin();

    await submitValidLogin(screen, "customer@example.test");

    await waitFor(() => expect(screen.session.establishSession).toHaveBeenCalledWith(restored));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("displays invalid credentials", async () => {
    const screen = await renderCustomerLogin();
    mockedLoginCustomer.mockRejectedValue(normalizedError("authentication"));

    await submitValidLogin(screen, "customer@example.test");

    expect(await screen.findByText("Invalid email, phone or password.")).toBeTruthy();
    expect(screen.session.establishSession).not.toHaveBeenCalled();
  });

  it("displays network errors", async () => {
    const screen = await renderCustomerLogin();
    mockedLoginCustomer.mockRejectedValue(normalizedError("network"));

    await submitValidLogin(screen, "customer@example.test");

    expect(await screen.findByText("Network error. Check your connection and try again.")).toBeTruthy();
    expect(screen.session.establishSession).not.toHaveBeenCalled();
  });

  it("displays rate-limit errors", async () => {
    const screen = await renderCustomerLogin();
    mockedLoginCustomer.mockRejectedValue(normalizedError("rate_limit"));

    await submitValidLogin(screen, "customer@example.test");

    expect(await screen.findByText("Too many attempts. Please try again later.")).toBeTruthy();
    expect(screen.session.establishSession).not.toHaveBeenCalled();
  });

  it("handles malformed responses", async () => {
    const screen = await renderCustomerLogin();
    mockedLoginCustomer.mockRejectedValue(normalizedError("unknown"));

    await submitValidLogin(screen, "customer@example.test");

    expect(await screen.findByText("We could not sign you in. Please try again.")).toBeTruthy();
    expect(screen.session.establishSession).not.toHaveBeenCalled();
  });
});
