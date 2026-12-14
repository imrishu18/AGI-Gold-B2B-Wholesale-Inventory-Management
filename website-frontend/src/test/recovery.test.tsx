import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from '../auth/AuthProvider';
import { RecoveryProvider } from '../features/auth/recovery/RecoveryContext';
import { ForgotPassword } from '../features/auth/recovery/ForgotPassword';
import { VerifyOtp } from '../features/auth/recovery/VerifyOtp';
import { ResetPassword } from '../features/auth/recovery/ResetPassword';



// A mock component to simulate authenticated user
function MockBanners() {
  const { status } = useAuth();
  if (status !== 'authenticated') return <div>Redirecting...</div>;
  return <div>Banners Page</div>;
}

// Wrapper to provide auth and recovery contexts, without the full app router
const renderRecoveryApp = (initialRoute = '/forgot-password') => {
  return render(
    <MemoryRouter initialEntries={[initialRoute]}>
      <AuthProvider>
        <RecoveryProvider>
          <Routes>
            <Route path="/login" element={<div>Login Page</div>} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/forgot-password/verify" element={<VerifyOtp />} />
            <Route path="/forgot-password/reset" element={<ResetPassword />} />
            <Route path="/banners" element={<MockBanners />} />
          </Routes>
        </RecoveryProvider>
      </AuthProvider>
    </MemoryRouter>
  );
};

