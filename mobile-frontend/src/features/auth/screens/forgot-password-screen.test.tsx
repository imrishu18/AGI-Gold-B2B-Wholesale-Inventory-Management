import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import type React from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { useSession, type SessionContextValue } from "@/app/session";
import type { ApiClient, NormalizedError } from "@/shared/api";
import { ThemeProvider } from "@/shared/theme";

import { sendForgotPasswordOtp } from "../api";
import type { SendForgotPasswordOtpResult } from "../api/forgot-password-api";
import { CustomerLoginScreen } from "./customer-login-screen";
import { ForgotPasswordScreen } from "./forgot-password-screen";
import { SalespersonLoginScreen } from "./salesperson-login-screen";

jest.mock("@/app/session", () => {
  const actual = jest.requireActual("@/app/session");
  return { ...actual, useSession: jest.fn() };
});

jest.mock("../api", () => {
  const actual = jest.requireActual("../api");
  return { ...actual, sendForgotPasswordOtp: jest.fn(), loginCustomer: jest.fn(), loginSalesperson: jest.fn() };
});

const mockedUseSession = useSession as jest.MockedFunction<typeof useSession>;
const mockedSendForgotPasswordOtp = sendForgotPasswordOtp as jest.MockedFunction<typeof sendForgotPasswordOtp>;

type ForgotPasswordRender = Awaited<ReturnType<typeof renderForgotPassword>>;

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

function success(): SendForgotPasswordOtpResult {
  return { message: "Password reset code sent successfully" };
}

function normalizedError(kind: NormalizedError["kind"], fieldErrors: NormalizedError["fieldErrors"] = [], message = "Request failed"): NormalizedError {
  return { kind, message, fieldErrors, retryable: false };
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((promiseResolve) => {
    resolve = promiseResolve;
  });
  return { promise, resolve };
}

async function renderForgotPassword(role: "customer" | "salesperson" = "customer") {
  const navigation = createNavigation();
  const session = createSessionMock();
  mockedUseSession.mockReturnValue(session);
  mockedSendForgotPasswordOtp.mockResolvedValue(success());

  const screen = await render(
    <TestProviders>
      <ForgotPasswordScreen navigation={navigation as never} route={{ key: "ForgotPassword", name: "ForgotPassword", params: { role } } as never} />
    </TestProviders>,
  );

  return { ...screen, navigation, session };
}

async function submitEmail(screen: ForgotPasswordRender, email = " USER@Example.Test ") {
  await fireEvent.changeText(screen.getByLabelText(/email/i), email);
  await fireEvent.press(screen.getByLabelText("Send OTP"));
}

afterEach(() => {
  jest.clearAllMocks();
});

