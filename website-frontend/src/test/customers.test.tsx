import { render, screen, waitFor, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CustomerManager } from '../features/customers/CustomerManager';
import { customerGateway } from '../features/customers/gateway';
import { CustomerSummary, CustomerDetail, PaginatedResult } from '../features/customers/models';

vi.mock('../features/customers/gateway', () => ({
  customerGateway: {
    listCustomers: vi.fn(),
    getCustomer: vi.fn(),
    changeCustomerCategory: vi.fn(),
  },
}));

describe('CustomerManager', () => {
  let queryClient: QueryClient;

  const mockCustomers: CustomerSummary[] = [
    { id: '1', name: 'Alpha Co', phone: '123', category: 'A', email: 'a@a.com', panGst: 'PAN1' },
    { id: '2', name: 'Beta Ltd', phone: '456', category: 'B' },
  ];

  const mockDetail: CustomerDetail = {
    ...mockCustomers[0],
    createdDate: '2024-01-01',
    activeState: true,
    document: 'https://example.com/doc',
  };

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: 0 },
      },
    });
    vi.clearAllMocks();

    vi.mocked(customerGateway.listCustomers).mockResolvedValue({
      items: mockCustomers,
      page: 1,
      pageSize: 10,
      totalCount: 2,
      totalPages: 1,
    } as PaginatedResult<CustomerSummary>);

    vi.mocked(customerGateway.getCustomer).mockResolvedValue(mockDetail);
  });

  const renderComponent = () => {
    return render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <CustomerManager />
        </MemoryRouter>
      </QueryClientProvider>
    );
  };

  it('renders customer list', async () => {
    renderComponent();

    await waitFor(() => {
      expect(screen.getByText('Alpha Co')).toBeInTheDocument();
      expect(screen.getByText('Beta Ltd')).toBeInTheDocument();
    });
  });

  it('applies search filter', async () => {
    const user = userEvent.setup();
    renderComponent();

    const searchInput = screen.getByPlaceholderText(/Search by name/i);
    await user.type(searchInput, 'Alpha');

    await waitFor(() => {
      expect(customerGateway.listCustomers).toHaveBeenCalledWith(
        expect.objectContaining({ search: 'Alpha' }),
        expect.anything()
      );
    });
  });

  it('applies category filter', async () => {
    const user = userEvent.setup();
    renderComponent();

    const categorySelect = screen.getByRole('combobox', { name: /Category/i });
    await user.selectOptions(categorySelect, 'A');

    await waitFor(() => {
      expect(customerGateway.listCustomers).toHaveBeenCalledWith(
        expect.objectContaining({ category: 'A' }),
        expect.anything()
      );
    });
  });

  it('opens and loads customer detail drawer', async () => {
    const user = userEvent.setup();
    renderComponent();

    await waitFor(() => {
      expect(screen.getByText('Alpha Co')).toBeInTheDocument();
    });

    const viewButtons = screen.getAllByRole('button', { name: /View/i });
    await user.click(viewButtons[0]); // Click view on first customer

    await waitFor(() => {
      expect(customerGateway.getCustomer).toHaveBeenCalledWith('1', expect.anything());
    });

    // Dialog title
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Customer Details')).toBeInTheDocument();

    // Document link
    const docLink = screen.getByRole('link', { name: /View Document/i });
    expect(docLink).toHaveAttribute('href', 'https://example.com/doc');
    expect(docLink).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('handles category change safely', async () => {
    const user = userEvent.setup();
    vi.mocked(customerGateway.changeCustomerCategory).mockResolvedValue();

    renderComponent();

    await waitFor(() => {
      expect(screen.getByText('Alpha Co')).toBeInTheDocument();
    });

    const changeCatButtons = screen.getAllByRole('button', { name: /Change Category/i });
    await user.click(changeCatButtons[0]);

    const dialog = await screen.findByRole('dialog', { name: /Change Customer Category/i });
    expect(dialog).toBeInTheDocument();

    const dialogSelect = within(dialog).getByRole('combobox', { name: /Category/i });
    await user.selectOptions(dialogSelect, 'B'); // Change to B

    const saveButton = within(dialog).getByRole('button', { name: /Save Changes/i });
    expect(saveButton).not.toBeDisabled();
    await user.click(saveButton);

    await waitFor(() => {
      expect(customerGateway.changeCustomerCategory).toHaveBeenCalledWith('1', 'B');
    });

    // Ensure dialog closes
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });
});
