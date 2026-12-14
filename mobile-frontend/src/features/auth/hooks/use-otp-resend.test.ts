import { act, renderHook } from "@testing-library/react-native";

import type { ApiClient, NormalizedError } from "@/shared/api";

import { sendForgotPasswordOtp } from "../api";
import type { SendForgotPasswordOtpResult } from "../api/forgot-password-api";
import { OTP_RESEND_COOLDOWN_MS, useOtpResend } from "./use-otp-resend";

jest.mock("../api", () => {
  const actual = jest.requireActual("../api");
  return { ...actual, sendForgotPasswordOtp: jest.fn() };
});

const mockedSendForgotPasswordOtp = sendForgotPasswordOtp as jest.MockedFunction<typeof sendForgotPasswordOtp>;

type Deferred<T> = { promise: Promise<T>; resolve: (value: T) => void; reject: (reason: unknown) => void };
type TimerHandle = ReturnType<typeof setInterval>;

const apiClient = {} as ApiClient;

function resendSuccess(): SendForgotPasswordOtpResult {
  return { message: "Password reset code sent successfully" };
}

function normalizedError(kind: NormalizedError["kind"], message = "Request failed"): NormalizedError {
  return { kind, message, fieldErrors: [], retryable: false };
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((promiseResolve, promiseReject) => {
    resolve = promiseResolve;
    reject = promiseReject;
  });
  return { promise, resolve, reject };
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

async function renderOtpResend(onResendSuccess = jest.fn()) {
  return renderHook(() =>
    useOtpResend({
      apiClient,
      email: "customer@example.test",
      role: "customer",
      onResendSuccess,
    }),
  );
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

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
  mockedSendForgotPasswordOtp.mockResolvedValue(resendSuccess());
});

afterEach(() => {
  jest.clearAllTimers();
  jest.restoreAllMocks();
  jest.useRealTimers();
  jest.clearAllMocks();
});

describe("useOtpResend", () => {
  it("starts with a 60-second cooldown", async () => {
    const { result, unmount } = await renderOtpResend();

    expect(result.current.remainingSeconds).toBe(OTP_RESEND_COOLDOWN_MS / 1000);
    expect(result.current.isResending).toBe(false);
    expect(result.current.resendError).toBeNull();
    expect(result.current.resendSuccessMessage).toBeNull();
    expect(mockedSendForgotPasswordOtp).not.toHaveBeenCalled();

    await unmount();
  });

  it("becomes available after exactly 60 seconds", async () => {
    const { result, unmount } = await renderOtpResend();

    await advanceTimers(59_999);
    expect(result.current.remainingSeconds).toBe(1);

    await advanceTimers(1);
    expect(result.current.remainingSeconds).toBe(0);

    await unmount();
  });

  it("successful resend restarts the full cooldown", async () => {
    const onResendSuccess = jest.fn();
    const { result, unmount } = await renderOtpResend(onResendSuccess);
    await advanceTimers(60_000);

    await act(async () => {
      await result.current.resend();
    });

    expect(mockedSendForgotPasswordOtp).toHaveBeenCalledWith(apiClient, { email: "customer@example.test", role: "customer" });
    expect(onResendSuccess).toHaveBeenCalledTimes(1);
    expect(result.current.resendSuccessMessage).toBe("A new password reset code has been sent.");
    expect(result.current.remainingSeconds).toBe(60);

    await unmount();
  });

  it("failed resend leaves resend available", async () => {
    const { result, unmount } = await renderOtpResend();
    mockedSendForgotPasswordOtp.mockRejectedValue(normalizedError("network"));
    await advanceTimers(60_000);

    await act(async () => {
      await result.current.resend();
    });

    expect(result.current.resendError).toBe("Network error. Check your connection and try again.");
    expect(result.current.remainingSeconds).toBe(0);
    expect(result.current.isResending).toBe(false);

    await unmount();
  });

  it("cleans up the cooldown interval on unmount", async () => {
    const setIntervalSpy = jest.spyOn(globalThis, "setInterval");
    const clearIntervalSpy = jest.spyOn(globalThis, "clearInterval");
    const callsBeforeRender = setIntervalSpy.mock.calls.length;

    const { unmount } = await renderOtpResend();
    const createdIntervalHandles = intervalHandlesCreatedSince(setIntervalSpy, callsBeforeRender);

    expect(createdIntervalHandles.length).toBeGreaterThan(0);

    await unmount();

    const clearedHandles = clearIntervalSpy.mock.calls.map((call): unknown => call[0]);
    createdIntervalHandles.forEach((handle) => {
      expect(clearedHandles).toContain(handle);
    });
  });

  it("two synchronous resend calls produce one API request", async () => {
    const request = deferred<SendForgotPasswordOtpResult>();
    mockedSendForgotPasswordOtp.mockReturnValue(request.promise);

    const { result, unmount } = await renderOtpResend();
    await advanceTimers(60_000);

    let firstRequest!: Promise<void>;
    let secondRequest!: Promise<void>;

    await act(async () => {
      firstRequest = result.current.resend();
      secondRequest = result.current.resend();
      expect(mockedSendForgotPasswordOtp).toHaveBeenCalledTimes(1);
      request.resolve(resendSuccess());
      await Promise.all([firstRequest, secondRequest]);
    });

    expect(mockedSendForgotPasswordOtp).toHaveBeenCalledTimes(1);
    expect(result.current.remainingSeconds).toBe(60);

    await unmount();
  });
});
