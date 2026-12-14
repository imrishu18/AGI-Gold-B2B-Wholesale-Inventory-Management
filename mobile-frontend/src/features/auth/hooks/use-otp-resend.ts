import { useCallback, useEffect, useRef, useState } from "react";

import type { ApiClient } from "@/shared/api";

import { sendForgotPasswordOtp, type ForgotPasswordRole } from "../api";
import { authErrorMessage, isNormalizedError } from "../errors/auth-error-handling";

export const OTP_RESEND_COOLDOWN_MS = 60_000;

type UseOtpResendInput = {
  apiClient: ApiClient;
  email: string;
  role: ForgotPasswordRole;
  onResendSuccess?: () => void;
};

type UseOtpResendResult = {
  remainingSeconds: number;
  isResending: boolean;
  resendError: string | null;
  resendSuccessMessage: string | null;
  resend: () => Promise<void>;
  clearResendMessages: () => void;
};

export function useOtpResend({ apiClient, email, role, onResendSuccess }: UseOtpResendInput): UseOtpResendResult {
  const [resendAvailableAt, setResendAvailableAt] = useState(() => Date.now() + OTP_RESEND_COOLDOWN_MS);
  const [currentTime, setCurrentTime] = useState(() => Date.now());
  const [isResending, setIsResending] = useState(false);
  const [resendError, setResendError] = useState<string | null>(null);
  const [resendSuccessMessage, setResendSuccessMessage] = useState<string | null>(null);
  const resendInFlightRef = useRef(false);
  const mountedRef = useRef(true);

  const remainingSeconds = Math.max(0, Math.ceil((resendAvailableAt - currentTime) / 1000));

  useEffect(() => {
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (Date.now() >= resendAvailableAt) return undefined;

    let intervalId: ReturnType<typeof setInterval> | undefined;
    const updateCurrentTime = () => {
      const now = Date.now();
      setCurrentTime(now);
      if (now >= resendAvailableAt && intervalId !== undefined) {
        clearInterval(intervalId);
        intervalId = undefined;
      }
    };

    intervalId = setInterval(updateCurrentTime, 1000);
    return () => {
      if (intervalId !== undefined) clearInterval(intervalId);
    };
  }, [resendAvailableAt]);

  const clearResendMessages = useCallback(() => {
    setResendError(null);
    setResendSuccessMessage(null);
  }, []);

  const restartCooldown = useCallback(() => {
    const now = Date.now();
    setCurrentTime(now);
    setResendAvailableAt(now + OTP_RESEND_COOLDOWN_MS);
  }, []);

  const resend = useCallback(async () => {
    if (remainingSeconds > 0 || resendInFlightRef.current) return;

    resendInFlightRef.current = true;
    setIsResending(true);
    setResendError(null);
    setResendSuccessMessage(null);

    try {
      await sendForgotPasswordOtp(apiClient, { email, role });
      if (!mountedRef.current) return;
      onResendSuccess?.();
      restartCooldown();
      setResendSuccessMessage("A new password reset code has been sent.");
    } catch (error: unknown) {
      if (!mountedRef.current) return;
      setResendError(isNormalizedError(error) ? authErrorMessage(error, "otpResend") : "We could not resend a password reset code. Please try again.");
    } finally {
      resendInFlightRef.current = false;
      if (mountedRef.current) setIsResending(false);
    }
  }, [apiClient, email, onResendSuccess, remainingSeconds, restartCooldown, role]);

  return {
    remainingSeconds,
    isResending,
    resendError,
    resendSuccessMessage,
    resend,
    clearResendMessages,
  };
}
