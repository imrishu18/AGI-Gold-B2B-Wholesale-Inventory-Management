import { act, fireEvent, render, waitFor, within } from "@testing-library/react-native";
import type React from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { useSession, type SessionContextValue } from "@/app/session";
import type { SessionRestoreResult } from "@/app/session/session-types";
import type { ApiClient, NormalizedError } from "@/shared/api";
import { ThemeProvider } from "@/shared/theme";

import { loginSalesperson } from "../api";
import type { SalespersonLoginInput } from "../api/salesperson-login-api";
import { SalespersonLoginScreen } from "./salesperson-login-screen";

jest.mock("@/app/session", () => {
  const actual = jest.requireActual("@/app/session");
  return { ...actual, useSession: jest.fn() };
});

jest.mock("../api", () => {
  const actual = jest.requireActual("../api");
  return { ...actual, loginSalesperson: jest.fn() };
});

const mockedUseSession = useSession as jest.MockedFunction<typeof useSession>;
const mockedLoginSalesperson = loginSalesperson as jest.MockedFunction<typeof loginSalesperson>;

type SalespersonLoginRender = Awaited<ReturnType<typeof renderSalespersonLogin>>;

type Deferred<T> = { promise: Promise<T>; resolve: (value: T) => void };

function TestProviders({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <SafeAreaProvider>{children}</SafeAreaProvider>
    </ThemeProvider>
  );
}

function successfulSession(): SessionRestoreResult {
  return {
    user: { id: "salesperson-1", email: "sales@example.test", role: "salesperson", status: "active", isActive: true },
    tokens: { accessToken: "access-token", refreshToken: "refresh-token" },
  };
}