describe("ForgotPasswordScreen", () => {
  it("opens customer forgot password from customer login with role", async () => {
    const navigation = createNavigation();
    mockedUseSession.mockReturnValue(createSessionMock());
    const login = await render(
      <TestProviders>
        <CustomerLoginScreen navigation={navigation as never} route={{ key: "CustomerLogin", name: "CustomerLogin" } as never} />
      </TestProviders>,
    );

    await fireEvent.press(login.getByLabelText("Forgot password?"));

    expect(navigation.navigate).toHaveBeenCalledWith("ForgotPassword", { role: "customer" });
  });

  it("opens salesperson forgot password from salesperson login with role", async () => {
    const navigation = createNavigation();
    mockedUseSession.mockReturnValue(createSessionMock());
    const login = await render(
      <TestProviders>
        <SalespersonLoginScreen navigation={navigation as never} route={{ key: "SalespersonLogin", name: "SalespersonLogin" } as never} />
      </TestProviders>,
    );

    await fireEvent.press(login.getByLabelText("Forgot password?"));

    expect(navigation.navigate).toHaveBeenCalledWith("ForgotPassword", { role: "salesperson" });
  });

  it("renders approved customer fields and omits OTP/password/admin content", async () => {
    const screen = await renderForgotPassword("customer");

    expect(screen.getByText("Forgot Password")).toBeTruthy();
    expect(screen.getByTestId("forgot-password-scroll").props.keyboardShouldPersistTaps).toBe("handled");
    expect(screen.getByTestId("forgot-password-scroll").props.contentContainerStyle).toEqual(expect.objectContaining({ justifyContent: "flex-start" }));
    expect(screen.getByText("Enter the email for your customer account. We will send a password reset OTP if the account is eligible.")).toBeTruthy();
    expect(screen.getByLabelText("Customer email")).toBeTruthy();
    expect(screen.getByLabelText("Send OTP")).toBeTruthy();
    expect(screen.getByLabelText("Back to Customer Login")).toBeTruthy();
    expect(screen.queryByLabelText("OTP")).toBeNull();
    expect(screen.queryByLabelText("New Password")).toBeNull();
    expect(screen.queryByLabelText("Confirm Password")).toBeNull();
    expect(screen.queryByText("Admin")).toBeNull();
  });

  it("renders salesperson role-aware text and back action", async () => {
    const screen = await renderForgotPassword("salesperson");

    expect(screen.getByText("Enter the email for your salesperson account. We will send a password reset OTP if the account is eligible.")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Back to Salesperson Login"));
    expect(screen.navigation.navigate).toHaveBeenCalledWith("SalespersonLogin");
  });

  it("validates required email and rejects phone values because backend supports email only", async () => {
    const screen = await renderForgotPassword("customer");

    await fireEvent.press(screen.getByLabelText("Send OTP"));
    expect(await screen.findByText("Email is required.")).toBeTruthy();

    await submitEmail(screen, "9876543210");
    expect(await screen.findByText("Enter a valid email address.")).toBeTruthy();
    expect(mockedSendForgotPasswordOtp).not.toHaveBeenCalled();
  });

  it("validates invalid email", async () => {
    const screen = await renderForgotPassword("customer");

    await submitEmail(screen, "bad-email@");

    expect(await screen.findByText("Enter a valid email address.")).toBeTruthy();
    expect(mockedSendForgotPasswordOtp).not.toHaveBeenCalled();
  });

  it("sends normalized customer request payload and navigates to OTP placeholder", async () => {
    const screen = await renderForgotPassword("customer");

    await submitEmail(screen);

    await waitFor(() => expect(mockedSendForgotPasswordOtp).toHaveBeenCalledWith(screen.session.apiClient, { email: "user@example.test", role: "customer" }));
    expect(screen.navigation.navigate).toHaveBeenCalledWith("OtpVerification", { role: "customer", email: "user@example.test" });
    expect(screen.session.establishSession).not.toHaveBeenCalled();
    expect(screen.session.refreshAccessToken).not.toHaveBeenCalled();
  });

  it("sends normalized salesperson request payload and safe reset-flow state", async () => {
    const screen = await renderForgotPassword("salesperson");

    await submitEmail(screen, " SALES@Example.Test ");

    await waitFor(() => expect(mockedSendForgotPasswordOtp).toHaveBeenCalledWith(screen.session.apiClient, { email: "sales@example.test", role: "salesperson" }));
    expect(screen.navigation.navigate).toHaveBeenCalledWith("OtpVerification", { role: "salesperson", email: "sales@example.test" });
    expect(screen.navigation.navigate).not.toHaveBeenCalledWith("OtpVerification", expect.objectContaining({ otp: expect.anything() }));
    expect(screen.session.establishSession).not.toHaveBeenCalled();
    expect(screen.session.getAccessToken).not.toHaveBeenCalled();
  });

  it("uses account-enumeration-safe success text for successful and not-found responses", async () => {
    const successScreen = await renderForgotPassword("customer");
    await submitEmail(successScreen, "customer@example.test");
    expect(await successScreen.findByText("If an eligible account matches these details, password reset instructions will be sent.")).toBeTruthy();

    await successScreen.unmount();
    jest.clearAllMocks();
    const notFound = await renderForgotPassword("customer");
    mockedSendForgotPasswordOtp.mockRejectedValue(normalizedError("not_found", [], "No active account found for that email and role"));
    await submitEmail(notFound, "missing@example.test");
    expect(await notFound.findByText("If an eligible account matches these details, password reset instructions will be sent.")).toBeTruthy();
    expect(notFound.queryByText("No active account found for that email and role")).toBeNull();
    expect(notFound.navigation.navigate).toHaveBeenCalledWith("OtpVerification", { role: "customer", email: "missing@example.test" });
  });

  it("maps backend validation errors to fields and preserves safe input", async () => {
    const screen = await renderForgotPassword("customer");
    mockedSendForgotPasswordOtp.mockRejectedValue(normalizedError("validation", [{ path: "body.email", message: "Email is invalid" }], "Please check the highlighted fields."));

    await submitEmail(screen, " user@example.test ");

    expect(await screen.findByText("Email is invalid")).toBeTruthy();
    expect(screen.getByText("Please check the highlighted fields.")).toBeTruthy();
    expect(screen.getByLabelText("Customer email").props.value).toBe(" user@example.test ");
  });

  it("handles rate-limit, offline/network, timeout, server and malformed-response errors", async () => {
    const cases: [NormalizedError["kind"], string][] = [
      ["rate_limit", "Please wait before requesting another password reset code."],
      ["network", "Network error. Check your connection and try again."],
      ["timeout", "The request timed out. Please try again."],
      ["server", "Password reset is temporarily unavailable. Please try again later."],
      ["unknown", "We could not send a password reset code. Please try again."],
    ];

    for (const [kind, message] of cases) {
      const screen = await renderForgotPassword("customer");
      mockedSendForgotPasswordOtp.mockRejectedValue(normalizedError(kind));

      await submitEmail(screen, "customer@example.test");

      expect(await screen.findByText(message)).toBeTruthy();
      expect(screen.navigation.navigate).not.toHaveBeenCalledWith("OtpVerification", expect.anything());
      await screen.unmount();
      jest.clearAllMocks();
    }
  });

  it("prevents duplicate OTP requests", async () => {
    const request = deferred<SendForgotPasswordOtpResult>();
    const screen = await renderForgotPassword("customer");
    mockedSendForgotPasswordOtp.mockReturnValue(request.promise);

    await fireEvent.changeText(screen.getByLabelText("Customer email"), "customer@example.test");
    const sendButton = screen.getByLabelText("Send OTP");

    await act(async () => {
      const firstSubmit = sendButton.props.onClick?.();
      const secondSubmit = sendButton.props.onClick?.();

      expect(mockedSendForgotPasswordOtp).toHaveBeenCalledTimes(1);

      request.resolve(success());
      await request.promise;
      await firstSubmit;
      await secondSubmit;
    });

    await waitFor(() => expect(screen.navigation.navigate).toHaveBeenCalledTimes(1));
  });
});
