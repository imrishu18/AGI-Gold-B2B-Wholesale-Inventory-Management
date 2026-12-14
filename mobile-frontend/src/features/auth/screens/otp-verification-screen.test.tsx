import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import type React from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { useSession, type SessionContextValue } from "@/app/session";
import type { ApiClient, NormalizedError } from "@/shared/api";
import { ThemeProvider } from "@/shared/theme";

import { sendForgotPasswordOtp, verifyForgotPasswordOtp } from "../api";
import type { SendForgotPasswordOtpResult, VerifyForgotPasswordOtpResult } from "../api/forgot-password-api";
import { OtpVerificationScreen } from "./otp-verification-screen";

jest.mock("@/app/session", () => {
  const actual = jest.requireActual("@/app/session");
  return { ...actual, useSession: jest.fn() };
});

jest.mock("../api", () => {
  const actual = jest.requireActual("../api");
  return { ...actual, sendForgotPasswordOtp: jest.fn(), verifyForgotPasswordOtp: jest.fn() };
});

const mockedUseSession = useSession as jest.MockedFunction<typeof useSession>;
const mockedSendForgotPasswordOtp = sendForgotPasswordOtp as jest.MockedFunction<typeof sendForgotPasswordOtp>;
const mockedVerifyForgotPasswordOtp = verifyForgotPasswordOtp as jest.MockedFunction<typeof verifyForgotPasswordOtp>;

type OtpRender = Awaited<ReturnType<typeof renderOtp>>;
type Deferred<T> = { promise: Promise<T>; resolve: (value: T) => void };
type TimerHandle = ReturnType<typeof setInterval>;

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

function verifySuccess(): VerifyForgotPasswordOtpResult {
  return { message: "Password reset code verified", resetToken: "reset-token" };
}

function resendSuccess(): SendForgotPasswordOtpResult {
  return { message: "Password reset code sent successfully" };
}

function intervalHandlesCreatedSince(setIntervalSpy: jest.SpiedFunction<typeof setInterval>, callsBeforeRender: number): TimerHandle[] {
  const handles: TimerHandle[] = [];
  setIntervalSpy.mock.calls.forEach((call, index) => {
    if (index < callsBeforeRender || call[1] !== 1000) return;
    const result = setIntervalSpy.mock.results[index];
    if (result?.type === "return") handles.push(result.value as TimerHandle);
  });
  return handles;
}
async function renderOtp(role: "customer" | "salesperson" = "customer", email = "customer@example.test") {
  const navigation = createNavigation();
  const session = createSessionMock();
  mockedUseSession.mockReturnValue(session);
  mockedVerifyForgotPasswordOtp.mockResolvedValue(verifySuccess());
  mockedSendForgotPasswordOtp.mockResolvedValue(resendSuccess());

  const screen = await render(
    <TestProviders>
      <OtpVerificationScreen navigation={navigation as never} route={{ key: "OtpVerification", name: "OtpVerification", params: { role, email } } as never} />
    </TestProviders>,
  );

  return { ...screen, navigation, session };
}

async function enterOtp(screen: OtpRender, otp = "123456") {
  await fireEvent.changeText(screen.getByLabelText("OTP code"), otp);
}

function isDisabled(screen: OtpRender, label: string): boolean {
  return Boolean(screen.getByLabelText(label).props.accessibilityState.disabled);
}

async function advanceTimers(ms: number) {
  const maybeAsyncTimers = jest as typeof jest & { advanceTimersByTimeAsync?: (msToRun: number) => Promise<void> };
  await act(async () => {
    if (typeof maybeAsyncTimers.advanceTimersByTimeAsync === "function") {
      await maybeAsyncTimers.advanceTimersByTimeAsync(ms);
    } else {
      jest.advanceTimersByTime(ms);
      await Promise.resolve();
    }
  });
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
});

afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
  jest.clearAllMocks();
});

