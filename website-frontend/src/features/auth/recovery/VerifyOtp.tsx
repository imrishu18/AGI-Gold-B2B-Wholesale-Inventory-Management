import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../../auth/AuthProvider';
import { useRecovery } from './RecoveryContext';
import { Input } from '../../../components/forms/Input';
import { Label } from '../../../components/forms/Field';
import { Button } from '../../../components/common/Button';
import { InlineAlert } from '../../../components/feedback/FeedbackStates';

const verifyOtpSchema = z.object({
  otp: z
    .string()
    .length(6, 'OTP must be exactly 6 digits')
    .regex(/^\d+$/, 'OTP must contain only numbers'),
});

type VerifyOtpFormValues = z.infer<typeof verifyOtpSchema>;

export function VerifyOtp() {
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(60);
  const [isResending, setIsResending] = useState(false);
  const { gateway } = useAuth();
  const { email, setResetToken } = useRecovery();
  const navigate = useNavigate();

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<VerifyOtpFormValues>({
    resolver: zodResolver(verifyOtpSchema),
  });

  // Countdown timer for resend
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cooldown > 0]);

  // If there's no email in context, they shouldn't be here
  useEffect(() => {
    if (!email) {
      navigate('/forgot-password', { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onSubmit = async (data: VerifyOtpFormValues) => {
    try {
      setErrorMsg(null);
      const result = await gateway.verifyPasswordOtp(email || '', data.otp);
      setResetToken(result.resetToken);
      navigate('/forgot-password/reset');
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'An error occurred';
      if (msg.includes('Too many requests') || msg.includes('rate')) {
        setErrorMsg('Too many attempts. Please try again later.');
      } else if (msg.includes('Invalid')) {
        setErrorMsg('Invalid or expired OTP. Please try again.');
      } else {
        setErrorMsg('Unable to verify OTP. Please try again.');
      }
    }
  };

  const handleResend = async () => {
    if (cooldown > 0 || isResending) return;
    try {
      setIsResending(true);
      setErrorMsg(null);
      await gateway.requestPasswordOtp(email || '');
      setCooldown(60);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'An error occurred';
      if (msg.includes('Too many requests') || msg.includes('rate')) {
        setErrorMsg('Too many attempts. Please try again later.');
      } else {
        setErrorMsg('Unable to resend OTP. Please try again.');
      }
    } finally {
      setIsResending(false);
    }
  };

  // Handle paste specifically for standard input (clean up non-digits)
  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pastedText = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (pastedText) {
      setValue('otp', pastedText, { shouldValidate: true });
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-12 sm:px-6 lg:px-8">
      <div className="w-full max-w-md space-y-8 bg-surface p-8 shadow-sm rounded-lg border border-border-default">
        <div>
          <h2 className="text-center text-3xl font-bold tracking-tight text-text-primary">
            Verify OTP
          </h2>
          <p className="mt-2 text-center text-sm text-text-muted">
            Enter the 6-digit code sent to {email}
          </p>
        </div>

        <form className="mt-8 space-y-6" onSubmit={handleSubmit(onSubmit)} noValidate>
          <div className="space-y-4">
            <div>
              <Label htmlFor="otp">6-Digit Code</Label>
              <div className="mt-1">
                <Input
                  id="otp"
                  type="text"
                  autoComplete="one-time-code"
                  maxLength={6}
                  inputMode="numeric"
                  invalid={!!errors.otp}
                  onPaste={handlePaste}
                  {...register('otp', {
                    onChange: (e) => {
                      // Strip non-digits
                      const val = e.target.value.replace(/\D/g, '');
                      e.target.value = val;
                    },
                  })}
                />
                {errors.otp && <p className="mt-1 text-sm text-danger">{errors.otp.message}</p>}
              </div>
            </div>
          </div>

          {errorMsg && (
            <InlineAlert variant="danger" title="Verification Failed" message={errorMsg} />
          )}

          <div>
            <Button
              type="submit"
              className="w-full"
              loading={isSubmitting}
              disabled={isSubmitting || isResending}
            >
              Verify Code
            </Button>
          </div>

          <div className="flex flex-col space-y-4 text-center text-sm">
            <button
              type="button"
              onClick={handleResend}
              disabled={cooldown > 0 || isResending || isSubmitting}
              className="font-medium text-primary hover:text-primary-hover disabled:text-text-muted disabled:cursor-not-allowed"
            >
              {cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend code'}
            </button>
            <div className="flex justify-between w-full px-4 text-text-muted">
              <Link to="/forgot-password" className="hover:text-primary transition-colors">
                Change email
              </Link>
              <Link to="/login" className="hover:text-primary transition-colors">
                Back to login
              </Link>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
