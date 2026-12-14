import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import type React from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { useSession, type SessionContextValue } from "@/app/session";
import type { ApiClient, NormalizedError } from "@/shared/api";
import { ThemeProvider } from "@/shared/theme";

import { resetForgottenPassword } from "../api";
import type { ResetForgottenPasswordResult } from "../api/forgot-password-api";
import { ResetPasswordScreen } from "./reset-password-screen";

jest.mock("@/app/session", () => {
  const actual = jest.requireActual("@/app/session");
  return { ...actual, useSession: jest.fn() };
});

jest.mock("../api", () => {
  const actual = jest.requireActual("../api");
  return { ...actual, resetForgottenPassword: jest.fn() };
});

const mockedUseSession = useSession as jest.MockedFunction<typeof useSession>;
const mockedResetForgottenPassword = resetForgottenPassword as jest.MockedFunction<typeof resetForgottenPassword>;

type ResetRender = Awaited<ReturnType<typeof renderReset>>;
type Deferred<T> = { promise: Promise<T>; resolve: (value: T) => void };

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

function normalizedError(kind: NormalizedError["kind"], message = "Request failed", fieldErrors: NormalizedError["fieldErrors"] = []): NormalizedError {
  return { kind, message, fieldErrors, retryable: false };
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((promiseResolve) => {
    resolve = promiseResolve;
  });
  return { promise, resolve };
}

function resetSuccess(): ResetForgottenPasswordResult {
  return { message: "Password reset successful" };
}

async function renderReset(role: "customer" | "salesperson" = "customer", resetToken = "reset-token") {
  const navigation = createNavigation();
  const session = createSessionMock();
  mockedUseSession.mockReturnValue(session);
  mockedResetForgottenPassword.mockResolvedValue(resetSuccess());

  const screen = await render(
    <TestProviders>
      <ResetPasswordScreen navigation={navigation as never} route={{ key: "ResetPassword", name: "ResetPassword", params: { role, resetToken } } as never} />
    </TestProviders>,
  );

  return { ...screen, navigation, session };
}

async function fillPasswords(screen: ResetRender, password = "newPassword123", confirmPassword = password) {
  await fireEvent.changeText(screen.getByLabelText("New Password"), password);
  await fireEvent.changeText(screen.getByLabelText("Confirm Password"), confirmPassword);
}

afterEach(() => {
  jest.clearAllMocks();
});