function normalizedError(kind: NormalizedError["kind"], message = "Request failed", fieldErrors: NormalizedError["fieldErrors"] = []): NormalizedError {
  return { kind, message, fieldErrors, retryable: false };
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((promiseResolve) => { resolve = promiseResolve; });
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

async function renderSalespersonLogin() {
  const navigation = createNavigation();
  const session = createSessionMock();
  mockedUseSession.mockReturnValue(session);
  mockedLoginSalesperson.mockResolvedValue(successfulSession());

  const screen = await render(
    <TestProviders>
      <SalespersonLoginScreen navigation={navigation as never} route={{ key: "SalespersonLogin", name: "SalespersonLogin" } as never} />
    </TestProviders>,
  );

  return { ...screen, navigation, session };
}

async function fillLogin(screen: SalespersonLoginRender, identifier = "sales@example.test", password = "password123") {
  await fireEvent.changeText(screen.getByLabelText("Email or phone"), identifier);
  await fireEvent.changeText(screen.getByLabelText("Password"), password);
}

async function submitValidLogin(screen: SalespersonLoginRender, identifier = "sales@example.test") {
  await fillLogin(screen, identifier);
  await fireEvent.press(screen.getByLabelText("Log in"));
}

afterEach(() => {
  jest.clearAllMocks();
});

describe("SalespersonLoginScreen", () => {
  it("renders approved fields, helper text and no admin option", async () => {
    const screen = await renderSalespersonLogin();

    expect(screen.getByLabelText("AGI GOLD")).toBeTruthy();
    expect(screen.getByTestId("salesperson-login-scroll").props.keyboardShouldPersistTaps).toBe("handled");
    expect(screen.getByTestId("salesperson-login-scroll").props.contentContainerStyle).toEqual(expect.objectContaining({ justifyContent: "flex-start" }));
    expect(screen.getByText("Salesperson login")).toBeTruthy();
    expect(screen.getByText("Salesperson access works only after admin approval.")).toBeTruthy();
    expect(screen.getByLabelText("Email or phone")).toBeTruthy();
    expect(screen.getByLabelText("Password")).toBeTruthy();
    expect(screen.getByLabelText("Show password")).toBeTruthy();
    expect(screen.getByLabelText("Log in")).toBeTruthy();
    expect(screen.getByLabelText("Create salesperson account")).toBeTruthy();
    expect(screen.getByLabelText("Forgot password?")).toBeTruthy();
    expect(screen.getByLabelText("Back to role selection")).toBeTruthy();
    const authContent = within(screen.getByTestId("salesperson-login-scroll-content"));
    expect(authContent.getByLabelText("Create salesperson account")).toBeTruthy();
    expect(authContent.getByLabelText("Forgot password?")).toBeTruthy();
    expect(authContent.getByLabelText("Back to role selection")).toBeTruthy();
    expect(screen.queryByLabelText("Admin login")).toBeNull();
    expect(screen.queryByLabelText("Create admin account")).toBeNull();
  });

  it("navigates to role selection, salesperson signup and forgot password", async () => {
    const screen = await renderSalespersonLogin();

    await fireEvent.press(screen.getByLabelText("Back to role selection"));
    expect(screen.navigation.navigate).toHaveBeenCalledWith("RoleSelection");

    await fireEvent.press(screen.getByLabelText("Create salesperson account"));
    expect(screen.navigation.navigate).toHaveBeenCalledWith("SalespersonSignup");

    await fireEvent.press(screen.getByLabelText("Forgot password?"));
    expect(screen.navigation.navigate).toHaveBeenCalledWith("ForgotPassword", { role: "salesperson" });
  });

  it("validates required fields, identifier formats and password length", async () => {
    const screen = await renderSalespersonLogin();

    await fireEvent.press(screen.getByLabelText("Log in"));
    expect(await screen.findByText("Email or phone is required.")).toBeTruthy();
    expect(screen.getByText("Password must be 8 to 128 characters.")).toBeTruthy();
    expect(mockedLoginSalesperson).not.toHaveBeenCalled();

    await fillLogin(screen, "bad-email@", "password123");
    await fireEvent.press(screen.getByLabelText("Log in"));
    expect(await screen.findByText("Enter a valid email address.")).toBeTruthy();

    await fillLogin(screen, "123456", "short");
    await fireEvent.press(screen.getByLabelText("Log in"));
    expect(await screen.findByText("Phone must be 7 to 20 characters.")).toBeTruthy();
    expect(screen.getByText("Password must be 8 to 128 characters.")).toBeTruthy();
  });

  it("toggles password visibility", async () => {
    const screen = await renderSalespersonLogin();

    expect(screen.getByLabelText("Password").props.secureTextEntry).toBe(true);
    await fireEvent.press(screen.getByLabelText("Show password"));
    await waitFor(() => expect(screen.getByLabelText("Password").props.secureTextEntry).toBe(false));
    await fireEvent.press(screen.getByLabelText("Hide password"));
    await waitFor(() => expect(screen.getByLabelText("Password").props.secureTextEntry).toBe(true));
  });

  it("sends email and phone login payloads", async () => {
    const email = await renderSalespersonLogin();
    await submitValidLogin(email, " SALES@Example.Test ");
    await waitFor(() => expect(mockedLoginSalesperson).toHaveBeenCalledWith(email.session.apiClient, {
      email: "sales@example.test",
      password: "password123",
    } satisfies SalespersonLoginInput));

    await email.unmount();
    jest.clearAllMocks();
    const phone = await renderSalespersonLogin();
    await submitValidLogin(phone, "9876543210");
    await waitFor(() => expect(mockedLoginSalesperson).toHaveBeenCalledWith(phone.session.apiClient, {
      phone: "9876543210",
      password: "password123",
    } satisfies SalespersonLoginInput));
  });

  it("establishes an active salesperson session and resets auth navigation", async () => {
    const restored = successfulSession();
    const screen = await renderSalespersonLogin();
    mockedLoginSalesperson.mockResolvedValue(restored);

    await submitValidLogin(screen);

    await waitFor(() => expect(screen.session.establishSession).toHaveBeenCalledWith(restored));
    expect(screen.navigation.reset).toHaveBeenCalledWith({ index: 0, routes: [{ name: "RoleSelection" }] });
  });

  it("routes pending and blocked responses without storing a session or showing invalid credentials", async () => {
    const pending = await renderSalespersonLogin();
    mockedLoginSalesperson.mockRejectedValue(normalizedError("authorization", "Salesperson account is pending approval"));
    await submitValidLogin(pending);
    await waitFor(() => expect(pending.session.enterSalespersonPending).toHaveBeenCalledWith("Salesperson account is pending approval."));
    expect(pending.session.establishSession).not.toHaveBeenCalled();
    expect(pending.queryByText("Invalid email, phone or password.")).toBeNull();

    await pending.unmount();
    jest.clearAllMocks();
    const blocked = await renderSalespersonLogin();
    mockedLoginSalesperson.mockRejectedValue(normalizedError("authorization", "Salesperson account is blocked"));
    await submitValidLogin(blocked);
    await waitFor(() => expect(blocked.session.enterSalespersonBlocked).toHaveBeenCalledWith("Salesperson account is blocked or inactive."));
    expect(blocked.session.establishSession).not.toHaveBeenCalled();
    expect(blocked.queryByText("Invalid email, phone or password.")).toBeNull();
  });

  it("handles invalid credentials and normalized validation errors", async () => {
    const invalid = await renderSalespersonLogin();
    mockedLoginSalesperson.mockRejectedValue(normalizedError("authentication"));
    await submitValidLogin(invalid);
    expect(await invalid.findByText("Invalid email, phone or password.")).toBeTruthy();

    await invalid.unmount();
    jest.clearAllMocks();
    const validation = await renderSalespersonLogin();
    mockedLoginSalesperson.mockRejectedValue(normalizedError("validation", "Please check the highlighted fields.", [{ path: "body.password", message: "Password is invalid" }]));
    await submitValidLogin(validation);
    expect(await validation.findByText("Password is invalid")).toBeTruthy();
    expect(validation.getByText("Please check the highlighted fields.")).toBeTruthy();
  });

  it("handles rate-limit, network, timeout, server and malformed-response errors", async () => {
    const cases: [NormalizedError["kind"], string][] = [
      ["rate_limit", "Too many attempts. Please try again later."],
      ["network", "Network error. Check your connection and try again."],
      ["timeout", "The request timed out. Please try again."],
      ["server", "Login is temporarily unavailable. Please try again later."],
      ["unknown", "We could not sign you in. Please try again."],
    ];

    for (const [kind, message] of cases) {
      const screen = await renderSalespersonLogin();
      mockedLoginSalesperson.mockRejectedValue(normalizedError(kind));
      await submitValidLogin(screen);
      expect(await screen.findByText(message)).toBeTruthy();
      expect(screen.session.establishSession).not.toHaveBeenCalled();
      await screen.unmount();
      jest.clearAllMocks();
    }
  });

  it("prevents duplicate login requests", async () => {
    const request = deferred<SessionRestoreResult>();
    const screen = await renderSalespersonLogin();
    mockedLoginSalesperson.mockReturnValue(request.promise);

    await fillLogin(screen);
    const loginButton = screen.getByLabelText("Log in");

    await act(async () => {
      const firstSubmit = loginButton.props.onClick?.();
      const secondSubmit = loginButton.props.onClick?.();

      expect(mockedLoginSalesperson).toHaveBeenCalledTimes(1);

      request.resolve(successfulSession());
      await request.promise;
      await firstSubmit;
      await secondSubmit;
    });
    await waitFor(() => expect(screen.session.establishSession).toHaveBeenCalledTimes(1));
  });
});
