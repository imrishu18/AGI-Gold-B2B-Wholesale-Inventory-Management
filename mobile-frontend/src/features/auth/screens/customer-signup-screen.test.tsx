import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import type React from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { useSession, type SessionContextValue } from "@/app/session";
import type { SessionRestoreResult } from "@/app/session/session-types";
import type { ApiClient, NormalizedError } from "@/shared/api";
import { ThemeProvider } from "@/shared/theme";

import { signupCustomer } from "../api";
import type { CustomerSignupInput } from "../api/customer-signup-api";
import { CustomerLoginScreen } from "./customer-login-screen";
import { CustomerSignupScreen } from "./customer-signup-screen";

jest.mock("@/app/session", () => {
  const actual = jest.requireActual("@/app/session");
  return { ...actual, useSession: jest.fn() };
});

jest.mock("../api", () => {
  const actual = jest.requireActual("../api");
  return { ...actual, signupCustomer: jest.fn() };
});

const mockedUseSession = useSession as jest.MockedFunction<typeof useSession>;
const mockedSignupCustomer = signupCustomer as jest.MockedFunction<typeof signupCustomer>;

type SignupRender = Awaited<ReturnType<typeof renderSignup>>;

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
    user: { id: "customer-1", name: "Sri Ram Hardware", email: "owner@example.test", role: "customer", isActive: true },
    tokens: { accessToken: "access-token", refreshToken: "refresh-token" },
  };
}