describe("ResetPasswordScreen", () => {
  it("renders approved reset fields and password controls", async () => {
    const screen = await renderReset("customer");

    expect(screen.getAllByText("Reset Password").length).toBeGreaterThan(0);
    expect(screen.getByText("Create a new password for your customer account.")).toBeTruthy();
    expect(screen.getByLabelText("New Password")).toBeTruthy();
    expect(screen.getByLabelText("Confirm Password")).toBeTruthy();
    expect(screen.getByLabelText("Show new password")).toBeTruthy();
    expect(screen.getByLabelText("Show confirm password")).toBeTruthy();
    expect(screen.getByLabelText("Reset Password")).toBeTruthy();
    expect(screen.queryByLabelText("OTP code")).toBeNull();
  });

  it("validates password length and confirmation", async () => {
    const screen = await renderReset();

    await fireEvent.press(screen.getByLabelText("Reset Password"));
    await waitFor(() => expect(screen.getAllByText("Password must be 8 to 128 characters.").length).toBeGreaterThan(0));
    expect(screen.getByText("Confirm password is required.")).toBeTruthy();
    expect(mockedResetForgottenPassword).not.toHaveBeenCalled();

    await fillPasswords(screen, "newPassword123", "different123");
    await fireEvent.press(screen.getByLabelText("Reset Password"));
    expect(await screen.findByText("Passwords do not match.")).toBeTruthy();
    expect(mockedResetForgottenPassword).not.toHaveBeenCalled();
  });

  it("toggles both password visibility controls", async () => {
    const screen = await renderReset();

    expect(screen.getByLabelText("New Password").props.secureTextEntry).toBe(true);
    expect(screen.getByLabelText("Confirm Password").props.secureTextEntry).toBe(true);

    await fireEvent.press(screen.getByLabelText("Show new password"));
    await waitFor(() => expect(screen.getByLabelText("New Password").props.secureTextEntry).toBe(false));

    await fireEvent.press(screen.getByLabelText("Show confirm password"));
    await waitFor(() => expect(screen.getByLabelText("Confirm Password").props.secureTextEntry).toBe(false));
  });

  it("submits only reset token and new password", async () => {
    const screen = await renderReset("salesperson", "sales-reset-token");

    await fillPasswords(screen);
    await fireEvent.press(screen.getByLabelText("Reset Password"));

    await waitFor(() => expect(mockedResetForgottenPassword).toHaveBeenCalledWith(screen.session.apiClient, { resetToken: "sales-reset-token", newPassword: "newPassword123" }));
    expect(mockedResetForgottenPassword).not.toHaveBeenCalledWith(screen.session.apiClient, expect.objectContaining({ confirmPassword: expect.anything() }));
    expect(screen.session.establishSession).not.toHaveBeenCalled();
    expect(screen.session.refreshAccessToken).not.toHaveBeenCalled();
    expect(screen.session.getAccessToken).not.toHaveBeenCalled();
  });

  it("clears sensitive fields and resets to the customer login after success", async () => {
    const screen = await renderReset("customer");

    await fillPasswords(screen);
    await fireEvent.press(screen.getByLabelText("Reset Password"));

    await waitFor(() => expect(screen.navigation.reset).toHaveBeenCalledWith({ index: 0, routes: [{ name: "CustomerLogin" }] }));
    expect(screen.getByLabelText("New Password").props.value).toBe("");
    expect(screen.getByLabelText("Confirm Password").props.value).toBe("");
    expect(screen.navigation.navigate).not.toHaveBeenCalledWith("OtpVerification", expect.anything());
  });

  it("resets to the salesperson login for salesperson reset tokens", async () => {
    const screen = await renderReset("salesperson");

    await fillPasswords(screen);
    await fireEvent.press(screen.getByLabelText("Reset Password"));

    await waitFor(() => expect(screen.navigation.reset).toHaveBeenCalledWith({ index: 0, routes: [{ name: "SalespersonLogin" }] }));
  });

  it("maps backend validation errors to the password field", async () => {
    const screen = await renderReset();
    mockedResetForgottenPassword.mockRejectedValue(normalizedError("validation", "Please check the highlighted fields.", [{ path: "body.newPassword", message: "Password is too weak" }]));

    await fillPasswords(screen);
    await fireEvent.press(screen.getByLabelText("Reset Password"));

    expect(await screen.findByText("Password is too weak")).toBeTruthy();
    expect(screen.getByText("Please check the highlighted fields.")).toBeTruthy();
  });

  it("clears sensitive state on invalid or expired reset challenges", async () => {
    const screen = await renderReset();
    mockedResetForgottenPassword.mockRejectedValue(normalizedError("authentication", "Invalid or expired password reset token"));

    await fillPasswords(screen);
    await fireEvent.press(screen.getByLabelText("Reset Password"));

    expect(await screen.findByText("This password reset link is invalid or expired.")).toBeTruthy();
    expect(screen.getByLabelText("New Password").props.value).toBe("");
    expect(screen.getByLabelText("Confirm Password").props.value).toBe("");
    expect(screen.navigation.reset).not.toHaveBeenCalled();
  });

  it("handles network, timeout, rate-limit, server and malformed-response errors", async () => {
    const cases: [NormalizedError["kind"], string][] = [
      ["network", "Network error. Check your connection and try again."],
      ["timeout", "The request timed out. Please try again."],
      ["rate_limit", "Too many attempts. Please try again later."],
      ["server", "Password reset is temporarily unavailable. Please try again later."],
      ["unknown", "We could not reset your password. Please try again."],
    ];

    for (const [kind, message] of cases) {
      const screen = await renderReset();
      mockedResetForgottenPassword.mockRejectedValue(normalizedError(kind));
      await fillPasswords(screen);
      await fireEvent.press(screen.getByLabelText("Reset Password"));
      expect(await screen.findByText(message)).toBeTruthy();
      expect(screen.navigation.reset).not.toHaveBeenCalled();
      await screen.unmount();
      jest.clearAllMocks();
    }
  });

  it("prevents duplicate reset requests", async () => {
    const request = deferred<ResetForgottenPasswordResult>();
    const screen = await renderReset();
    mockedResetForgottenPassword.mockReturnValue(request.promise);

    await fillPasswords(screen);
    const resetButton = screen.getByLabelText("Reset Password");
    await act(async () => {
      const firstReset = resetButton.props.onClick?.();
      const secondReset = resetButton.props.onClick?.();
      expect(mockedResetForgottenPassword).toHaveBeenCalledTimes(1);
      request.resolve(resetSuccess());
      await request.promise;
      await firstReset;
      await secondReset;
    });

    await waitFor(() => expect(screen.navigation.reset).toHaveBeenCalledTimes(1));
  });
});
