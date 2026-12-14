import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AdminShell } from '../components/layout/AdminShell';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '../auth/AuthProvider';

describe('AdminShell and Navigation', () => {
  beforeEach(() => {
    // Reset online status before each test
    vi.stubGlobal('navigator', { onLine: true });
  });

  const renderShell = (initialRoute = '/banners') => {
    const queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
      },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[initialRoute]}>
          <AuthProvider>
            <Routes>
              <Route path="/" element={<AdminShell />}>
                <Route path="banners" element={<div data-testid="page-content">Banners Page</div>} />
                <Route
                  path="products"
                  element={<div data-testid="page-content">Products Page</div>}
                />
              </Route>
            </Routes>
          </AuthProvider>
        </MemoryRouter>
      </QueryClientProvider>
    );
  };

  it('renders desktop sidebar with correct navigation items', () => {
    renderShell();

    // Test for sidebar nav existence (should have navigation role)
    const navs = screen.getAllByRole('navigation');
    expect(navs.length).toBeGreaterThan(0);

    // Check for specific links
    const bannersLink = screen.getAllByRole('link', { name: /Banners/i })[0];
    const productsLink = screen.getAllByRole('link', { name: /Products/i })[0];
    const customersLink = screen.getAllByRole('link', { name: /Customers/i })[0];
    const ordersLink = screen.getAllByRole('link', { name: /Orders/i })[0];
    const salespersonsLink = screen.getAllByRole('link', { name: /Salespersons/i })[0];

    expect(bannersLink).toBeInTheDocument();
    expect(productsLink).toBeInTheDocument();
    expect(customersLink).toBeInTheDocument();
    expect(ordersLink).toBeInTheDocument();
    expect(salespersonsLink).toBeInTheDocument();
  });

  it('indicates the active route correctly', () => {
    renderShell('/products');

    // In our implementation, the active link receives specific classes like text-primary
    const productsLinks = screen.getAllByRole('link', { name: /Products/i });
    // Assuming the desktop link is the first one found
    const activeLink = productsLinks[0];

    expect(activeLink.className).toContain('text-primary');
    expect(activeLink.className).toContain('bg-primary/10');
  });

  it('opens mobile drawer when menu button is clicked', () => {
    renderShell();

    const menuButton = screen.getByRole('button', { name: /Open navigation menu/i });
    expect(menuButton).toBeInTheDocument();

    // Dialogue should be closed initially (not visible/in document based on dialog implementation)
    // Wait, the Dialog component always renders a <dialog> element. We can check if it's open.
    // It shouldn't be fully visible. We can test interaction by firing the event
    fireEvent.click(menuButton);

    // After click, the dialog should be open
    const openDialog = document.querySelector('dialog[open]');
    expect(openDialog).toBeInTheDocument();
  });

  it('displays offline banner when network is offline', () => {
    renderShell();

    // Initially online
    expect(screen.queryByText(/You are currently offline/i)).not.toBeInTheDocument();

    // Go offline
    fireEvent(window, new Event('offline'));
    expect(screen.getByText(/You are currently offline/i)).toBeInTheDocument();

    // Go back online
    fireEvent(window, new Event('online'));
    expect(screen.queryByText(/You are currently offline/i)).not.toBeInTheDocument();
  });

  it('includes skip to content link', () => {
    renderShell();
    const skipLink = screen.getByRole('link', { name: /Skip to content/i });
    expect(skipLink).toBeInTheDocument();
    expect(skipLink.getAttribute('href')).toBe('#main-content');
  });
});
