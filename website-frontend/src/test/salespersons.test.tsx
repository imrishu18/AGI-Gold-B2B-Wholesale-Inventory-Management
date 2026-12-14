import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SalespersonsPage } from '../features/salespersons/SalespersonsPage';
import { salespersonGateway } from '../features/salespersons/gateway';
import userEvent from '@testing-library/user-event';
import { PaginatedResult, SalespersonSummary } from '../features/salespersons/models';
import { OrderDetail } from '../features/orders/models';

vi.mock('../features/salespersons/gateway', async () => {
  const actual = await vi.importActual<typeof import('../features/salespersons/gateway')>(
    '../features/salespersons/gateway'
  );
  return {
    ...actual,
    salespersonGateway: {
      listSalespersons: vi.fn(),
      approveSalesperson: vi.fn(),
      blockSalesperson: vi.fn(),
      listSalespersonOrderIds: vi.fn(),
      getSalespersonOrder: vi.fn(),
    },
  };
});

describe('Salesperson Management', () => {
  let queryClient: QueryClient;

  const mockSalespersons: PaginatedResult<SalespersonSummary> = {
    items: [
      {
        id: '1',
        name: 'Pending User',
        email: 'pending@example.com',
        phone: '111',
        status: 'pending',
        orderCount: 0,
      },
      {
        id: '2',
        name: 'Active User',
        email: 'active@example.com',
        phone: '222',
        status: 'active',
        orderCount: 5,
      },
      {
        id: '3',
        name: 'Blocked User',
        email: 'blocked@example.com',
        phone: '333',
        status: 'blocked',
        orderCount: 2,
      },
    ],
    page: 1,
    limit: 10,
    total: 3,
    totalPages: 1,
    pageSize: 10,
    totalCount: 3,
  };

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
      },
    });
    vi.clearAllMocks();
  });

  function renderPage() {
    return render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <SalespersonsPage />
        </MemoryRouter>
      </QueryClientProvider>
    );
  }

  it('renders loading, empty, and data states', async () => {
    vi.mocked(salespersonGateway.listSalespersons).mockResolvedValueOnce({
      items: [],
      page: 1,
      limit: 10,
      total: 0,
      totalPages: 0,
      pageSize: 10,
      totalCount: 0,
    });

    renderPage();

    expect(screen.getByLabelText(/loading/i)).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText(/no salespersons found/i)).toBeInTheDocument();
    });

    vi.mocked(salespersonGateway.listSalespersons).mockResolvedValueOnce(mockSalespersons);

    queryClient.invalidateQueries();

    await waitFor(() => {
      expect(screen.getByText('Pending User')).toBeInTheDocument();
      expect(screen.getByText('Active User')).toBeInTheDocument();
      expect(screen.getByText('Blocked User')).toBeInTheDocument();
    });
  });

  it('allows approving a pending salesperson', async () => {
    vi.mocked(salespersonGateway.listSalespersons).mockResolvedValue(mockSalespersons);
    vi.mocked(salespersonGateway.approveSalesperson).mockResolvedValue();

    renderPage();

    await waitFor(() => {
      expect(screen.getByText('Pending User')).toBeInTheDocument();
    });

    const user = userEvent.setup();
    const approveBtn = screen.getByRole('button', { name: /approve pending user/i });
    await user.click(approveBtn);

    const confirmDialog = await screen.findByRole('dialog', { name: /approve salesperson/i });
    expect(confirmDialog).toBeInTheDocument();

    const confirmBtn = screen.getByRole('button', { name: /confirm approval/i });
    await user.click(confirmBtn);

    await waitFor(() => {
      expect(salespersonGateway.approveSalesperson).toHaveBeenCalledWith('1');
    });
  });

  it('allows blocking an active salesperson', async () => {
    vi.mocked(salespersonGateway.listSalespersons).mockResolvedValue(mockSalespersons);
    vi.mocked(salespersonGateway.blockSalesperson).mockResolvedValue();

    renderPage();

    await waitFor(() => {
      expect(screen.getByText('Active User')).toBeInTheDocument();
    });

    const user = userEvent.setup();
    const blockBtn = screen.getByRole('button', { name: /block active user/i });
    await user.click(blockBtn);

    const confirmDialog = await screen.findByRole('dialog', { name: /block salesperson/i });
    expect(confirmDialog).toBeInTheDocument();

    const confirmBtn = screen.getByRole('button', { name: /block salesperson/i });
    await user.click(confirmBtn);

    await waitFor(() => {
      expect(salespersonGateway.blockSalesperson).toHaveBeenCalledWith('2');
    });
  });

  it('shows salesperson orders and opens order detail', async () => {
    vi.mocked(salespersonGateway.listSalespersons).mockResolvedValue(mockSalespersons);
    vi.mocked(salespersonGateway.listSalespersonOrderIds).mockResolvedValue(['ORD-001', 'ORD-002']);
    vi.mocked(salespersonGateway.getSalespersonOrder).mockResolvedValue({
      id: 'ORD-001',
      businessOrderId: 'ORD-001',
      customerId: 'CUST-1',
      customerName: 'Test Customer',
      customerEmail: 'test@example.com',
      customerPhone: '1234567890',
      orderStatus: 'pending',
      paymentStatus: 'pending',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      items: [],
      totalQuantity: 0,
      subtotal: 0,
      tax: 0,
      discountTotal: 0,
      totalAmount: 0,
      total: 0,
      placedBy: 'salesperson',
      salespersonName: 'Active User',
      invoiceId: undefined,
      invoiceUrl: undefined,
      invoiceName: undefined,
      invoiceMimeType: undefined,
      invoiceSize: undefined,
      invoiceUploadedAt: undefined,
    } as unknown as OrderDetail);

    renderPage();

    await waitFor(() => {
      expect(screen.getByText('Active User')).toBeInTheDocument();
    });

    const user = userEvent.setup();
    const ordersBtn = screen.getByRole('button', { name: /show orders for active user/i });
    await user.click(ordersBtn);

    const dialog = await screen.findByRole('dialog', { name: /orders for active user/i });
    expect(dialog).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('Order ID: ORD-001')).toBeInTheDocument();
    });

    const orderLink = screen.getByRole('button', { name: /view details for order ORD-001/i });
    await user.click(orderLink);

    // Order detail view should be rendered
    await waitFor(() => {
      expect(salespersonGateway.getSalespersonOrder).toHaveBeenCalledWith(
        '2',
        'ORD-001',
        expect.anything()
      );
    });

    await waitFor(() => {
      expect(screen.getByText('Order ORD-001')).toBeInTheDocument();
    });
  });
});
