import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../../auth/AuthProvider';
import { Input, PasswordInput } from '../../components/forms/Input';
import { Label } from '../../components/forms/Field';
import { Button } from '../../components/common/Button';
import { InlineAlert } from '../../components/feedback/FeedbackStates';
import agiGoldLogo from '../../assets/branding/agi-gold.png';

const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'Login identifier is required'),
  password: z.string().min(1, 'Password is required'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    setValue,
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      identifier: '',
      password: '',
    },
  });

  // Get the intended destination or default to /banners
  const from = location.state?.from?.pathname || '/banners';

  const onSubmit = async (data: LoginFormValues) => {
    setErrorMsg(null);
    try {
      await login(data);
      // Navigate to intended destination and replace history to prevent back-button to login
      navigate(from, { replace: true });
    } catch (error: unknown) {
      // Clear password on failure
      setValue('password', '');

      const msg = error instanceof Error ? error.message : '';
      if (msg.includes('Too many requests') || msg.includes('rate')) {
        setErrorMsg('Too many attempts. Please try again later.');
      } else {
        setErrorMsg('Invalid login identifier or password.');
      }
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-12 sm:px-6 lg:px-8">
      <div className="w-full max-w-md space-y-8 bg-surface p-8 shadow-sm rounded-lg border border-border-default">
        <div className="flex flex-col items-center">
          <img src={agiGoldLogo} alt="AGI Gold" className="h-16 mb-4 object-contain" />
          <h2 className="text-center text-3xl font-bold tracking-tight text-text-primary">
            AGI Gold
          </h2>
          <h3 className="text-center text-xl font-medium text-text-secondary mt-1">
            Admin Portal
          </h3>
          <p className="mt-2 text-center text-sm text-text-muted">
            Sign in to manage AGI Gold
          </p>
        </div>

        {location.state?.message && (
          <InlineAlert variant="success" message={location.state.message} />
        )}
        {errorMsg && <InlineAlert variant="danger" title="Login Failed" message={errorMsg} />}

        <form className="mt-8 space-y-6" onSubmit={handleSubmit(onSubmit)} noValidate>
          <div className="space-y-4">
            <div>
              <Label htmlFor="identifier">Login Identifier (Email, Phone, or ID)</Label>
              <div className="mt-1">
                <Input
                  id="identifier"
                  type="text"
                  autoComplete="username"
                  invalid={!!errors.identifier}
                  {...register('identifier')}
                />
              </div>
              {errors.identifier && (
                <p className="mt-1 text-sm text-danger">{errors.identifier.message}</p>
              )}
            </div>

            <div>
              <Label htmlFor="password">Password</Label>
              <div className="mt-1">
                <PasswordInput
                  id="password"
                  autoComplete="current-password"
                  invalid={!!errors.password}
                  {...register('password')}
                />
              </div>
              {errors.password && (
                <p className="mt-1 text-sm text-danger">{errors.password.message}</p>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between">
            <div className="text-sm">
              <Link
                to="/forgot-password"
                className="font-medium text-primary hover:text-primary-hover"
              >
                Forgot your password?
              </Link>
            </div>
          </div>

          <div>
            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? 'Signing in...' : 'Sign in'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
