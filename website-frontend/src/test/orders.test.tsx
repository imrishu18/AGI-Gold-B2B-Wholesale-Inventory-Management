import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { OrdersPage, OrderDetail } from '../features/orders';
import { orderGateway, MockOrderGateway } from '../features/orders/gateway';
import userEvent from '@testing-library/user-event';
import { NormalizedApiError } from '../api/errors';

// We use the same singleton mock pattern from other tests
vi.mock('../features/orders/gateway', async () => {
  const actual = await vi.importActual<typeof import('../features/orders/gateway')>(
    '../features/orders/gateway'
  );
  return {
    ...actual,
    orderGateway: new actual.MockOrderGateway(),
  };
});

const createTestQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

function renderWithProviders(ui: React.ReactNode, initialEntries = ['/orders']) {
  const queryClient = createTestQueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={initialEntries}>
        <Routes>
          <Route path="/orders" element={ui} />
          <Route path="/orders/:orderId" element={<OrderDetail />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('Order Management', () => {
  beforeEach(() => {
    (orderGateway as MockOrderGateway).reset();
  });

  describe('Order List', () => {
    it('displays orders and handles search filtering', async () => {
      renderWithProviders(<OrdersPage />);

      // Should see loading state initially, then the table
      expect(await screen.findByRole('table')).toBeInTheDocument();

      // Should find the mocked orders
      expect(screen.getByText('Alice Smith')).toBeInTheDocument();
      expect(screen.getByText('Bob Jones')).toBeInTheDocument();

      // Search
      const searchInput = screen.getByPlaceholderText(/Search by ID/i);
      await userEvent.type(searchInput, 'Alice');

      await waitFor(() => {
        expect(screen.getByText('Alice Smith')).toBeInTheDocument();
        expect(screen.queryByText('Bob Jones')).not.toBeInTheDocument();
      });
    });

    it('filters by status', async () => {
      renderWithProviders(<OrdersPage />);
      expect(await screen.findByRole('table')).toBeInTheDocument();

      const statusSelect = screen.getByRole('combobox', { name: /Order Status/i });
      await userEvent.selectOptions(statusSelect, 'confirmed');

      await waitFor(() => {
        expect(screen.getByText('Bob Jones')).toBeInTheDocument();
        expect(screen.queryByText('Alice Smith')).not.toBeInTheDocument();
      });
    });
  });

  describe('Order Details and Mutations', () => {
    it('navigates to order details and updates order status', async () => {
      renderWithProviders(<OrdersPage />);

      const viewLinks = await screen.findAllByRole('link', { name: /View/i });
      fireEvent.click(viewLinks[0]); // Click first order (ORD-1001, Alice Smith, pending)

      // Wait for detail page
      expect(
        await screen.findByRole('heading', { name: 'Order ORD-1001', level: 1 })
      ).toBeInTheDocument();

      // Update status
      const updateBtns = screen.getAllByRole('button', { name: /Update/i });
      // The first "Update" button should be for Order Status
      fireEvent.click(updateBtns[0]);

      const dialog = await screen.findByRole('dialog');
      expect(
        within(dialog).getByRole('heading', { name: 'Update Order Status' })
      ).toBeInTheDocument();

      const select = within(dialog).getByRole('combobox');
      await userEvent.selectOptions(select, 'confirmed');

      const confirmBtn = within(dialog).getByRole('button', { name: 'Update Status' });
      fireEvent.click(confirmBtn);

      await waitFor(() => {
        // The dialog should close and the badge should change to confirmed
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      });
    });

    it('updates payment status', async () => {
      renderWithProviders(<OrderDetail />, ['/orders/ord-1']);

      expect(
        await screen.findByRole('heading', { name: 'Order ORD-1001', level: 1 })
      ).toBeInTheDocument();

      // Update payment
      const updateBtns = screen.getAllByRole('button', { name: /Update/i });
      // The second "Update" button should be for Payment Status
      fireEvent.click(updateBtns[1]);

      const dialog = await screen.findByRole('dialog');
      expect(
        within(dialog).getByRole('heading', { name: 'Update Payment Status' })
      ).toBeInTheDocument();

      const select = within(dialog).getByRole('combobox');
      await userEvent.selectOptions(select, 'paid');

      const confirmBtn = within(dialog).getByRole('button', { name: 'Update Payment' });
      fireEvent.click(confirmBtn);

      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      });
    });

    it('edits quantities for a pending order', async () => {
      renderWithProviders(<OrderDetail />, ['/orders/ord-1']);

      expect(
        await screen.findByRole('heading', { name: 'Order ORD-1001', level: 1 })
      ).toBeInTheDocument();

      const editQtyBtn = screen.getByRole('button', { name: /Edit Quantities/i });
      fireEvent.click(editQtyBtn);

      const dialog = await screen.findByRole('dialog');
      expect(within(dialog).getByRole('heading', { name: 'Edit Quantities' })).toBeInTheDocument();

      const qtyInputs = within(dialog).getAllByRole('spinbutton');

      // Change first item quantity to 5
      await userEvent.clear(qtyInputs[0]);
      await userEvent.type(qtyInputs[0], '5');

      const saveBtn = within(dialog).getByRole('button', { name: /Save Quantities/i });
      fireEvent.click(saveBtn);

      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      });
    });

    it('displays reservation states and legacy metadata safely', async () => {
      renderWithProviders(<OrderDetail />, ['/orders/ord-1']);
      expect(await screen.findByText('Reservation Status')).toBeInTheDocument();
      expect(screen.getByText('Reserved')).toBeInTheDocument();
      expect(screen.getAllByText(/Stock reserved until/).length).toBeGreaterThan(0);

      (orderGateway as MockOrderGateway).reset();
      renderWithProviders(<OrderDetail />, ['/orders/ord-2']);
      expect(await screen.findByText('Consumed on confirmation')).toBeInTheDocument();
      expect(
        screen.getAllByText('Reservation consumed when the order was confirmed').length
      ).toBeGreaterThan(0);

      (orderGateway as MockOrderGateway).reset();
      const released = (orderGateway as MockOrderGateway).orders[0];
      released.orderStatus = 'cancelled';
      released.reservation = {
        status: 'released',
        reservedAt: '2026-08-05T10:00:00.000Z',
        expiresAt: '2026-08-07T10:00:00.000Z',
        completedAt: '2026-08-06T10:00:00.000Z',
        reason: 'pending_cancelled',
      };
      renderWithProviders(<OrderDetail />, ['/orders/ord-1']);
      expect(await screen.findByText('Released')).toBeInTheDocument();
      expect(screen.getByText('Manual cancellation')).toBeInTheDocument();

      (orderGateway as MockOrderGateway).reset();
      const expired = (orderGateway as MockOrderGateway).orders[0];
      expired.orderStatus = 'cancelled';
      expired.reservation = {
        status: 'expired',
        reservedAt: '2026-08-05T10:00:00.000Z',
        expiresAt: '2026-08-07T10:00:00.000Z',
        completedAt: '2026-08-07T10:00:00.000Z',
        reason: 'reservation_expired',
      };
      renderWithProviders(<OrderDetail />, ['/orders/ord-1']);
      expect(
        (await screen.findAllByText('Reservation expired after 48 hours')).length
      ).toBeGreaterThan(0);
      expect(
        screen.getAllByText('Cancellation caused by reservation expiry').length
      ).toBeGreaterThan(0);

      (orderGateway as MockOrderGateway).reset();
      delete (orderGateway as MockOrderGateway).orders[0].reservation;
      renderWithProviders(<OrderDetail />, ['/orders/ord-1']);
      expect(
        await screen.findByText('Legacy pending order — stock is not reserved')
      ).toBeInTheDocument();
    });

    it('shows pending legacy reservation detail once and hides missing metadata rows', async () => {
      delete (orderGateway as MockOrderGateway).orders[0].reservation;

      renderWithProviders(<OrderDetail />, ['/orders/ord-1']);

      expect(
        await screen.findByText('Legacy pending order — stock is not reserved')
      ).toBeInTheDocument();
      expect(screen.getAllByText('Legacy pending order — stock is not reserved')).toHaveLength(1);
      expect(
        screen.getByText(
          'This order was created before stock reservations were enabled. Its stock is not currently reserved.'
        )
      ).toBeInTheDocument();
      expect(screen.queryByText('Reserved at')).not.toBeInTheDocument();
      expect(screen.queryByText('Reserved until')).not.toBeInTheDocument();
      expect(screen.queryByText('Completed at')).not.toBeInTheDocument();
      expect(screen.queryByText('Reservation result')).not.toBeInTheDocument();
      expect(screen.queryByText('none')).not.toBeInTheDocument();
    });

    it('shows confirmed legacy orders without pending reservation warning', async () => {
      delete (orderGateway as MockOrderGateway).orders[1].reservation;

      renderWithProviders(<OrderDetail />, ['/orders/ord-2']);

      expect(await screen.findByText('Legacy order')).toBeInTheDocument();
      expect(
        screen.queryByText(
          'This order was created before stock reservations were enabled. Its stock is not currently reserved.'
        )
      ).not.toBeInTheDocument();
      expect(screen.queryByText('Reservation result')).not.toBeInTheDocument();
    });

    it('shows cancelled legacy orders without manufacturing reservation metadata', async () => {
      const order = (orderGateway as MockOrderGateway).orders[0];
      order.orderStatus = 'cancelled';
      delete order.reservation;

      renderWithProviders(<OrderDetail />, ['/orders/ord-1']);

      expect(await screen.findByText('Legacy order')).toBeInTheDocument();
      expect(screen.queryByText('Reservation result')).not.toBeInTheDocument();
      expect(screen.queryByText('none')).not.toBeInTheDocument();
    });

    it('shows pending legacy reservation state in the order list', async () => {
      delete (orderGateway as MockOrderGateway).orders[0].reservation;

      renderWithProviders(<OrdersPage />);

      expect(
        await screen.findByText('Legacy pending order — stock is not reserved')
      ).toBeInTheDocument();
    });

    it('shows confirmed legacy reservation state compactly in the order list', async () => {
      delete (orderGateway as MockOrderGateway).orders[1].reservation;

      renderWithProviders(<OrdersPage />);

      expect(await screen.findByText('Legacy order')).toBeInTheDocument();
      expect(
        screen.queryByText('Legacy pending order — stock is not reserved')
      ).not.toBeInTheDocument();
    });

    it('shows cancelled legacy reservation state compactly in the order list', async () => {
      const order = (orderGateway as MockOrderGateway).orders[0];
      order.orderStatus = 'cancelled';
      delete order.reservation;

      renderWithProviders(<OrdersPage />);

      expect(await screen.findByText('Legacy order')).toBeInTheDocument();
      expect(
        screen.queryByText('Legacy pending order — stock is not reserved')
      ).not.toBeInTheDocument();
    });

    it('prevents duplicate confirmation submissions while pending', async () => {
      const user = userEvent.setup();
      let resolveMutation: (() => void) | undefined;
      const statusSpy = vi.spyOn(orderGateway, 'updateOrderStatus').mockImplementation(
        () =>
          new Promise<void>((resolve) => {
            resolveMutation = resolve;
          })
      );

      renderWithProviders(<OrderDetail />, ['/orders/ord-1']);
      expect(
        await screen.findByRole('heading', { name: 'Order ORD-1001', level: 1 })
      ).toBeInTheDocument();
      await user.click(screen.getAllByRole('button', { name: /Update/i })[0]);
      const dialog = await screen.findByRole('dialog');
      await user.selectOptions(within(dialog).getByRole('combobox'), 'confirmed');
      const confirmBtn = within(dialog).getByRole('button', { name: 'Update Status' });
      await user.click(confirmBtn);
      await user.click(confirmBtn);

      expect(statusSpy).toHaveBeenCalledTimes(1);
      resolveMutation?.();
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      statusSpy.mockRestore();
    });

    it('shows reservation confirmation errors', async () => {
      const user = userEvent.setup();
      vi.spyOn(orderGateway, 'updateOrderStatus').mockRejectedValueOnce(
        new NormalizedApiError('CONFLICT', 'Expired', undefined, undefined, 'RESERVATION_EXPIRED')
      );

      renderWithProviders(<OrderDetail />, ['/orders/ord-1']);
      expect(
        await screen.findByRole('heading', { name: 'Order ORD-1001', level: 1 })
      ).toBeInTheDocument();
      await user.click(screen.getAllByRole('button', { name: /Update/i })[0]);
      const dialog = await screen.findByRole('dialog');
      await user.selectOptions(within(dialog).getByRole('combobox'), 'confirmed');
      await user.click(within(dialog).getByRole('button', { name: 'Update Status' }));

      expect(
        await within(dialog).findByText('This reservation has expired and its stock was released.')
      ).toBeInTheDocument();
    });

    it('shows quantity-edit availability and reservation conflict details', async () => {
      const user = userEvent.setup();
      const order = (orderGateway as MockOrderGateway).orders[0];
      order.items[0].availableQuantity = 100;
      vi.spyOn(orderGateway, 'updateOrderQuantities').mockRejectedValueOnce(
        new NormalizedApiError(
          'CONFLICT',
          'Insufficient stock',
          undefined,
          undefined,
          'INSUFFICIENT_AVAILABLE_STOCK',
          {
            productId: 'prod-1',
            productName: 'Widget A',
            requestedQuantity: 5,
            availableQuantity: 3,
          }
        )
      );

      renderWithProviders(<OrderDetail />, ['/orders/ord-1']);
      expect(
        await screen.findByRole('heading', { name: 'Order ORD-1001', level: 1 })
      ).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: /Edit Quantities/i }));
      const dialog = await screen.findByRole('dialog');
      expect(within(dialog).getByText('Reservation status: Reserved')).toBeInTheDocument();
      expect(within(dialog).getByText(/Original reservation deadline:/)).toBeInTheDocument();

      const qtyInput = within(dialog).getAllByRole('spinbutton')[0];
      await user.clear(qtyInput);
      await user.type(qtyInput, '5');
      await user.click(within(dialog).getByRole('button', { name: /Save Quantities/i }));

      expect((await within(dialog).findAllByText('Widget A')).length).toBeGreaterThan(0);
      expect(within(dialog).getByText('Requested quantity: 5')).toBeInTheDocument();
      expect(within(dialog).getByText('Available quantity: 3')).toBeInTheDocument();
    });

    it('uploads an invoice', async () => {
      renderWithProviders(<OrderDetail />, ['/orders/ord-1']);

      expect(
        await screen.findByRole('heading', { name: 'Order ORD-1001', level: 1 })
      ).toBeInTheDocument();

      const uploadBtn = screen.getByRole('button', { name: /Upload Invoice/i });
      fireEvent.click(uploadBtn);

      const dialog = await screen.findByRole('dialog');
      expect(within(dialog).getByRole('heading', { name: 'Upload Invoice' })).toBeInTheDocument();

      const fileInput = dialog.querySelector('input[type="file"]') as HTMLInputElement;
      expect(fileInput).toBeInTheDocument();

      const file = new File(['dummy content'], 'invoice.pdf', { type: 'application/pdf' });
      await userEvent.upload(fileInput, file);

      const submitBtn = within(dialog).getByRole('button', { name: 'Upload' });
      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      });
    });
  });
});
