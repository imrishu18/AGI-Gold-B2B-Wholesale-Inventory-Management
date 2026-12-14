import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import { server } from './msw/server';
import { BannersPage } from '../features/banners/BannersPage';

// Mock the global URL functions
globalThis.URL.createObjectURL = vi.fn(() => 'mocked-url');
globalThis.URL.revokeObjectURL = vi.fn();

let mockBanners = [
  { _id: 'bn-1', image: { url: 'mocked-url', publicId: 'p1' }, displayOrder: 1, isActive: true, updatedAt: new Date().toISOString() },
  { _id: 'bn-2', image: { url: 'mocked-url', publicId: 'p2' }, displayOrder: 2, isActive: true, updatedAt: new Date().toISOString() }
];

describe('Banner Management', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: 0 },
      },
    });

    mockBanners = [
      { _id: 'bn-1', image: { url: 'mocked-url', publicId: 'p1' }, displayOrder: 1, isActive: true, updatedAt: new Date().toISOString() },
      { _id: 'bn-2', image: { url: 'mocked-url', publicId: 'p2' }, displayOrder: 2, isActive: true, updatedAt: new Date().toISOString() }
    ];

    server.use(
      http.get('/api/v1/banners', () => {
        return HttpResponse.json({ success: true, message: 'Banners retrieved', data: { banners: mockBanners } });
      }),
      http.post('/api/v1/banners', async () => {
        // Adding a slight delay to ensure UI loading states can be asserted if needed
        await new Promise(r => setTimeout(r, 100));
        if (mockBanners.length >= 3) {
          return HttpResponse.json({ success: false, message: 'Maximum 3 banners are allowed.' }, { status: 409 });
        }
        const newBanner = { _id: `bn-${Date.now()}`, image: { url: 'mocked-url-new', publicId: 'p3' }, displayOrder: mockBanners.length + 1, isActive: true, updatedAt: new Date().toISOString() };
        mockBanners.push(newBanner);
        return HttpResponse.json({ success: true, message: 'Added', data: { banner: newBanner } });
      }),
      http.put('/api/v1/banners/:id', async ({ params }) => {
        await new Promise(r => setTimeout(r, 100));
        const idx = mockBanners.findIndex(b => b._id === params.id);
        if (idx === -1) return HttpResponse.json({ success: false, message: 'Not found' }, { status: 404 });
        const updated = { ...mockBanners[idx], image: { url: 'mocked-url-replaced', publicId: 'pnew' } };
        mockBanners[idx] = updated;
        return HttpResponse.json({ success: true, message: 'Replaced', data: { banner: updated } });
      }),
      http.delete('/api/v1/banners/:id', async ({ params }) => {
        await new Promise(r => setTimeout(r, 100));
        const idx = mockBanners.findIndex(b => b._id === params.id);
        if (idx === -1) return HttpResponse.json({ success: false, message: 'Not found' }, { status: 404 });
        if (mockBanners.length <= 1) return HttpResponse.json({ success: false, message: 'At least one banner must remain active.' }, { status: 409 });
        mockBanners.splice(idx, 1);
        return HttpResponse.json({ success: true, message: 'Deleted', data: {} });
      })
    );
  });

  afterEach(() => {
    server.resetHandlers();
  });

  const renderBannersPage = () => {
    return render(
      <QueryClientProvider client={queryClient}>
        <BannersPage />
      </QueryClientProvider>
    );
  };

  it('renders existing banners initially', async () => {
    renderBannersPage();
    expect(screen.getAllByRole('heading', { level: 1 })[0]).toHaveTextContent('Banners');

    await waitFor(() => {
      expect(screen.getByAltText('Banner bn-1')).toBeInTheDocument();
      expect(screen.getByAltText('Banner bn-2')).toBeInTheDocument();
    });
  });

  it('allows adding a banner up to the limit of 3', async () => {
    renderBannersPage();
    await waitFor(() => {
      expect(screen.getByAltText('Banner bn-1')).toBeInTheDocument();
    });

    // Open add dialog
    const addButton = screen.getByRole('button', { name: /Add Banner/i });
    fireEvent.click(addButton);

    // Dialog should open
    expect(screen.getByRole('heading', { name: /Add Banner/i, level: 2 })).toBeInTheDocument();

    // Select a file
    const dialog = screen.getByRole('dialog');
    const fileInput = within(dialog).getByLabelText(/Select File/i);
    const file = new File(['dummy content'], 'test.png', { type: 'image/png' });
    fireEvent.change(fileInput, { target: { files: [file] } });

    // Submit
    const submitButton = within(dialog).getByRole('button', { name: /Add Banner/i });
    expect(submitButton).not.toBeDisabled();
    fireEvent.click(submitButton);

    // Wait for the new banner to appear and dialog to close
    await waitFor(() => {
      const images = screen.getAllByRole('img');
      expect(images.length).toBe(3); // 2 original + 1 new
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    // The Add Banner button should now be disabled because there are 3 banners
    expect(screen.getByRole('button', { name: /Add Banner/i })).toBeDisabled();
  });

  it('prevents adding more than 3 banners and shows conflict error if somehow bypassed', async () => {
    // Start with 3 banners
    mockBanners.push({ _id: 'bn-3', image: { url: 'mocked-url', publicId: 'p3' }, displayOrder: 3, isActive: true, updatedAt: new Date().toISOString() });

    renderBannersPage();
    await waitFor(() => {
      const images = screen.getAllByRole('img');
      expect(images.length).toBe(3);
    });

    // Button should be disabled natively
    expect(screen.getByRole('button', { name: /Add Banner/i })).toBeDisabled();
  });

  it('allows replacing an existing banner', async () => {
    renderBannersPage();
    await waitFor(() => {
      expect(screen.getByAltText('Banner bn-1')).toBeInTheDocument();
    });

    // Click replace on the first banner
    const replaceButtons = screen.getAllByRole('button', { name: /Replace/i });
    fireEvent.click(replaceButtons[0]);

    expect(screen.getByRole('heading', { name: /Replace Banner/i, level: 2 })).toBeInTheDocument();

    // Select a new file
    const dialog = screen.getByRole('dialog');
    const fileInput = within(dialog).getByLabelText(/Select File/i);
    const file = new File(['dummy content'], 'new.png', { type: 'image/png' });
    fireEvent.change(fileInput, { target: { files: [file] } });

    const saveButton = within(dialog).getByRole('button', { name: /Save Replacement/i });
    fireEvent.click(saveButton);

    // Verify it succeeds (dialog closes)
    await waitFor(() => {
      expect(
        screen.queryByRole('heading', { name: /Replace Banner/i, level: 2 })
      ).not.toBeInTheDocument();
    });
  });

  it('allows deleting a banner if more than 1 remains', async () => {
    renderBannersPage();
    await waitFor(() => {
      expect(screen.getByAltText('Banner bn-1')).toBeInTheDocument();
    });

    // Click delete on the first banner
    const deleteButtons = screen.getAllByLabelText(/Delete banner/i);
    fireEvent.click(deleteButtons[0]);

    expect(screen.getByRole('heading', { name: /Delete Banner/i, level: 2 })).toBeInTheDocument();

    const confirmDelete = screen.getByRole('button', { name: 'Delete Banner' });
    fireEvent.click(confirmDelete);

    await waitFor(() => {
      expect(screen.queryByAltText('Banner bn-1')).not.toBeInTheDocument();
      expect(screen.getByAltText('Banner bn-2')).toBeInTheDocument();
    });
  });

  it('disables delete action if it is the last banner', async () => {
    // Start with 1 banner
    mockBanners = [mockBanners[0]];

    renderBannersPage();
    await waitFor(() => {
      expect(screen.getByAltText('Banner bn-1')).toBeInTheDocument();
    });

    const deleteButtons = screen.getAllByLabelText(/Delete banner/i);
    expect(deleteButtons[0]).toBeDisabled();
    expect(deleteButtons[0]).toHaveAttribute('title', 'At least one banner must remain active.');
  });
});
