import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ProductsPage } from '../features/categories/ProductsPage';
import { productGateway } from '../features/products/gateway';
import { categoryGateway } from '../features/categories/gateway';
import { NormalizedApiError } from '../api/errors';

vi.mock('../features/products/gateway', () => ({
  PRODUCT_INVENTORY_CONTRACT_MISSING: 'PRODUCT_INVENTORY_CONTRACT_MISSING',
  productGateway: {
    listProducts: vi.fn(),
    getProduct: vi.fn(),
    createProduct: vi.fn(),
    updateProduct: vi.fn(),
    deleteProduct: vi.fn(),
  },
  MockProductGateway: vi.fn(),
}));

vi.mock('../features/categories/gateway', () => ({
  categoryGateway: {
    listCategories: vi.fn(),
    createCategory: vi.fn(),
    updateCategory: vi.fn(),
    deleteCategory: vi.fn(),
  },
  MockCategoryGateway: vi.fn(),
}));

const renderWithProviders = (ui: React.ReactElement, initialEntry = '/products') => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/products" element={ui} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
};

describe('Product Management', () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let mockProductsGatewayInstance: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let mockCategoryGatewayInstance: any;

  beforeEach(async () => {
    vi.clearAllMocks();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const actualProducts = (await vi.importActual('../features/products/gateway')) as any;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const actualCategories = (await vi.importActual('../features/categories/gateway')) as any;

    mockProductsGatewayInstance = new actualProducts.MockProductGateway();
    mockCategoryGatewayInstance = new actualCategories.MockCategoryGateway();

    vi.mocked(productGateway.listProducts).mockImplementation(
      mockProductsGatewayInstance.listProducts.bind(mockProductsGatewayInstance)
    );
    vi.mocked(productGateway.getProduct).mockImplementation(
      mockProductsGatewayInstance.getProduct.bind(mockProductsGatewayInstance)
    );
    vi.mocked(productGateway.createProduct).mockImplementation(
      mockProductsGatewayInstance.createProduct.bind(mockProductsGatewayInstance)
    );
    vi.mocked(productGateway.updateProduct).mockImplementation(
      mockProductsGatewayInstance.updateProduct.bind(mockProductsGatewayInstance)
    );
    vi.mocked(productGateway.deleteProduct).mockImplementation(
      mockProductsGatewayInstance.deleteProduct.bind(mockProductsGatewayInstance)
    );

    vi.mocked(categoryGateway.listCategories).mockImplementation(
      mockCategoryGatewayInstance.listCategories.bind(mockCategoryGatewayInstance)
    );

    // Provide mock implementations for dialog methods not implemented in jsdom
    HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
      this.open = true;
    });
    HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
      this.open = false;
    });
  });

  it('renders product table and handles pagination', async () => {
    renderWithProviders(<ProductsPage />);

    // Wait for the mock products to load
    await screen.findByText('Heavy Duty Drill');

    // Should see table headers
    expect(screen.getByText('Product')).toBeInTheDocument();

    expect(screen.getByText('Physical: 100')).toBeInTheDocument();
    expect(screen.getAllByText('Reserved: 30').length).toBeGreaterThan(0);
    expect(screen.getByText('Available: 70')).toBeInTheDocument();
    expect(screen.queryByText('Available: 100')).not.toBeInTheDocument();

    // Check low stock indicator uses available stock on second product.
    expect(screen.getByText('Precision Screwdriver Set')).toBeInTheDocument();
    expect(screen.getByText('Physical: 50')).toBeInTheDocument();
    expect(screen.getByText('Reserved: 36')).toBeInTheDocument();
    expect(screen.getByText('Available: 14')).toBeInTheDocument();
    expect(screen.getByText('Low available stock')).toBeInTheDocument();

    // Check out-of-stock indicator uses available stock on third product.
    expect(screen.getByText('Out of Stock Hammer')).toBeInTheDocument();
    expect(screen.getByText('Physical: 30')).toBeInTheDocument();
    expect(screen.getAllByText('Reserved: 30').length).toBeGreaterThan(0);
    expect(screen.getByText('Available: 0')).toBeInTheDocument();
    expect(screen.getByText('Out of stock')).toBeInTheDocument();
  });

  it('uses URL search params for the product query and renders the filtered result/count', async () => {
    vi.mocked(productGateway.listProducts).mockImplementation(async (filters) => {
      if (filters.search?.toLowerCase() === 'plast') {
        return {
          items: [
            {
              id: 'prod-plastic',
              name: 'Plastic Wall Anchor',
              description: 'Plastic fixing hardware',
              categoryId: 'cat-1',
              categoryName: 'Power Tools',
              firstImageUrl: 'plastic.png',
              quantity: 25,
              reservedQuantity: 0,
              availableQuantity: 25,
              pricingMode: 'direct',
              priceA: 20,
              priceB: 18,
              priceC: 16,
            },
          ],
          page: 1,
          limit: 10,
          total: 1,
          totalPages: 1,
          pageSize: 10,
          totalCount: 1,
        };
      }

      return {
        items: [
          {
            id: 'prod-drill',
            name: 'Heavy Duty Drill',
            categoryId: 'cat-1',
            categoryName: 'Power Tools',
            firstImageUrl: 'drill.png',
            quantity: 100,
            reservedQuantity: 0,
            availableQuantity: 100,
            pricingMode: 'direct',
            priceA: 150,
            priceB: 140,
            priceC: 130,
          },
        ],
        page: 1,
        limit: 10,
        total: 1,
        totalPages: 1,
        pageSize: 10,
        totalCount: 1,
      };
    });

    renderWithProviders(<ProductsPage />, '/products?search=plast');

    expect(await screen.findByText('Plastic Wall Anchor')).toBeInTheDocument();
    expect(screen.queryByText('Heavy Duty Drill')).not.toBeInTheDocument();
    expect(screen.getByText('1 record')).toBeInTheDocument();
    expect(productGateway.listProducts).toHaveBeenCalledWith(
      expect.objectContaining({ search: 'plast', page: 1, limit: 10 }),
      expect.any(AbortSignal)
    );
  });

  it('replaces the catalog dataset for filtered, empty, and cleared searches', async () => {
    const user = userEvent.setup();
    const products = [
      'Plastic Pipe',
      'Plastic Box',
      'Birla Pop',
      'dr',
      'yt',
    ].map((name, index) => ({
      id: `prod-${index}`,
      name,
      categoryId: 'cat-1',
      categoryName: 'Materials',
      quantity: 10,
      reservedQuantity: 0,
      availableQuantity: 10,
      pricingMode: 'direct' as const,
      priceA: 10,
      priceB: 9,
      priceC: 8,
    }));

    vi.mocked(productGateway.listProducts).mockImplementation(async (filters) => {
      const search = filters.search?.trim().toLowerCase() || '';
      const items = search === 'zzzz-no-product-should-match'
        ? []
        : search
          ? products.filter((product) => product.name.toLowerCase().includes(search))
          : products;
      return {
        items,
        page: 1,
        limit: 10,
        total: items.length,
        totalPages: 1,
        pageSize: 10,
        totalCount: items.length,
      };
    });

    renderWithProviders(<ProductsPage />, '/products');
    expect(await screen.findByText('Birla Pop')).toBeInTheDocument();
    expect(screen.getByText('5 records')).toBeInTheDocument();

    const search = screen.getByLabelText('Search');
    await user.type(search, 'plast');
    expect(await screen.findByText('2 records')).toBeInTheDocument();
    expect(screen.getByText('Plastic Pipe')).toBeInTheDocument();
    expect(screen.getByText('Plastic Box')).toBeInTheDocument();
    expect(screen.queryByText('Birla Pop')).not.toBeInTheDocument();
    expect(screen.queryByText('dr')).not.toBeInTheDocument();
    expect(screen.queryByText('yt')).not.toBeInTheDocument();

    await user.clear(search);
    await user.type(search, 'zzzz-no-product-should-match');
    expect(await screen.findByText('No products found')).toBeInTheDocument();
    expect(screen.getByText('0 records')).toBeInTheDocument();
    expect(screen.queryByText('Birla Pop')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Clear Filters' }));
    expect(await screen.findByText('Birla Pop')).toBeInTheDocument();
    expect(screen.getByText('5 records')).toBeInTheDocument();
    expect(screen.getByLabelText('Search')).toHaveValue('');
  });

  it('keeps the search box synchronized with URL navigation changes', async () => {
    const user = userEvent.setup();
    const NavigateProducts = () => {
      const navigate = useNavigate();
      return (
        <>
          <button type="button" onClick={() => navigate('/products')}>
            Go to all products
          </button>
          <button type="button" onClick={() => navigate('/products?search=plast')}>
            Go to plastic search
          </button>
          <ProductsPage />
        </>
      );
    };

    vi.mocked(productGateway.listProducts).mockImplementation(async (filters) => {
      const isPlasticSearch = filters.search?.toLowerCase() === 'plast';
      return {
        items: isPlasticSearch
          ? [
              {
                id: 'prod-plastic',
                name: 'Plastic Wall Anchor',
                categoryId: 'cat-1',
                categoryName: 'Power Tools',
                firstImageUrl: 'plastic.png',
                quantity: 25,
                reservedQuantity: 0,
                availableQuantity: 25,
                pricingMode: 'direct',
                priceA: 20,
                priceB: 18,
                priceC: 16,
              },
            ]
          : [
              {
                id: 'prod-drill',
                name: 'Heavy Duty Drill',
                categoryId: 'cat-1',
                categoryName: 'Power Tools',
                firstImageUrl: 'drill.png',
                quantity: 100,
                reservedQuantity: 0,
                availableQuantity: 100,
                pricingMode: 'direct',
                priceA: 150,
                priceB: 140,
                priceC: 130,
              },
            ],
        page: 1,
        limit: 10,
        total: 1,
        totalPages: 1,
        pageSize: 10,
        totalCount: 1,
      };
    });

    renderWithProviders(<NavigateProducts />, '/products?search=plast');

    expect(await screen.findByText('Plastic Wall Anchor')).toBeInTheDocument();
    expect(screen.getByLabelText('Search')).toHaveValue('plast');

    await user.click(screen.getByRole('button', { name: 'Go to all products' }));

    expect(await screen.findByText('Heavy Duty Drill')).toBeInTheDocument();
    expect(screen.getByLabelText('Search')).toHaveValue('');

    await user.click(screen.getByRole('button', { name: 'Go to plastic search' }));

    expect(await screen.findByText('Plastic Wall Anchor')).toBeInTheDocument();
    expect(screen.getByLabelText('Search')).toHaveValue('plast');
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(screen.getByLabelText('Search')).toHaveValue('plast');
  });

  it('filters by category', async () => {
    const user = userEvent.setup();
    renderWithProviders(<ProductsPage />);

    await screen.findByText('Heavy Duty Drill');

    const categorySelect = screen.getByLabelText('Category');
    await user.selectOptions(categorySelect, 'cat-1');

    await waitFor(() => {
      expect(screen.queryByText('Heavy Duty Drill')).toBeInTheDocument();
      expect(screen.queryByText('Precision Screwdriver Set')).not.toBeInTheDocument();
    });
  });

  it('filters by low stock only', async () => {
    const user = userEvent.setup();
    renderWithProviders(<ProductsPage />);

    await screen.findByText('Heavy Duty Drill');

    const lowStockCheckbox = screen.getByLabelText('Low Stock Only');
    await user.click(lowStockCheckbox);

    await waitFor(() => {
      expect(screen.queryByText('Heavy Duty Drill')).not.toBeInTheDocument();
      // Should show the one with qty 5
      expect(screen.queryByText('Precision Screwdriver Set')).toBeInTheDocument();
      // Should NOT show the one with qty 0 (low stock implies > 0)
      expect(screen.queryByText('Out of Stock Hammer')).not.toBeInTheDocument();
    });
  });

  it('shows reserved inventory in edit form and blocks physical stock below reserved', async () => {
    const user = userEvent.setup();
    renderWithProviders(<ProductsPage />);

    await screen.findByText('Heavy Duty Drill');
    await user.click(screen.getAllByRole('button', { name: /Edit product/i })[0]);

    const dialog = await screen.findByRole('dialog', { name: 'Edit Product' });
    expect(within(dialog).getByText('Reserved: 30')).toBeInTheDocument();
    expect(within(dialog).getByText('Available after current stock: 70')).toBeInTheDocument();
    expect(
      within(dialog).getByText('Physical stock cannot be lower than reserved stock.')
    ).toBeInTheDocument();

    const quantityInput = within(dialog).getByRole('spinbutton', { name: /Physical Stock/i });
    await user.clear(quantityInput);
    await user.type(quantityInput, '20');
    await user.click(within(dialog).getByRole('button', { name: 'Save Changes' }));

    expect(
      (
        await within(dialog).findAllByText(
          'Physical stock cannot be reduced below the reserved quantity of 30.'
        )
      ).length
    ).toBeGreaterThan(0);
    expect(productGateway.updateProduct).not.toHaveBeenCalled();
  });

  it('shows backend quantity and deletion reservation conflicts', async () => {
    const user = userEvent.setup();
    vi.mocked(productGateway.updateProduct).mockRejectedValueOnce(
      new NormalizedApiError(
        'CONFLICT',
        'Backend conflict',
        undefined,
        undefined,
        'QUANTITY_BELOW_RESERVED_STOCK',
        { reservedQuantity: 30 }
      )
    );
    vi.mocked(productGateway.deleteProduct).mockRejectedValueOnce(
      new NormalizedApiError(
        'CONFLICT',
        'Backend conflict',
        undefined,
        undefined,
        'PRODUCT_HAS_ACTIVE_RESERVATIONS',
        { reservedQuantity: 30 }
      )
    );

    renderWithProviders(<ProductsPage />);
    await screen.findByText('Heavy Duty Drill');
    await user.click(screen.getAllByRole('button', { name: /Edit product/i })[0]);

    const editDialog = await screen.findByRole('dialog', { name: 'Edit Product' });
    const quantityInput = within(editDialog).getByRole('spinbutton', { name: /Physical Stock/i });
    await user.clear(quantityInput);
    await user.type(quantityInput, '31');
    await user.click(within(editDialog).getByRole('button', { name: 'Save Changes' }));

    expect(
      (
        await within(editDialog).findAllByText(
          'Physical stock cannot be reduced below the reserved quantity of 30.'
        )
      ).length
    ).toBeGreaterThan(0);

    await user.click(within(editDialog).getByRole('button', { name: 'Cancel' }));
    await user.click(screen.getAllByRole('button', { name: /Delete product/i })[0]);
    const deleteDialog = await screen.findByRole('dialog', { name: 'Delete Product' });
    await user.click(within(deleteDialog).getByRole('button', { name: 'Delete Product' }));

    expect(
      await within(deleteDialog).findByText(
        'This product cannot be deleted while pending orders reserve its stock. Resolve or cancel the affected pending orders first.'
      )
    ).toBeInTheDocument();
  });

  it('does not submit reservation-derived inventory fields in product updates', async () => {
    const user = userEvent.setup();
    renderWithProviders(<ProductsPage />);

    await screen.findByText('Heavy Duty Drill');
    await user.click(screen.getAllByRole('button', { name: /Edit product/i })[0]);

    const dialog = await screen.findByRole('dialog', { name: 'Edit Product' });
    const quantityInput = within(dialog).getByRole('spinbutton', { name: /Physical Stock/i });
    await user.clear(quantityInput);
    await user.type(quantityInput, '40');
    await user.click(within(dialog).getByRole('button', { name: 'Save Changes' }));

    await waitFor(() => expect(productGateway.updateProduct).toHaveBeenCalled());
    const values = vi.mocked(productGateway.updateProduct).mock.calls[0][1] as unknown as Record<
      string,
      unknown
    >;
    expect(values).not.toHaveProperty('reservedQuantity');
    expect(values).not.toHaveProperty('availableQuantity');
  });

  it('shows backend upgrade state when product inventory contract fields are missing', async () => {
    vi.mocked(productGateway.listProducts).mockRejectedValueOnce(
      new NormalizedApiError(
        'SERVER_ERROR',
        'Backend upgrade required',
        undefined,
        undefined,
        'PRODUCT_INVENTORY_CONTRACT_MISSING'
      )
    );

    renderWithProviders(<ProductsPage />);

    expect(await screen.findByText('Backend upgrade required')).toBeInTheDocument();
    expect(
      screen.getByText(
        'This admin version requires reservation-aware inventory data. The connected backend does not yet provide reservedQuantity and availableQuantity.'
      )
    ).toBeInTheDocument();
    expect(screen.queryByText('Heavy Duty Drill')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('keeps network product load errors on the existing error path', async () => {
    vi.mocked(productGateway.listProducts).mockRejectedValueOnce(
      new NormalizedApiError('NETWORK_FAILURE', 'Network request failed.')
    );

    renderWithProviders(<ProductsPage />);

    expect(await screen.findByText('Something went wrong')).toBeInTheDocument();
    expect(screen.getByText('Network request failed.')).toBeInTheDocument();
    expect(screen.queryByText('Backend upgrade required')).not.toBeInTheDocument();
  });

  it('opens add product dialog and shows validation errors', async () => {
    const user = userEvent.setup();
    renderWithProviders(<ProductsPage />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Add Product/i })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Add Product' }));

    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: 'Add Product' })).toBeInTheDocument();
    });

    const dialog = screen.getByRole('dialog', { name: 'Add Product' });
    const submitBtn = within(dialog).getByRole('button', { name: 'Create Product' });

    await user.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByText('Name is required')).toBeInTheDocument();
      expect(screen.getByText('Category is required')).toBeInTheDocument();
    });
  });
});