function normalizedError(kind: NormalizedError["kind"], fieldErrors: NormalizedError["fieldErrors"] = []): NormalizedError {
  return { kind, message: "Request failed", fieldErrors, retryable: false };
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

async function renderSignup() {
  const navigation = createNavigation();
  const session = createSessionMock();
  mockedUseSession.mockReturnValue(session);
  mockedSignupCustomer.mockResolvedValue(successfulSession());

  const screen = await render(
    <TestProviders>
      <CustomerSignupScreen navigation={navigation as never} route={{ key: "CustomerSignup", name: "CustomerSignup" } as never} />
    </TestProviders>,
  );

  return { ...screen, navigation, session };
}

async function fillValidSignup(screen: SignupRender, panOrGst = "") {
  await fireEvent.changeText(screen.getByLabelText("Name / Shop Name"), " Sri Ram Hardware ");
  await fireEvent.changeText(screen.getByLabelText("Phone"), "9876543210");
  await fireEvent.changeText(screen.getByLabelText("Email"), " OWNER@Example.Test ");
  if (panOrGst) await fireEvent.changeText(screen.getByLabelText("PAN/GST Number"), panOrGst);
  await fireEvent.changeText(screen.getByLabelText("Password"), "password123");
  await fireEvent.changeText(screen.getByLabelText("Confirm Password"), "password123");
}

async function submitValidSignup(screen: SignupRender, panOrGst = "") {
  await fillValidSignup(screen, panOrGst);
  await fireEvent.press(screen.getByLabelText("Create Account"));
}

afterEach(() => {
  jest.clearAllMocks();
});

describe("CustomerSignupScreen", () => {
  it("renders approved fields and omits prohibited fields with important accessibility labels", async () => {
    const screen = await renderSignup();

    expect(screen.getByLabelText("AGI GOLD")).toBeTruthy();
    expect(screen.getByLabelText("Name / Shop Name")).toBeTruthy();
    expect(screen.getByLabelText("Phone")).toBeTruthy();
    expect(screen.getByLabelText("Email")).toBeTruthy();
    expect(screen.getByLabelText("PAN/GST Number")).toBeTruthy();
    expect(screen.getByLabelText("Password")).toBeTruthy();
    expect(screen.getByLabelText("Confirm Password")).toBeTruthy();
    expect(screen.getByText("Business information")).toBeTruthy();
    expect(screen.getByText("Account security")).toBeTruthy();
    const scrollView = screen.getByTestId("customer-signup-scroll");
    expect(scrollView.props.keyboardShouldPersistTaps).toBe("handled");
    expect(scrollView.props.keyboardDismissMode).toBe("on-drag");
    expect(scrollView.props.showsVerticalScrollIndicator).toBe(false);
    expect(screen.getByLabelText("Create Account")).toBeTruthy();
    expect(screen.getByText("Already have an account?")).toBeTruthy();
    expect(screen.getByLabelText("Sign in")).toBeTruthy();
    expect(screen.queryByLabelText("Address")).toBeNull();
    expect(screen.queryByLabelText("Payment information")).toBeNull();
    expect(screen.queryByLabelText("Customer category")).toBeNull();
    expect(screen.queryByLabelText("Delivery preferences")).toBeNull();
  });

  it("navigates from customer login to signup and returns to login", async () => {
    const loginNavigation = createNavigation();
    mockedUseSession.mockReturnValue(createSessionMock());
    const login = await render(
      <TestProviders>
        <CustomerLoginScreen navigation={loginNavigation as never} route={{ key: "CustomerLogin", name: "CustomerLogin" } as never} />
      </TestProviders>,
    );

    await fireEvent.press(login.getByLabelText("Create customer account"));
    expect(loginNavigation.navigate).toHaveBeenCalledWith("CustomerSignup");

    await login.unmount();
    const signup = await renderSignup();
    await fireEvent.press(signup.getByLabelText("Sign in"));
    expect(signup.navigation.navigate).toHaveBeenCalledWith("CustomerLogin");
  });

  it("validates required fields", async () => {
    const screen = await renderSignup();

    await fireEvent.press(screen.getByLabelText("Create Account"));

    expect(await screen.findByText("Name / shop name must be 2 to 100 characters.")).toBeTruthy();
    expect(screen.getByText("Phone must be 7 to 20 characters.")).toBeTruthy();
    expect(screen.getByText("Enter a valid email address.")).toBeTruthy();
    expect(screen.getByText("Password must be 8 to 128 characters.")).toBeTruthy();
    expect(screen.getByText("Confirm password is required.")).toBeTruthy();
    expect(mockedSignupCustomer).not.toHaveBeenCalled();
  });

  it("validates invalid email, phone, password and password mismatch", async () => {
    const screen = await renderSignup();

    await fireEvent.changeText(screen.getByLabelText("Name / Shop Name"), "Shop");
    await fireEvent.changeText(screen.getByLabelText("Phone"), "123456");
    await fireEvent.changeText(screen.getByLabelText("Email"), "bad-email@");
    await fireEvent.changeText(screen.getByLabelText("Password"), "short");
    await fireEvent.changeText(screen.getByLabelText("Confirm Password"), "different-password");
    await fireEvent.press(screen.getByLabelText("Create Account"));

    expect(await screen.findByText("Phone must be 7 to 20 characters.")).toBeTruthy();
    expect(screen.getByText("Enter a valid email address.")).toBeTruthy();
    expect(screen.getByText("Password must be 8 to 128 characters.")).toBeTruthy();
    expect(screen.getByText("Passwords must match.")).toBeTruthy();
    expect(mockedSignupCustomer).not.toHaveBeenCalled();
  });

  it("keeps PAN/GST optional and omits empty optional values", async () => {
    const screen = await renderSignup();

    await submitValidSignup(screen);

    await waitFor(() => expect(mockedSignupCustomer).toHaveBeenCalledWith(screen.session.apiClient, {
      name: "Sri Ram Hardware",
      phone: "9876543210",
      email: "owner@example.test",
      password: "password123",
    } satisfies CustomerSignupInput));
  });

  it("submits a normalized request payload with PAN/GST when provided", async () => {
    const screen = await renderSignup();

    await submitValidSignup(screen, " 29ABCDE1234F1Z5 ");

    await waitFor(() => expect(mockedSignupCustomer).toHaveBeenCalledWith(screen.session.apiClient, {
      name: "Sri Ram Hardware",
      phone: "9876543210",
      email: "owner@example.test",
      password: "password123",
      panOrGst: "29ABCDE1234F1Z5",
    } satisfies CustomerSignupInput));
  });

  it("establishes a customer session and resets auth navigation after successful signup", async () => {
    const restored = successfulSession();
    const screen = await renderSignup();
    mockedSignupCustomer.mockResolvedValue(restored);

    await submitValidSignup(screen);

    await waitFor(() => expect(screen.session.establishSession).toHaveBeenCalledWith(restored));
    expect(screen.navigation.reset).toHaveBeenCalledWith({ index: 0, routes: [{ name: "RoleSelection" }] });
  });

  it("maps backend validation errors to fields", async () => {
    const screen = await renderSignup();
    mockedSignupCustomer.mockRejectedValue(normalizedError("validation", [{ path: "body.email", message: "Email already invalid" }]));

    await submitValidSignup(screen);

    expect(await screen.findByText("Email already invalid")).toBeTruthy();
    expect(screen.getByText("Request failed")).toBeTruthy();
    expect(screen.session.establishSession).not.toHaveBeenCalled();
  });

  it("handles conflict, rate-limit, network, timeout, server and malformed-response errors", async () => {
    const cases: [NormalizedError["kind"], string][] = [
      ["conflict", "A customer with this phone, email or PAN/GST already exists."],
      ["rate_limit", "Too many attempts. Please try again later."],
      ["network", "Network error. Check your connection and try again."],
      ["timeout", "The request timed out. Please try again."],
      ["server", "Signup is temporarily unavailable. Please try again later."],
      ["unknown", "We could not create your account. Please try again."],
    ];

    for (const [kind, message] of cases) {
      const screen = await renderSignup();
      mockedSignupCustomer.mockRejectedValue(normalizedError(kind));

      await submitValidSignup(screen);

      expect(await screen.findByText(message)).toBeTruthy();
      expect(screen.session.establishSession).not.toHaveBeenCalled();
      await screen.unmount();
      jest.clearAllMocks();
    }
  });

  it("prevents duplicate signup requests", async () => {
    const request = deferred<SessionRestoreResult>();
    const screen = await renderSignup();
    mockedSignupCustomer.mockReturnValue(request.promise);

    await fillValidSignup(screen);
    const signupButton = screen.getByLabelText("Create Account");

    await act(async () => {
      const firstSubmit = signupButton.props.onClick?.();
      const secondSubmit = signupButton.props.onClick?.();

      expect(mockedSignupCustomer).toHaveBeenCalledTimes(1);

      request.resolve(successfulSession());
      await request.promise;
      await firstSubmit;
      await secondSubmit;
    });

    await waitFor(() => expect(screen.session.establishSession).toHaveBeenCalledTimes(1));
  });
});
