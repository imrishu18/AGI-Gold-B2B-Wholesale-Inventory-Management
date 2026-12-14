import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../../auth/AuthProvider';
import { useRecovery } from './RecoveryContext';
import { PasswordInput } from '../../../components/forms/Input';
import { Label } from '../../../components/forms/Field';
import { Button } from '../../../components/common/Button';
import { InlineAlert } from '../../../components/feedback/FeedbackStates';

const resetPasswordSchema = z
  .object({
    password: z.string().min(1, 'Password is required'),
    confirmPassword: z.string().min(1, 'Please confirm your password'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords don't match",
    path: ['confirmPassword'],
  });

type ResetPasswordFormValues = z.infer<typeof resetPasswordSchema>;

export function ResetPassword() {
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const { gateway } = useAuth();
  const { resetToken, clear } = useRecovery();
  const navigate = useNavigate();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordFormValues>({
    resolver: zodResolver(resetPasswordSchema),
  });

  // If there's no reset token, they shouldn't be here
  useEffect(() => {
    if (!resetToken) {
      navigate('/forgot-password', { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onSubmit = async (data: ResetPasswordFormValues) => {
    try {
      setErrorMsg(null);
      await gateway.resetPassword(resetToken || '', data.password);
      navigate('/login', {
        replace: true,
        state: { message: 'Password has been successfully reset. Please sign in.' },
      });
      // Clear sensitive recovery state after navigation
      clear();
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'An error occurred';
      if (msg.includes('expired')) {
        setErrorMsg('Reset token has expired. Please request a new one.');
      } else {
        setErrorMsg('Unable to reset password. Please try again.');
      }
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-12 sm:px-6 lg:px-8">
      <div className="w-full max-w-md space-y-8 bg-surface p-8 shadow-sm rounded-lg border border-border-default">
        <div>
          <h2 className="text-center text-3xl font-bold tracking-tight text-text-primary">
            Set New Password
          </h2>
          <p className="mt-2 text-center text-sm text-text-muted">
            Choose a new password for your admin account
          </p>
        </div>

        <form className="mt-8 space-y-6" onSubmit={handleSubmit(onSubmit)} noValidate>
          <div className="space-y-4">
            <div>
              <Label htmlFor="password">New Password</Label>
              <div className="mt-1">
                <PasswordInput
                  id="password"
                  autoComplete="new-password"
                  invalid={!!errors.password}
                  {...register('password')}
                />
                {errors.password && (
                  <p className="mt-1 text-sm text-danger">{errors.password.message}</p>
                )}
              </div>
            </div>
            <div>
              <Label htmlFor="confirmPassword">Confirm Password</Label>
              <div className="mt-1">
                <PasswordInput
                  id="confirmPassword"
                  autoComplete="new-password"
                  invalid={!!errors.confirmPassword}
                  {...register('confirmPassword')}
                />
                {errors.confirmPassword && (
                  <p className="mt-1 text-sm text-danger">{errors.confirmPassword.message}</p>
                )}
              </div>
            </div>
          </div>

          <div className="text-xs text-text-muted">
            <p>Password requirements are pending contract verification.</p>
          </div>

          {errorMsg && <InlineAlert variant="danger" title="Reset Failed" message={errorMsg} />}

          <div>
            <Button type="submit" className="w-full" loading={isSubmitting} disabled={isSubmitting}>
              Reset Password
            </Button>
          </div>

          <div className="text-center text-sm">
            <button
              type="button"
              onClick={() => {
                clear();
                navigate('/forgot-password', { replace: true });
              }}
              className="font-medium text-text-muted hover:text-text-primary transition-colors"
            >
              Cancel and request new code
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
