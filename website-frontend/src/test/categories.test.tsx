import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { ProductsPage } from '../features/categories/ProductsPage';
import { categoryGateway, MockCategoryGateway } from '../features/categories/gateway';

globalThis.URL.createObjectURL = vi.fn(() => 'mocked-url');
globalThis.URL.revokeObjectURL = vi.fn();

vi.mock('../features/categories/gateway', async () => {
  const actual = await vi.importActual('../features/categories/gateway');
  return {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ...(actual as any),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    categoryGateway: new (actual as any).MockCategoryGateway(),
  };
});

describe('Category Management', () => {
  let queryClient: QueryClient;

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: 0 },
      },
    });

    Object.setPrototypeOf(categoryGateway, MockCategoryGateway.prototype);
    categoryGateway.listCategories = MockCategoryGateway.prototype.listCategories;
    categoryGateway.createCategory = MockCategoryGateway.prototype.createCategory;
    categoryGateway.updateCategory = MockCategoryGateway.prototype.updateCategory;
    categoryGateway.deleteCategory = MockCategoryGateway.prototype.deleteCategory;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (categoryGateway as any).categories = [
      { id: 'cat-1', name: 'Power Tools', imageUrl: 'url1' },
      { id: 'cat-2', name: 'Hand Tools', imageUrl: 'url2' },
    ];
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  const renderProductsPage = () => {
    return render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <ProductsPage />
        </MemoryRouter>
      </QueryClientProvider>
    );
  };

  it('Product page opens Category Manager and renders categories', async () => {
    renderProductsPage();

    const manageBtn = screen.getByRole('button', { name: /Manage Categories/i });
    fireEvent.click(manageBtn);

    const dialog =
      screen.getAllByRole('dialog').find((d) => d.textContent?.includes('Manage Categories')) ||
      screen.getAllByRole('dialog')[0];
    expect(
      within(dialog).getByRole('heading', { name: /Manage Categories/i, level: 2 })
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(within(dialog).getByText('Power Tools')).toBeInTheDocument();
      expect(within(dialog).getByText('Hand Tools')).toBeInTheDocument();
    });
  });

  it('allows creating a new category with a required image', async () => {
    renderProductsPage();
    fireEvent.click(screen.getByRole('button', { name: /Manage Categories/i }));

    const dialog =
      screen.getAllByRole('dialog').find((d) => d.textContent?.includes('Manage Categories')) ||
      screen.getAllByRole('dialog')[0];

    await waitFor(() => {
      expect(within(dialog).getByText('Power Tools')).toBeInTheDocument();
    });
    fireEvent.click(within(dialog).getByRole('button', { name: /Add Category/i }));

    expect(
      within(dialog).getByRole('heading', { name: /Add Category/i, level: 2 })
    ).toBeInTheDocument();

    const nameInput = screen.getByLabelText(/Category Name/i);
    fireEvent.change(nameInput, { target: { value: 'Safety Gear' } });

    // Submit disabled until image is selected
    const submitBtn = within(dialog).getByRole('button', { name: /Create Category/i });
    expect(submitBtn).toBeDisabled();

    const fileInput = screen.getByLabelText(/Category Image/i);
    const file = new File(['dummy content'], 'safety.png', { type: 'image/png' });
    fireEvent.change(fileInput, { target: { files: [file] } });

    expect(submitBtn).not.toBeDisabled();
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(
        screen.queryByRole('heading', { name: /Add Category/i, level: 2 })
      ).not.toBeInTheDocument();
      expect(screen.getAllByText('Safety Gear')[0]).toBeInTheDocument();
    });
  });

  it('shows conflict error when creating a category with duplicate name', async () => {
    renderProductsPage();
    fireEvent.click(screen.getByRole('button', { name: /Manage Categories/i }));

    const dialog =
      screen.getAllByRole('dialog').find((d) => d.textContent?.includes('Manage Categories')) ||
      screen.getAllByRole('dialog')[0];

    await waitFor(() => expect(within(dialog).getByText('Power Tools')).toBeInTheDocument());
    fireEvent.click(within(dialog).getByRole('button', { name: /Add Category/i }));

    const nameInput = screen.getByLabelText(/Category Name/i);
    fireEvent.change(nameInput, { target: { value: 'Power Tools' } });

    const fileInput = screen.getByLabelText(/Category Image/i);
    const file = new File(['dummy content'], 'test.png', { type: 'image/png' });
    fireEvent.change(fileInput, { target: { files: [file] } });

    fireEvent.click(within(dialog).getByRole('button', { name: /Create Category/i }));

    await waitFor(() => {
      expect(screen.getByText('Name already exists')).toBeInTheDocument();
    });
  });

  it('allows editing a category name without replacing the image', async () => {
    renderProductsPage();
    fireEvent.click(screen.getByRole('button', { name: /Manage Categories/i }));

    const dialog =
      screen
        .getAllByRole('dialog')
        .find(
          (d) =>
            d.textContent?.includes('Manage Categories') || d.textContent?.includes('Edit Category')
        ) || screen.getAllByRole('dialog')[0];

    await waitFor(() => expect(within(dialog).getByText('Hand Tools')).toBeInTheDocument());

    const editBtns = within(dialog).getAllByRole('button', { name: /Edit/i });
    fireEvent.click(editBtns[1]); // Edit Hand Tools

    expect(
      within(dialog).getByRole('heading', { name: /Edit Category/i, level: 2 })
    ).toBeInTheDocument();

    // Check old image preview is rendered
    expect(screen.getByText('Current Image')).toBeInTheDocument();

    const nameInput = screen.getByLabelText(/Category Name/i);
    fireEvent.change(nameInput, { target: { value: 'Premium Hand Tools' } });

    // Save Changes without uploading new image should be enabled
    const submitBtn = within(dialog).getByRole('button', { name: /Save Changes/i });
    expect(submitBtn).not.toBeDisabled();
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(
        screen.queryByRole('heading', { name: /Edit Category/i, level: 2 })
      ).not.toBeInTheDocument();
      expect(screen.getAllByText('Premium Hand Tools')[0]).toBeInTheDocument();
    });
  });

  it('allows deleting a category without active products', async () => {
    renderProductsPage();
    fireEvent.click(screen.getByRole('button', { name: /Manage Categories/i }));

    const dialog =
      screen.getAllByRole('dialog').find((d) => d.textContent?.includes('Manage Categories')) ||
      screen.getAllByRole('dialog')[0];

    await waitFor(() => expect(within(dialog).getByText('Hand Tools')).toBeInTheDocument());

    const deleteBtns = within(dialog).getAllByRole('button', { name: /Delete/i });
    fireEvent.click(deleteBtns[1]); // Delete Hand Tools

    const deleteDialog =
      screen.getAllByRole('dialog').find((d) => d.textContent?.includes('Delete Category')) ||
      screen.getAllByRole('dialog')[1];
    expect(
      within(deleteDialog).getByRole('heading', { name: /Delete Category/i, level: 2 })
    ).toBeInTheDocument();

    fireEvent.click(within(deleteDialog).getByRole('button', { name: /Delete Category/i }));

    await waitFor(() => {
      expect(within(dialog).queryByText('Hand Tools')).not.toBeInTheDocument();
      expect(within(dialog).getByText('Power Tools')).toBeInTheDocument();
    });
  });

  it('blocks deletion of a category if active products use it', async () => {
    renderProductsPage();
    fireEvent.click(screen.getByRole('button', { name: /Manage Categories/i }));

    const dialog =
      screen.getAllByRole('dialog').find((d) => d.textContent?.includes('Manage Categories')) ||
      screen.getAllByRole('dialog')[0];

    await waitFor(() => expect(within(dialog).getByText('Power Tools')).toBeInTheDocument());

    const deleteBtns = within(dialog).getAllByRole('button', { name: /Delete/i });
    fireEvent.click(deleteBtns[0]); // Delete Power Tools

    const deleteDialog =
      screen.getAllByRole('dialog').find((d) => d.textContent?.includes('Delete Category')) ||
      screen.getAllByRole('dialog')[1];
    fireEvent.click(within(deleteDialog).getByRole('button', { name: /Delete Category/i }));

    // Expect conflict message inside dialog
    await waitFor(() => {
      expect(within(deleteDialog).getByRole('alert')).toHaveTextContent(
        /cannot be deleted while active products use it/i
      );
    });
  });
});
