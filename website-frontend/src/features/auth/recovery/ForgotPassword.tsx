import { useState } from 'react';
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

const forgotPasswordSchema = z.object({
  email: z.string().email('Please enter a valid email address'),
});

type ForgotPasswordFormValues = z.infer<typeof forgotPasswordSchema>;

export function ForgotPassword() {
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const { gateway } = useAuth();
  const { setEmail } = useRecovery();
  const navigate = useNavigate();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordFormValues>({
    resolver: zodResolver(forgotPasswordSchema),
  });

  const onSubmit = async (data: ForgotPasswordFormValues) => {
    try {
      setErrorMsg(null);
      await gateway.requestPasswordOtp(data.email);
      // Ensure we store the email for the next step
      setEmail(data.email);
      navigate('/forgot-password/verify');
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'An error occurred';
      if (msg.includes('Too many requests') || msg.includes('rate')) {
        setErrorMsg('Too many attempts. Please try again later.');
      } else {
        setErrorMsg('Unable to request password reset. Please try again.');
      }
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-12 sm:px-6 lg:px-8">
      <div className="w-full max-w-md space-y-8 bg-surface p-8 shadow-sm rounded-lg border border-border-default">
        <div>
          <h2 className="text-center text-3xl font-bold tracking-tight text-text-primary">
            Reset Password
          </h2>
          <p className="mt-2 text-center text-sm text-text-muted">
            Enter your admin email to receive a recovery code
          </p>
        </div>

        <form className="mt-8 space-y-6" onSubmit={handleSubmit(onSubmit)} noValidate>
          <div className="space-y-4">
            <div>
              <Label htmlFor="email">Admin Email</Label>
              <div className="mt-1">
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  invalid={!!errors.email}
                  {...register('email')}
                />
                {errors.email && <p className="mt-1 text-sm text-danger">{errors.email.message}</p>}
              </div>
            </div>
          </div>

          {errorMsg && <InlineAlert variant="danger" title="Request Failed" message={errorMsg} />}

          <div>
            <Button type="submit" className="w-full" loading={isSubmitting} disabled={isSubmitting}>
              Request Reset Code
            </Button>
          </div>

          <div className="text-center text-sm">
            <Link to="/login" className="font-medium text-primary hover:text-primary-hover">
              Back to login
            </Link>
          </div>
        </form>
      </div>
    </div>
  );
}
