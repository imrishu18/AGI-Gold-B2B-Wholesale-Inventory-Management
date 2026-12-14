import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { afterEach, describe, expect, it } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ProductsPage } from '../features/categories/ProductsPage';
import { server } from './msw/server';

const plasticProduct = {
  _id: 'prod-plastic',
  name: 'plastic',
  description: 'Synthetic fixture',
  categoryId: { _id: 'cat-plastic', name: 'Materials' },
  images: [{ url: 'plastic.png' }],
  quantity: 25,
  reservedQuantity: 0,
  availableQuantity: 25,
  pricingMode: 'direct',
  priceA: 20,
  priceB: 18,
  priceC: 16,
};

const unrelatedProducts = ['hammer', 'cement', 'wire'].map((name, index) => ({
  ...plasticProduct,
  _id: `prod-${name}`,
  name,
  categoryId: { _id: `cat-${index}`, name: 'Other' },
}));

function productResponse(products: typeof unrelatedProducts, limit = 10) {
  return HttpResponse.json({
    success: true,
    message: 'Products retrieved successfully',
    data: { products },
    meta: {
      page: 1,
      limit,
      total: products.length,
      totalPages: products.length === 0 ? 0 : Math.ceil(products.length / limit),
    },
  });
}

function installSearchHandler(onRequest?: (url: URL) => void) {
  server.use(
    http.get('/api/v1/products', ({ request }) => {
      const url = new URL(request.url);
      onRequest?.(url);
      const search = (url.searchParams.get('search') || '').trim().toLowerCase();
      const products = [plasticProduct, ...unrelatedProducts].filter((product) =>
        product.name.toLowerCase().includes(search)
      );
      return productResponse(products, Number(url.searchParams.get('limit')) || 10);
    })
  );
}

function renderProducts(initialEntry: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/products" element={<ProductsPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

afterEach(() => cleanup());

describe('product search vertical contract', () => {
  it('keeps the search input mounted and focused while typing a full term continuously', async () => {
    const requestedSearches: Array<string | null> = [];
    installSearchHandler((url) => {
      requestedSearches.push(url.searchParams.get('search'));
    });

    const user = userEvent.setup();
    renderProducts('/products');
    const search = screen.getByLabelText('Search');

    await user.click(search);
    await user.type(search, 'plastic');

    expect(search).toHaveValue('plastic');
    expect(search).toHaveFocus();

    await waitFor(() => {
      expect(requestedSearches).toContain('plastic');
    });
    expect(screen.getByLabelText('Search')).toBe(search);
    expect(search).toHaveFocus();
    expect(await screen.findByText('plastic')).toBeInTheDocument();
    expect(screen.queryByText('hammer')).not.toBeInTheDocument();
    expect(screen.queryByText('cement')).not.toBeInTheDocument();
    expect(screen.queryByText('wire')).not.toBeInTheDocument();
    expect(screen.getByText('1 record')).toBeInTheDocument();
  });

  it('commits every settled search prefix, including plast', async () => {
    const requestedSearches: string[] = [];
    installSearchHandler((url) => {
      requestedSearches.push(url.searchParams.get('search') || '');
    });

    const user = userEvent.setup();
    renderProducts('/products');
    const search = screen.getByLabelText('Search');
    await user.click(search);

    for (const prefix of ['p', 'pl', 'pla', 'plas', 'plast', 'plasti', 'plastic']) {
      await user.clear(search);
      await user.type(search, prefix);
      await waitFor(() => expect(requestedSearches).toContain(prefix));
      expect(search).toHaveValue(prefix);
      expect(search).toHaveFocus();
    }
  });

  it.each(['p', 'pl', 'pla', 'plas', 'plast', 'plasti', 'plastic', 'PLAS', 'PlAs', '  plas  '])(
    'sends %j to the backend and renders only the filtered response',
    async (search) => {
      let requestedSearch: string | null = null;
      installSearchHandler((url) => {
        requestedSearch = url.searchParams.get('search');
      });

      renderProducts(`/products?search=${encodeURIComponent(search)}`);

      expect(await screen.findByText('plastic')).toBeInTheDocument();
      expect(screen.queryByText('hammer')).not.toBeInTheDocument();
      expect(screen.queryByText('cement')).not.toBeInTheDocument();
      expect(screen.queryByText('wire')).not.toBeInTheDocument();
      expect(screen.getByText('1 record')).toBeInTheDocument();
      expect(requestedSearch).toBe(search);
    }
  );

  it('treats regex-like characters as literal search input', async () => {
    let requestedSearch: string | null = null;
    installSearchHandler((url) => {
      requestedSearch = url.searchParams.get('search');
    });

    renderProducts('/products?search=plas.*');

    expect(await screen.findByText('No products found')).toBeInTheDocument();
    expect(screen.queryByText('plastic')).not.toBeInTheDocument();
    expect(requestedSearch).toBe('plas.*');
  });

  it('keeps search when serializing the other server-side filters', async () => {
    let requestedParams: Record<string, string> = {};
    installSearchHandler((url) => {
      requestedParams = Object.fromEntries(url.searchParams.entries());
    });

    renderProducts(
      '/products?search=plas&categoryId=cat-plastic&minPrice=10&maxPrice=50&minQuantity=3&lowStock=true&page=2&limit=25'
    );

    expect(await screen.findByText('plastic')).toBeInTheDocument();
    expect(requestedParams).toEqual({
      search: 'plas',
      categoryId: 'cat-plastic',
      minPrice: '10',
      maxPrice: '50',
      minQuantity: '3',
      lowStock: 'true',
      page: '2',
      limit: '25',
    });
  });

  it('does not let a slower stale response replace the latest search result', async () => {
    let markPrefixRequestStarted: (() => void) | undefined;
    const prefixRequestStarted = new Promise<void>((resolve) => {
      markPrefixRequestStarted = resolve;
    });
    server.use(
      http.get('/api/v1/products', async ({ request }) => {
        const search = (new URL(request.url).searchParams.get('search') || '').toLowerCase();
        if (search === 'p') {
          markPrefixRequestStarted?.();
          await new Promise((resolve) => setTimeout(resolve, 1200));
          return productResponse(unrelatedProducts, 10);
        }
        if (search === 'plas') {
          await new Promise((resolve) => setTimeout(resolve, 10));
          return productResponse([plasticProduct], 10);
        }
        return productResponse([plasticProduct, ...unrelatedProducts], 10);
      })
    );

    const user = userEvent.setup();
    renderProducts('/products');
    const search = screen.getByLabelText('Search');

    await user.type(search, 'p');
    await prefixRequestStarted;
    await user.type(screen.getByLabelText('Search'), 'las');

    expect(await screen.findByText('plastic', {}, { timeout: 1500 })).toBeInTheDocument();
    expect(screen.queryByText('hammer')).not.toBeInTheDocument();
    expect(screen.getByText('1 record')).toBeInTheDocument();

    await new Promise((resolve) => setTimeout(resolve, 900));
    expect(screen.getByText('plastic')).toBeInTheDocument();
    expect(screen.queryByText('hammer')).not.toBeInTheDocument();
    expect(screen.getByText('1 record')).toBeInTheDocument();
  });
});
