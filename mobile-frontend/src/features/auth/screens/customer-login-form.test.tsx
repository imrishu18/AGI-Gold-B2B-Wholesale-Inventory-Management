import { act, fireEvent, render, waitFor, within } from "@testing-library/react-native";
import type React from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { useSession, type SessionContextValue } from "@/app/session";
import type { SessionRestoreResult } from "@/app/session/session-types";
import type { ApiClient } from "@/shared/api";
import { ThemeProvider } from "@/shared/theme";

import { loginCustomer } from "../api";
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

type Deferred<T> = {
  promise: Promise<T>;
  resolve: (value: T) => void;
};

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

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((promiseResolve) => {
    resolve = promiseResolve;
  });

  return { promise, resolve };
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

async function fillLogin(screen: CustomerLoginRender, identifier: string, password = "password123") {
  await fireEvent.changeText(screen.getByLabelText("Email or phone"), identifier);
  await fireEvent.changeText(screen.getByLabelText("Password"), password);
}

afterEach(() => {
  jest.clearAllMocks();
});

describe("CustomerLoginScreen form", () => {
  it("validates required fields", async () => {
    const screen = await renderCustomerLogin();

    expect(screen.getByLabelText("AGI GOLD")).toBeTruthy();
    expect(screen.getByTestId("customer-login-scroll").props.keyboardShouldPersistTaps).toBe("handled");
    expect(screen.getByTestId("customer-login-scroll").props.contentContainerStyle).toEqual(expect.objectContaining({ justifyContent: "flex-start" }));
    const authContent = within(screen.getByTestId("customer-login-scroll-content"));
    expect(authContent.getByLabelText("Create customer account")).toBeTruthy();
    expect(authContent.getByLabelText("Forgot password?")).toBeTruthy();
    expect(authContent.getByLabelText("Back to role selection")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Log in"));

    expect(await screen.findByText("Email or phone is required.")).toBeTruthy();
    expect(screen.getByText("Password must be 8 to 128 characters.")).toBeTruthy();
    expect(mockedLoginCustomer).not.toHaveBeenCalled();
  });

  it("validates email, phone and password rules", async () => {
    const screen = await renderCustomerLogin();

    await fillLogin(screen, "bad-email@", "12345678");
    await fireEvent.press(screen.getByLabelText("Log in"));

    expect(await screen.findByText("Enter a valid email address.")).toBeTruthy();
    expect(mockedLoginCustomer).not.toHaveBeenCalled();

    await fireEvent.changeText(screen.getByLabelText("Email or phone"), "123456");
    await fireEvent.changeText(screen.getByLabelText("Password"), "password123");
    await fireEvent.press(screen.getByLabelText("Log in"));

    expect(await screen.findByText("Phone must be 7 to 20 characters.")).toBeTruthy();
    expect(mockedLoginCustomer).not.toHaveBeenCalled();
  });

  it("toggles password visibility", async () => {
    const screen = await renderCustomerLogin();

    expect(screen.getByLabelText("Password").props.secureTextEntry).toBe(true);

    await fireEvent.press(screen.getByLabelText("Show password"));
    await waitFor(() => expect(screen.getByLabelText("Password").props.secureTextEntry).toBe(false));

    await fireEvent.press(screen.getByLabelText("Hide password"));
    await waitFor(() => expect(screen.getByLabelText("Password").props.secureTextEntry).toBe(true));
  });

  it("prevents duplicate submissions", async () => {
    const request = deferred<SessionRestoreResult>();
    const screen = await renderCustomerLogin();
    mockedLoginCustomer.mockReturnValue(request.promise);

    await fillLogin(screen, "customer@example.test");
    const loginButton = screen.getByLabelText("Log in");

    await act(async () => {
      const firstSubmit = loginButton.props.onClick?.();
      const secondSubmit = loginButton.props.onClick?.();

      expect(mockedLoginCustomer).toHaveBeenCalledTimes(1);

      request.resolve(successfulSession());
      await request.promise;
      await firstSubmit;
      await secondSubmit;
    });

    await waitFor(() => expect(screen.session.establishSession).toHaveBeenCalledTimes(1));
  });
});
