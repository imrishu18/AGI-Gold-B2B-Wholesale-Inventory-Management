import { describe, expect, it } from 'vitest';
import { http, HttpResponse } from 'msw';
import { NormalizedApiError } from '../api/errors';
import { ApiProductGateway, PRODUCT_INVENTORY_CONTRACT_MISSING } from '../features/products/gateway';
import { productKeys } from '../features/products/query-keys';
import { server } from './msw/server';

const gateway = new ApiProductGateway();
let lastProductRequestUrl: URL | null = null;

function productResponse(product: Record<string, unknown>) {
  return HttpResponse.json({
    success: true,
    message: 'Products retrieved successfully',
    data: {
      products: [product],
      meta: { page: 1, limit: 10, total: 1, totalPages: 1 },
    },
  });
}

describe('ApiProductGateway inventory contract', () => {
  it('uses distinct product query keys for empty and populated search', () => {
    expect(productKeys.list({ page: 1, limit: 10 })).not.toEqual(
      productKeys.list({ page: 1, limit: 10, search: 'plast' })
    );
  });

  it('serializes product search filters into the backend request URL', async () => {
    server.use(
      http.get('/api/v1/products', ({ request }) => {
        lastProductRequestUrl = new URL(request.url);
        return productResponse({
          _id: 'prod-plastic',
          name: 'Plastic Wall Anchor',
          categoryId: { _id: 'cat-1', name: 'Power Tools' },
          images: [{ url: 'plastic.png' }],
          quantity: 25,
          reservedQuantity: 0,
          availableQuantity: 25,
          pricingMode: 'direct',
          priceA: 20,
          priceB: 18,
          priceC: 16,
        });
      })
    );

    const result = await gateway.listProducts({ search: 'plast', page: 1, limit: 10 });

    expect(lastProductRequestUrl?.pathname).toBe('/api/v1/products');
    expect(lastProductRequestUrl?.searchParams.get('search')).toBe('plast');
    expect(lastProductRequestUrl?.searchParams.get('page')).toBe('1');
    expect(lastProductRequestUrl?.searchParams.get('limit')).toBe('10');
    expect(result.items[0].name).toBe('Plastic Wall Anchor');
  });

  it('serializes combined product filters without dropping search', async () => {
    server.use(
      http.get('/api/v1/products', ({ request }) => {
        lastProductRequestUrl = new URL(request.url);
        return productResponse({
          _id: 'prod-plastic',
          name: 'Plastic Wall Anchor',
          categoryId: { _id: 'cat-1', name: 'Power Tools' },
          images: [{ url: 'plastic.png' }],
          quantity: 25,
          reservedQuantity: 5,
          availableQuantity: 20,
          pricingMode: 'direct',
          priceA: 20,
          priceB: 18,
          priceC: 16,
        });
      })
    );

    await gateway.listProducts({
      search: 'plast',
      categoryId: 'cat-1',
      page: 2,
      limit: 25,
      minPrice: 10,
      maxPrice: 50,
      minQuantity: 3,
      lowStock: true,
    });

    expect(Object.fromEntries(lastProductRequestUrl?.searchParams.entries() ?? [])).toEqual({
      search: 'plast',
      categoryId: 'cat-1',
      page: '2',
      limit: '25',
      minPrice: '10',
      maxPrice: '50',
      minQuantity: '3',
      lowStock: 'true',
    });
  });

  it('maps reservation-aware inventory fields from product responses', async () => {
    server.use(
      http.get('/api/v1/products', () =>
        productResponse({
          _id: 'prod-1',
          name: 'Heavy Duty Drill',
          categoryId: { _id: 'cat-1', name: 'Power Tools' },
          images: [{ url: 'prod1.png' }],
          quantity: 100,
          reservedQuantity: 30,
          availableQuantity: 70,
          pricingMode: 'direct',
          priceA: 150,
          priceB: 140,
          priceC: 130,
        })
      )
    );

    const result = await gateway.listProducts({ page: 1, limit: 10 });

    expect(result.items[0]).toMatchObject({
      quantity: 100,
      reservedQuantity: 30,
      availableQuantity: 70,
    });
  });

  it('fails closed when reservation-aware inventory fields are missing', async () => {
    server.use(
      http.get('/api/v1/products', () =>
        productResponse({
          _id: 'prod-1',
          name: 'Heavy Duty Drill',
          categoryId: { _id: 'cat-1', name: 'Power Tools' },
          images: [{ url: 'prod1.png' }],
          quantity: 100,
          pricingMode: 'direct',
          priceA: 150,
          priceB: 140,
          priceC: 130,
        })
      )
    );

    await expect(gateway.listProducts({ page: 1, limit: 10 })).rejects.toMatchObject({
      name: 'NormalizedApiError',
      code: PRODUCT_INVENTORY_CONTRACT_MISSING,
    } satisfies Partial<NormalizedApiError>);
  });

  it('does not derive availableQuantity from quantity when only physical stock is present', async () => {
    server.use(
      http.get('/api/v1/products', () =>
        productResponse({
          _id: 'prod-1',
          name: 'Heavy Duty Drill',
          categoryId: { _id: 'cat-1', name: 'Power Tools' },
          images: [{ url: 'prod1.png' }],
          quantity: 100,
          reservedQuantity: 30,
          pricingMode: 'direct',
          priceA: 150,
          priceB: 140,
          priceC: 130,
        })
      )
    );

    await expect(gateway.listProducts({ page: 1, limit: 10 })).rejects.toMatchObject({
      code: PRODUCT_INVENTORY_CONTRACT_MISSING,
    });
  });

  it('rejects incomplete product inventory data instead of rendering it as valid', async () => {
    server.use(
      http.get('/api/v1/products', () =>
        productResponse({
          _id: 'prod-1',
          name: 'Heavy Duty Drill',
          categoryId: { _id: 'cat-1', name: 'Power Tools' },
          images: [{ url: 'prod1.png' }],
          reservedQuantity: 30,
          availableQuantity: 70,
          pricingMode: 'direct',
          priceA: 150,
          priceB: 140,
          priceC: 130,
        })
      )
    );

    await expect(gateway.listProducts({ page: 1, limit: 10 })).rejects.toMatchObject({
      code: PRODUCT_INVENTORY_CONTRACT_MISSING,
    });
  });

  it('enforces the same inventory contract for product detail responses', async () => {
    server.use(
      http.get('/api/v1/products/prod-1', () =>
        HttpResponse.json({
          success: true,
          message: 'Product retrieved successfully',
          data: {
            product: {
              _id: 'prod-1',
              name: 'Heavy Duty Drill',
              categoryId: { _id: 'cat-1', name: 'Power Tools' },
              images: [{ url: 'prod1.png' }],
              quantity: 100,
              reservedQuantity: 30,
              pricingMode: 'direct',
              priceA: 150,
              priceB: 140,
              priceC: 130,
            },
          },
        })
      )
    );

    await expect(gateway.getProduct('prod-1')).rejects.toMatchObject({
      code: PRODUCT_INVENTORY_CONTRACT_MISSING,
    });
  });
});
