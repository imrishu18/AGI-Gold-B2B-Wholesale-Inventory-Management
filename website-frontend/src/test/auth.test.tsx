import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { HttpResponse, http } from 'msw';
import { AuthProvider, useAuth } from '../auth/AuthProvider';
import { Login } from '../features/auth/Login';
import { ProtectedRoute } from '../components/layout/ProtectedRoute';
import { server } from './msw/server';



function TestProfile() {
  const { user, logout } = useAuth();
  return (
    <div>
      <h1 data-testid="profile-header">Profile: {user?.name}</h1>
      <button onClick={() => logout()}>Logout</button>
    </div>
  );
}

import { setAccessToken } from '../auth/token';

describe('Authentication Flow', () => {
  beforeEach(() => {
    setAccessToken(null);
  });

  afterEach(() => {
    setAccessToken(null);
  });

  const renderApp = (initialRoute = '/') => {
    return render(
      <MemoryRouter initialEntries={[initialRoute]}>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route element={<ProtectedRoute />}>
              <Route path="/" element={<TestProfile />} />
              <Route path="/products" element={<TestProfile />} />
            </Route>
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    );
  };

  it('redirects unauthenticated users from protected route to login', async () => {
    renderApp('/products');

    // Wait for the bootstrap to finish and redirect to happen
    await waitFor(() => {
      expect(screen.getByText(/Admin Portal/i)).toBeInTheDocument();
    });
  });

  it('restores an authenticated session during bootstrap before leaving protected routes', async () => {
    let refreshRequested = false;
    server.use(
      http.post('/api/v1/auth/refresh-token', async () => {
        refreshRequested = true;
        await new Promise((resolve) => setTimeout(resolve, 50));
        return HttpResponse.json({
          success: true,
          message: 'Session refreshed',
          data: {
            user: {
              id: 'admin-123',
              name: 'System Admin',
              email: 'admin@hardware.local',
              role: 'admin',
            },
            tokens: { accessToken: 'fake-access-token' },
          },
        });
      })
    );

    renderApp('/products');

    expect(screen.queryByText(/Admin Portal/i)).not.toBeInTheDocument();

    await waitFor(() => {
      expect(refreshRequested).toBe(true);
      expect(screen.getByTestId('profile-header')).toHaveTextContent('Profile: System Admin');
    });
    expect(screen.queryByText(/Admin Portal/i)).not.toBeInTheDocument();
  });

  it('validates required fields on login', async () => {
    renderApp('/login');
    const user = userEvent.setup();

    const submitBtn = screen.getByRole('button', { name: /sign in/i });
    await user.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByText('Login identifier is required')).toBeInTheDocument();
      expect(screen.getByText('Password is required')).toBeInTheDocument();
    });
  });

  it('toggles password visibility', async () => {
    renderApp('/login');
    const user = userEvent.setup();

    const passwordInput = screen.getByLabelText(/^password$/i);
    expect(passwordInput).toHaveAttribute('type', 'password');

    const toggleBtn = screen.getByRole('button', { name: /show password/i });
    await user.click(toggleBtn);

    expect(passwordInput).toHaveAttribute('type', 'text');

    await user.click(screen.getByRole('button', { name: /hide password/i }));
    expect(passwordInput).toHaveAttribute('type', 'password');
  });

  it('shows generic error on invalid credentials and preserves identifier but clears password', async () => {
    renderApp('/login');
    const user = userEvent.setup();

    const idInput = screen.getByLabelText(/login identifier/i);
    const passInput = screen.getByLabelText(/^password$/i);
    const submitBtn = screen.getByRole('button', { name: /sign in/i });

    await user.type(idInput, 'wrong');
    await user.type(passInput, 'secret');
    await user.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByText('Invalid login identifier or password.')).toBeInTheDocument();
    });

    // Identifier is preserved
    expect(idInput).toHaveValue('wrong');
    // Password is cleared
    expect(passInput).toHaveValue('');
  });

  it('shows rate limit error on rate limit simulation', async () => {
    renderApp('/login');
    const user = userEvent.setup();

    const idInput = screen.getByLabelText(/login identifier/i);
    const passInput = screen.getByLabelText(/^password$/i);
    const submitBtn = screen.getByRole('button', { name: /sign in/i });

    await user.type(idInput, 'rate');
    await user.type(passInput, 'secret');
    await user.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByText('Too many attempts. Please try again later.')).toBeInTheDocument();
    });
  });

  it('authenticates user and redirects to intended destination', async () => {
    // Start at /products, which will redirect to /login with state
    renderApp('/products');
    const user = userEvent.setup();

    await waitFor(() => {
      expect(screen.getByText(/Admin Portal/i)).toBeInTheDocument();
    });

    const idInput = screen.getByLabelText(/login identifier/i);
    const passInput = screen.getByLabelText(/^password$/i);
    const submitBtn = screen.getByRole('button', { name: /sign in/i });

    await user.type(idInput, 'admin@example.com');
    await user.type(passInput, 'password123');
    await user.click(submitBtn);

    // Wait for the login to succeed and redirect back to /products (which renders TestProfile)
    await waitFor(() => {
      expect(screen.getByTestId('profile-header')).toHaveTextContent('Profile: System Admin');
    });
  });

  it('logs out and redirects to login', async () => {
    renderApp('/');
    const user = userEvent.setup();

    // First login
    await waitFor(() => {
      expect(screen.getByText(/Admin Portal/i)).toBeInTheDocument();
    });

    const idInput = screen.getByLabelText(/login identifier/i);
    const passInput = screen.getByLabelText(/^password$/i);
    const submitBtn = screen.getByRole('button', { name: /sign in/i });

    await user.type(idInput, 'admin@example.com');
    await user.type(passInput, 'password123');
    await user.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByTestId('profile-header')).toHaveTextContent('Profile: System Admin');
    });

    const logoutBtn = screen.getByRole('button', { name: /logout/i });
    await user.click(logoutBtn);

    await waitFor(() => {
      expect(screen.getByText(/Admin Portal/i)).toBeInTheDocument();
    });
  });
});