describe('Password Recovery Flow', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllTimers();
  });

  describe('1. Forgot Password (/forgot-password)', () => {
    it('validates required email field', async () => {
      renderRecoveryApp('/forgot-password');
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

      const submitBtn = screen.getByRole('button', { name: /request reset code/i });
      await user.click(submitBtn);

      await waitFor(() => {
        expect(screen.getByText('Please enter a valid email address')).toBeInTheDocument();
      });
    });

    it('requests OTP and redirects to verify', async () => {
      renderRecoveryApp('/forgot-password');
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

      const emailInput = screen.getByLabelText(/admin email/i);
      const submitBtn = screen.getByRole('button', { name: /request reset code/i });

      await user.type(emailInput, 'admin@example.com');
      await user.click(submitBtn);

      // Advance timers for fake network delay
      vi.advanceTimersByTime(500);

      // Should have redirected to verify OTP page
      await waitFor(() => {
        expect(screen.getByText(/verify otp/i)).toBeInTheDocument();
      });
    });
  });

  describe('2. Verify OTP (/forgot-password/verify)', () => {
    it('redirects back to /forgot-password if email state is missing', async () => {
      // In this isolated test without going through step 1, email is null
      renderRecoveryApp('/forgot-password/verify');

      await waitFor(() => {
        expect(screen.getByRole('heading', { name: /reset password/i })).toBeInTheDocument();
      });
    });

    it('validates 6-digit OTP', async () => {
      renderRecoveryApp('/forgot-password');
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

      // Step 1: Request OTP to populate state
      await user.type(screen.getByLabelText(/admin email/i), 'admin@example.com');
      await user.click(screen.getByRole('button', { name: /request reset code/i }));

      // Wait for redirect
      vi.advanceTimersByTime(500);
      await waitFor(() => {
        expect(screen.getByRole('heading', { name: /verify otp/i })).toBeInTheDocument();
      });

      const otpInput = screen.getByLabelText(/6-digit code/i);
      const submitBtn = screen.getByRole('button', { name: /verify code/i });

      // Test short OTP
      await user.type(otpInput, '123');
      await user.click(submitBtn);

      await waitFor(() => {
        expect(screen.getByText('OTP must be exactly 6 digits')).toBeInTheDocument();
      });
    });

    it('allows numeric paste', async () => {
      renderRecoveryApp('/forgot-password');
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

      // Step 1: Request OTP
      await user.type(screen.getByLabelText(/admin email/i), 'admin@example.com');
      await user.click(screen.getByRole('button', { name: /request reset code/i }));

      vi.advanceTimersByTime(2000);
      await waitFor(() => {
        expect(screen.getByRole('heading', { name: /verify otp/i })).toBeInTheDocument();
      });

      const otpInput = screen.getByLabelText(/6-digit code/i);

      await otpInput.focus();
      await user.paste('abc123456xyz');

      // The paste handler should strip non-digits and keep the first 6
      expect(otpInput).toHaveValue('123456');
    });

    it('handles resend countdown', async () => {
      renderRecoveryApp('/forgot-password');
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

      // Step 1: Request OTP
      await user.type(screen.getByLabelText(/admin email/i), 'admin@example.com');
      await user.click(screen.getByRole('button', { name: /request reset code/i }));

      vi.advanceTimersByTime(2000);
      await waitFor(() => {
        expect(screen.getByRole('heading', { name: /verify otp/i })).toBeInTheDocument();
      });

      // Verify cooldown button is disabled
      const resendBtn = screen.getByRole('button', { name: /resend code in/i });
      expect(resendBtn).toBeDisabled();

      // Advance time by 60 seconds
      act(() => {
        vi.advanceTimersByTime(61000);
      });

      // Verify button is enabled and text changed
      await waitFor(() => {
        const enabledBtn = screen.getByRole('button', { name: /resend code$/i });
        expect(enabledBtn).toBeEnabled();
      });

      // Click resend
      await user.click(screen.getByRole('button', { name: /resend code$/i }));

      // Wait for fake gateway delay
      // (removed)

      // Should be disabled again with countdown
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /resend code in 60s/i })).toBeDisabled();
      });
    });

    it('shows rate limit error on 000000 and invalid error on wrong OTP', async () => {
      renderRecoveryApp('/forgot-password');
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

      // Step 1: Request OTP
      await user.type(screen.getByLabelText(/admin email/i), 'admin@example.com');
      await user.click(screen.getByRole('button', { name: /request reset code/i }));

      vi.advanceTimersByTime(2000);
      await waitFor(() => {
        expect(screen.getByRole('heading', { name: /verify otp/i })).toBeInTheDocument();
      });

      const otpInput = screen.getByLabelText(/6-digit code/i);
      const submitBtn = screen.getByRole('button', { name: /verify code/i });

      // Test rate limit
      await user.type(otpInput, '000000');
      await user.click(submitBtn);

      await waitFor(() => {
        expect(screen.getByText(/Too many attempts. Please try again later./i)).toBeInTheDocument();
      });

      await user.clear(otpInput);

      // Test invalid
      await user.type(otpInput, '111111');
      await user.click(submitBtn);

      await waitFor(() => {
        expect(screen.getByText(/Invalid or expired OTP./i)).toBeInTheDocument();
      });
    });

    it('verifies valid OTP and redirects to reset', async () => {
      renderRecoveryApp('/forgot-password');
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

      // Step 1: Request OTP
      await user.type(screen.getByLabelText(/admin email/i), 'admin@example.com');
      await user.click(screen.getByRole('button', { name: /request reset code/i }));

      vi.advanceTimersByTime(2000);
      await waitFor(() => {
        expect(screen.getByRole('heading', { name: /verify otp/i })).toBeInTheDocument();
      });

      const otpInput = screen.getByLabelText(/6-digit code/i);
      const submitBtn = screen.getByRole('button', { name: /verify code/i });

      // Test valid (fake gateway accepts 123456)
      await user.type(otpInput, '123456');
      await user.click(submitBtn);

      // Wait for redirect to reset page
      await waitFor(() => {
        expect(screen.getByRole('heading', { name: /set new password/i })).toBeInTheDocument();
      });
    });
  });

  describe('3. Reset Password (/forgot-password/reset)', () => {
    it('redirects back to /forgot-password if reset token is missing', async () => {
      renderRecoveryApp('/forgot-password/reset');

      await waitFor(() => {
        expect(screen.getByRole('heading', { name: /reset password/i })).toBeInTheDocument();
      });
    });

    it('validates password requirements and match', async () => {
      renderRecoveryApp('/forgot-password');
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

      // Step 1 & 2: Get to the reset screen
      await user.type(screen.getByLabelText(/admin email/i), 'admin@example.com');
      await user.click(screen.getByRole('button', { name: /request reset code/i }));
      await waitFor(() => screen.getByRole('heading', { name: /verify otp/i }));

      await user.type(screen.getByLabelText(/6-digit code/i), '123456');
      await user.click(screen.getByRole('button', { name: /verify code/i }));
      await waitFor(() => screen.getByRole('heading', { name: /set new password/i }));

      // Test Reset Page
      const submitBtn = screen.getByRole('button', { name: /reset password/i });

      // Empty submit
      await user.click(submitBtn);
      await waitFor(() => {
        expect(screen.getByText('Password is required')).toBeInTheDocument();
        expect(screen.getByText('Please confirm your password')).toBeInTheDocument();
      });

      // Mismatch submit
      const passInput = screen.getByLabelText(/^new password$/i);
      const confirmInput = screen.getByLabelText(/confirm password/i);

      await user.type(passInput, 'newsecret123');
      await user.type(confirmInput, 'wrongsecret123');
      await user.click(submitBtn);

      await waitFor(() => {
        expect(screen.getByText("Passwords don't match")).toBeInTheDocument();
      });
    });

    it('resets password and redirects to login', async () => {
      renderRecoveryApp('/forgot-password');
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

      // Step 1 & 2: Get to the reset screen
      await user.type(screen.getByLabelText(/admin email/i), 'admin@example.com');
      await user.click(screen.getByRole('button', { name: /request reset code/i }));
      await waitFor(() => screen.getByRole('heading', { name: /verify otp/i }));

      await user.type(screen.getByLabelText(/6-digit code/i), '123456');
      await user.click(screen.getByRole('button', { name: /verify code/i }));
      await waitFor(() => screen.getByRole('heading', { name: /set new password/i }));

      // Test valid submit
      const passInput = screen.getByLabelText(/^new password$/i);
      const confirmInput = screen.getByLabelText(/confirm password/i);
      const submitBtn = screen.getByRole('button', { name: /reset password/i });

      await user.type(passInput, 'newsecret123');
      await user.type(confirmInput, 'newsecret123');
      await user.click(submitBtn);

      // Should redirect to login
      await waitFor(() => {
        expect(screen.getByText(/Login Page/i)).toBeInTheDocument();
      });
    });
  });
});
