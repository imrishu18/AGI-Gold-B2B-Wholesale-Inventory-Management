import { Resend } from "resend";

import { env } from "../config/env";
import { AppError } from "../utils/appError";
import { withProviderTimeout } from "../utils/providerTimeout";

type ResendError = {
  name?: string;
  message?: string;
  statusCode?: number | null;
};

const EMAIL_PROVIDER_TIMEOUT_MS = 10_000;

export const buildPasswordResetEmailFailureDiagnostic = (
  error: ResendError,
): Record<string, unknown> => ({
  provider: "resend",
  name: error.name,
  statusCode: error.statusCode,
});

const logPasswordResetEmailFailure = (
  error: ResendError,
): void => {
  console.error("Password reset email provider failure", buildPasswordResetEmailFailureDiagnostic(error));
};

export const sendPasswordResetOtpEmail = async (
  recipient: string,
  otp: string,
): Promise<void> => {
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) {
    throw new AppError("Email service is not configured", 503);
  }

  const resend = new Resend(env.RESEND_API_KEY);
  const { error } = await withProviderTimeout(
    resend.emails.send({
      from: env.EMAIL_FROM,
      to: recipient,
      subject: "Your password reset code",
      text: `Your password reset code is ${otp}. It expires in 10 minutes.`,
    }),
    EMAIL_PROVIDER_TIMEOUT_MS,
    "Email provider timed out",
  );

  if (error) {
    logPasswordResetEmailFailure(error);
    throw new AppError("Unable to send password reset email", 502);
  }
};

export const sendChangeEmailOtpEmail = async (
  recipient: string,
  otp: string,
): Promise<void> => {
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) {
    throw new AppError("Email service is not configured", 503);
  }

  const resend = new Resend(env.RESEND_API_KEY);
  const { error } = await withProviderTimeout(
    resend.emails.send({
      from: env.EMAIL_FROM,
      to: recipient,
      subject: "Verify your new email address",
      text: `Your email verification code is ${otp}. It expires in 10 minutes.`,
    }),
    EMAIL_PROVIDER_TIMEOUT_MS,
    "Email provider timed out",
  );

  if (error) {
    console.error("Change email provider failure", buildPasswordResetEmailFailureDiagnostic(error));
    throw new AppError("Unable to send verification email", 502);
  }
};