describe("OtpVerificationScreen", () => {
  it("renders approved fields with masked destination and role-aware text", async () => {
    const screen = await renderOtp("customer", "customer@example.test");

    expect(screen.getByText("OTP Verification")).toBeTruthy();
    expect(screen.getByText("Enter the 6-digit code sent to c***@example.test for your customer account.")).toBeTruthy();
    expect(screen.queryByText("customer@example.test")).toBeNull();
    expect(screen.getByLabelText("OTP code")).toBeTruthy();
    expect(screen.getByLabelText("Verify OTP")).toBeTruthy();
    expect(screen.getByText("Resend OTP in 60s")).toBeTruthy();
    expect(screen.getByLabelText("Back to Forgot Password")).toBeTruthy();
    expect(screen.queryByLabelText("New Password")).toBeNull();
  });

  it("validates OTP locally and supports pasted numeric content", async () => {
    const screen = await renderOtp();

    await fireEvent.press(screen.getByLabelText("Verify OTP"));
    expect(await screen.findByText("OTP is required.")).toBeTruthy();

    await enterOtp(screen, "12 ab 34 56 78");
    expect(screen.getByLabelText("OTP code").props.value).toBe("123456");
    await fireEvent.press(screen.getByLabelText("Verify OTP"));
    await waitFor(() => expect(mockedVerifyForgotPasswordOtp).toHaveBeenCalledTimes(1));
  });

  it("sends verification payload and navigates with memory-only reset token", async () => {
    const screen = await renderOtp("salesperson", "sales@example.test");

    await enterOtp(screen);
    await fireEvent.press(screen.getByLabelText("Verify OTP"));

    await waitFor(() => expect(mockedVerifyForgotPasswordOtp).toHaveBeenCalledWith(screen.session.apiClient, { email: "sales@example.test", role: "salesperson", otp: "123456" }));
    expect(screen.navigation.navigate).toHaveBeenCalledWith("ResetPassword", { role: "salesperson", resetToken: "reset-token" });
    expect(screen.navigation.navigate).not.toHaveBeenCalledWith("ResetPassword", expect.objectContaining({ email: expect.anything(), otp: expect.anything() }));
    expect(screen.session.establishSession).not.toHaveBeenCalled();
    expect(screen.session.refreshAccessToken).not.toHaveBeenCalled();
    expect(screen.session.getAccessToken).not.toHaveBeenCalled();
  });

  it("handles invalid, expired, rate-limit and malformed OTP responses safely", async () => {
    const cases: [NormalizedError["kind"], string, string][] = [
      ["validation", "Invalid password reset code", "Invalid or expired password reset code."],
      ["validation", "Password reset code has expired", "Invalid or expired password reset code."],
      ["rate_limit", "Maximum OTP attempts exceeded", "Maximum OTP attempts exceeded. Please request a new code."],
      ["unknown", "Malformed response", "We could not verify the password reset code. Please try again."],
    ];

    for (const [kind, backendMessage, safeMessage] of cases) {
      const screen = await renderOtp();
      mockedVerifyForgotPasswordOtp.mockRejectedValue(normalizedError(kind, backendMessage));
      await enterOtp(screen);
      await fireEvent.press(screen.getByLabelText("Verify OTP"));
      expect(await screen.findByText(safeMessage)).toBeTruthy();
      expect(screen.navigation.navigate).not.toHaveBeenCalledWith("ResetPassword", expect.anything());
      await screen.unmount();
      jest.clearAllMocks();
    }
  });

  it("handles network, timeout and server verification errors", async () => {
    const cases: [NormalizedError["kind"], string][] = [
      ["network", "Network error. Check your connection and try again."],
      ["timeout", "The request timed out. Please try again."],
      ["server", "OTP verification is temporarily unavailable. Please try again later."],
    ];

    for (const [kind, message] of cases) {
      const screen = await renderOtp();
      mockedVerifyForgotPasswordOtp.mockRejectedValue(normalizedError(kind));
      await enterOtp(screen);
      await fireEvent.press(screen.getByLabelText("Verify OTP"));
      expect(await screen.findByText(message)).toBeTruthy();
      expect(screen.navigation.navigate).not.toHaveBeenCalledWith("ResetPassword", expect.anything());
      await screen.unmount();
      jest.clearAllMocks();
    }
  });

  it("keeps resend disabled until the full 60-second cooldown completes", async () => {
    const screen = await renderOtp();

    expect(isDisabled(screen, "Resend OTP")).toBe(true);
    await advanceTimers(59_999);
    expect(isDisabled(screen, "Resend OTP")).toBe(true);
    expect(screen.getByText("Resend OTP in 1s")).toBeTruthy();

    await advanceTimers(1);
    expect(isDisabled(screen, "Resend OTP")).toBe(false);
    expect(screen.getByText("Resend OTP")).toBeTruthy();
  });

  it("successful resend restarts the complete 60-second cooldown", async () => {
    const screen = await renderOtp("customer", "customer@example.test");
    await advanceTimers(60_000);

    await fireEvent.press(screen.getByLabelText("Resend OTP"));

    await waitFor(() => expect(mockedSendForgotPasswordOtp).toHaveBeenCalledWith(screen.session.apiClient, { email: "customer@example.test", role: "customer" }));
    expect(await screen.findByText("A new password reset code has been sent.")).toBeTruthy();
    expect(isDisabled(screen, "Resend OTP")).toBe(true);
    expect(screen.getByText("Resend OTP in 60s")).toBeTruthy();
  });

  it("keeps resend recoverable after a failed resend", async () => {
    const screen = await renderOtp("customer", "customer@example.test");
    mockedSendForgotPasswordOtp.mockRejectedValue(normalizedError("network"));
    await advanceTimers(60_000);

    await fireEvent.press(screen.getByLabelText("Resend OTP"));

    expect(await screen.findByText("Network error. Check your connection and try again.")).toBeTruthy();
    expect(isDisabled(screen, "Resend OTP")).toBe(false);
    expect(screen.getByText("Resend OTP")).toBeTruthy();
  });

  it("cleans up the resend cooldown interval on unmount", async () => {
    const setIntervalSpy = jest.spyOn(globalThis, "setInterval");
    const clearIntervalSpy = jest.spyOn(globalThis, "clearInterval");
    const callsBeforeRender = setIntervalSpy.mock.calls.length;

    const screen = await renderOtp();
    const createdIntervalHandles = intervalHandlesCreatedSince(setIntervalSpy, callsBeforeRender);

    expect(createdIntervalHandles.length).toBeGreaterThan(0);

    await screen.unmount();

    const clearedHandles = clearIntervalSpy.mock.calls.map((call): unknown => call[0]);
    createdIntervalHandles.forEach((handle) => {
      expect(clearedHandles).toContain(handle);
    });
  });

  it("prevents duplicate verification requests", async () => {
    const request = deferred<VerifyForgotPasswordOtpResult>();
    const screen = await renderOtp();
    mockedVerifyForgotPasswordOtp.mockReturnValue(request.promise);

    await enterOtp(screen);
    const verifyButton = screen.getByLabelText("Verify OTP");
    await act(async () => {
      const firstVerify = verifyButton.props.onClick?.();
      const secondVerify = verifyButton.props.onClick?.();
      expect(mockedVerifyForgotPasswordOtp).toHaveBeenCalledTimes(1);
      request.resolve(verifySuccess());
      await request.promise;
      await firstVerify;
      await secondVerify;
    });

    await waitFor(() => expect(screen.navigation.navigate).toHaveBeenCalledTimes(1));
  });

  it("returns to forgot password with the same role", async () => {
    const screen = await renderOtp("salesperson", "sales@example.test");

    await fireEvent.press(screen.getByLabelText("Back to Forgot Password"));

    expect(screen.navigation.navigate).toHaveBeenCalledWith("ForgotPassword", { role: "salesperson" });
  });
});
