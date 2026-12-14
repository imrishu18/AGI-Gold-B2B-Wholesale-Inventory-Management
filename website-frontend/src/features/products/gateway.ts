import { NormalizedApiError } from '../../api/errors';
import {
  apiGet,
  apiUpload,
  apiUploadPut,
  apiDelete,
  extractPaginationMeta,
} from '../../api/helpers';
import {
  ProductSummary,
  ProductDetail,
  PaginatedResult,
  ProductFilters,
  ProductFormValues,
} from './models';

export interface ProductGateway {
  listProducts(
    filters: ProductFilters,
    signal?: AbortSignal
  ): Promise<PaginatedResult<ProductSummary>>;
  getProduct(id: string, signal?: AbortSignal): Promise<ProductDetail>;
  createProduct(values: ProductFormValues): Promise<ProductDetail>;
  updateProduct(id: string, values: ProductFormValues): Promise<ProductDetail>;
  deleteProduct(id: string): Promise<void>;
}

export const PRODUCT_INVENTORY_CONTRACT_MISSING = 'PRODUCT_INVENTORY_CONTRACT_MISSING';

export class MockProductGateway implements ProductGateway {
  private products: ProductDetail[] = [
    {
      id: 'prod-1',
      name: 'Heavy Duty Drill',
      description: 'A powerful drill for industrial use.',
      categoryId: 'cat-1', // Assuming cat-1 is Power Tools
      categoryName: 'Power Tools',
      firstImageUrl:
        'https://images.unsplash.com/photo-1504148455328-c376907d081c?q=80&w=800&auto=format&fit=crop',
      images: [
        'https://images.unsplash.com/photo-1504148455328-c376907d081c?q=80&w=800&auto=format&fit=crop',
      ],
      quantity: 100,
      reservedQuantity: 30,
      availableQuantity: 70,
      pricingMode: 'direct',
      priceA: 150.0,
      priceB: 140.0,
      priceC: 130.0,
      updatedAt: new Date().toISOString(),
    },
    {
      id: 'prod-2',
      name: 'Precision Screwdriver Set',
      description: '12-piece precision set.',
      categoryId: 'cat-2',
      categoryName: 'Hand Tools',
      firstImageUrl:
        'https://images.unsplash.com/photo-1530124566582-a618bc2615dc?q=80&w=800&auto=format&fit=crop',
      images: [
        'https://images.unsplash.com/photo-1530124566582-a618bc2615dc?q=80&w=800&auto=format&fit=crop',
      ],
      quantity: 50,
      reservedQuantity: 36,
      availableQuantity: 14,
      pricingMode: 'discount',
      basePrice: 50.0,
      discountA: 0,
      discountB: 10,
      discountC: 20,
      priceA: 50.0,
      priceB: 45.0,
      priceC: 40.0,
      updatedAt: new Date().toISOString(),
    },
    {
      id: 'prod-3',
      name: 'Out of Stock Hammer',
      description: '',
      categoryId: 'cat-2',
      categoryName: 'Hand Tools',
      firstImageUrl:
        'https://images.unsplash.com/photo-1586864387967-d02ef85d93e8?q=80&w=800&auto=format&fit=crop',
      images: [
        'https://images.unsplash.com/photo-1586864387967-d02ef85d93e8?q=80&w=800&auto=format&fit=crop',
      ],
      quantity: 30,
      reservedQuantity: 30,
      availableQuantity: 0,
      pricingMode: 'direct',
      priceA: 25.0,
      priceB: 20.0,
      priceC: 18.0,
      updatedAt: new Date().toISOString(),
    },
  ];

  private async simulateNetworkDelay(ms: number = 300, signal?: AbortSignal) {
    if (import.meta.env.MODE === 'test') return;
    return new Promise<void>((resolve, reject) => {
      const timer = setTimeout(resolve, ms);
      if (signal) {
        signal.addEventListener('abort', () => {
          clearTimeout(timer);
          reject(new DOMException('Aborted', 'AbortError'));
        });
      }
    });
  }

  async listProducts(
    filters: ProductFilters,
    signal?: AbortSignal
  ): Promise<PaginatedResult<ProductSummary>> {
    await this.simulateNetworkDelay(500, signal);

    let filtered = [...this.products];

    if (filters.search) {
      const q = filters.search.toLowerCase();
      filtered = filtered.filter((p) => p.name.toLowerCase().includes(q));
    }
    if (filters.categoryId) {
      filtered = filtered.filter((p) => p.categoryId === filters.categoryId);
    }
    if (filters.minPrice !== undefined) {
      filtered = filtered.filter((p) => p.priceA >= filters.minPrice!);
    }
    if (filters.maxPrice !== undefined) {
      filtered = filtered.filter((p) => p.priceA <= filters.maxPrice!);
    }
    if (filters.minQuantity !== undefined) {
      filtered = filtered.filter((p) => p.availableQuantity >= filters.minQuantity!);
    }
    if (filters.lowStock) {
      filtered = filtered.filter((p) => p.availableQuantity > 0 && p.availableQuantity < 20);
    }

    const totalCount = filtered.length;
    const page = filters.page > 0 ? filters.page : 1;
    const limit = filters.limit > 0 ? filters.limit : 10;
    const totalPages = Math.ceil(totalCount / limit) || 1;

    const start = (page - 1) * limit;
    const paginated = filtered.slice(start, start + limit);

    return {
      items: paginated,
      page,
      limit,
      total: totalCount,
      totalPages,
      pageSize: limit,
      totalCount,
    };
  }

  async getProduct(id: string, signal?: AbortSignal): Promise<ProductDetail> {
    await this.simulateNetworkDelay(300, signal);
    const product = this.products.find((p) => p.id === id);
    if (!product) {
      throw new NormalizedApiError('NOT_FOUND', 'Product not found.');
    }
    return { ...product };
  }

  async createProduct(values: ProductFormValues): Promise<ProductDetail> {
    await this.simulateNetworkDelay(800);

    const trimmedName = values.name.trim();
    if (this.products.some((p) => p.name.toLowerCase() === trimmedName.toLowerCase())) {
      throw new NormalizedApiError('CONFLICT', 'Product name already exists.', [
        { field: 'name', message: 'Name already exists' },
      ]);
    }

    const imageUrls = values.images.map((file) => URL.createObjectURL(file));

    const newProduct: ProductDetail = {
      id: `prod-${Date.now()}`,
      name: trimmedName,
      description: values.description,
      categoryId: values.categoryId,
      categoryName: 'Mock Category', // In a real system, the backend would join this or validate it.
      firstImageUrl: imageUrls[0],
      images: imageUrls,
      quantity: values.quantity,
      reservedQuantity: 0,
      availableQuantity: values.quantity,
      pricingMode: values.pricingMode,
      priceA: values.priceA || 0,
      priceB: values.priceB || 0,
      priceC: values.priceC || 0,
      basePrice: values.basePrice,
      discountA: values.discountA,
      discountB: values.discountB,
      discountC: values.discountC,
      updatedAt: new Date().toISOString(),
    };

    this.products.push(newProduct);
    return newProduct;
  }

  async updateProduct(id: string, values: ProductFormValues): Promise<ProductDetail> {
    await this.simulateNetworkDelay(800);

    const index = this.products.findIndex((p) => p.id === id);
    if (index === -1) {
      throw new NormalizedApiError('NOT_FOUND', 'Product not found.');
    }

    const trimmedName = values.name.trim();
    if (
      this.products.some((p) => p.id !== id && p.name.toLowerCase() === trimmedName.toLowerCase())
    ) {
      throw new NormalizedApiError('CONFLICT', 'Product name already exists.', [
        { field: 'name', message: 'Name already exists' },
      ]);
    }

    const existingImages = values.existingImages || [];
    const newImageUrls = values.images.map((file) => URL.createObjectURL(file));
    const allImages = [...existingImages, ...newImageUrls];

    if (allImages.length === 0) {
      throw new NormalizedApiError('VALIDATION_ERROR', 'At least one image is required.', [
        { field: 'images', message: 'Required' },
      ]);
    }

    const reservedQuantity = this.products[index].reservedQuantity;
    if (values.quantity < reservedQuantity) {
      throw new NormalizedApiError(
        'CONFLICT',
        `Physical stock cannot be reduced below the reserved quantity of ${reservedQuantity}.`,
        undefined,
        undefined,
        'QUANTITY_BELOW_RESERVED_STOCK',
        { reservedQuantity }
      );
    }

    const updatedProduct: ProductDetail = {
      ...this.products[index],
      name: trimmedName,
      description: values.description,
      categoryId: values.categoryId,
      categoryName: 'Mock Category Update',
      images: allImages,
      firstImageUrl: allImages[0],
      quantity: values.quantity,
      reservedQuantity,
      availableQuantity: Math.max(0, values.quantity - reservedQuantity),
      pricingMode: values.pricingMode,
      priceA: values.priceA || 0,
      priceB: values.priceB || 0,
      priceC: values.priceC || 0,
      basePrice: values.basePrice,
      discountA: values.discountA,
      discountB: values.discountB,
      discountC: values.discountC,
      updatedAt: new Date().toISOString(),
    };

    this.products[index] = updatedProduct;
    return updatedProduct;
  }

  async deleteProduct(id: string): Promise<void> {
    await this.simulateNetworkDelay(800);
    const index = this.products.findIndex((p) => p.id === id);
    if (index === -1) {
      throw new NormalizedApiError('NOT_FOUND', 'Product not found.');
    }
    this.products.splice(index, 1);
  }
}

function buildQueryString(filters: ProductFilters): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== null && value !== '') {
      params.append(key, String(value));
    }
  }
  return params.toString();
}

interface ApiProduct {
  _id: string;
  name: string;
  description?: string;
  categoryId?: { _id: string; name: string } | string;
  images?: { url: string }[];
  quantity: number;
  reservedQuantity: number;
  availableQuantity: number;
  pricingMode: 'direct' | 'discount';
  priceA?: number;
  priceB?: number;
  priceC?: number;
  basePrice?: number;
  discountA?: number;
  discountB?: number;
  discountC?: number;
  updatedAt?: string;
}

function mapProduct(p: ApiProduct): ProductDetail {
  if (
    typeof p.quantity !== 'number' ||
    typeof p.reservedQuantity !== 'number' ||
    typeof p.availableQuantity !== 'number'
  ) {
    throw new NormalizedApiError(
      'SERVER_ERROR',
      'Backend upgrade required',
      undefined,
      undefined,
      PRODUCT_INVENTORY_CONTRACT_MISSING
    );
  }
  const images = (p.images || []).map((img) => img.url);
  return {
    id: p._id,
    name: p.name,
    description: p.description,
    categoryId:
      typeof p.categoryId === 'object' && p.categoryId !== null
        ? p.categoryId._id
        : (p.categoryId as string),
    categoryName:
      typeof p.categoryId === 'object' && p.categoryId !== null ? p.categoryId.name : 'Unknown',
    firstImageUrl: images[0] || '',
    images,
    quantity: p.quantity,
    reservedQuantity: p.reservedQuantity,
    availableQuantity: p.availableQuantity,
    pricingMode: p.pricingMode,
    priceA: p.priceA || 0,
    priceB: p.priceB || 0,
    priceC: p.priceC || 0,
    basePrice: p.basePrice,
    discountA: p.discountA,
    discountB: p.discountB,
    discountC: p.discountC,
    updatedAt: p.updatedAt,
  };
}

export class ApiProductGateway implements ProductGateway {
  async listProducts(
    filters: ProductFilters,
    signal?: AbortSignal
  ): Promise<PaginatedResult<ProductSummary>> {
    const query = buildQueryString(filters);
    const result = await apiGet<{
      products: ApiProduct[];
      meta?: { page: number; limit: number; total: number; totalPages: number };
    }>(`/products?${query}`, { signal });

    const items = (result.products || []).map(mapProduct);
    const meta = extractPaginationMeta(result.meta, items.length, filters.limit);
    return {
      items,
      ...meta,
    };
  }

  async getProduct(id: string, signal?: AbortSignal): Promise<ProductDetail> {
    const result = await apiGet<{ product: ApiProduct }>(`/products/${id}`, { signal });
    return mapProduct(result.product);
  }

  private async reconcileCreatedProduct(values: ProductFormValues): Promise<ProductDetail> {
    try {
      const list = await this.listProducts({
        search: values.name,
        categoryId: values.categoryId,
        page: 1,
        limit: 10,
      });
      const match = list.items.find(
        (p) =>
          p.name.trim().toLowerCase() === values.name.trim().toLowerCase() &&
          p.categoryId === values.categoryId
      );
      if (match) {
        return await this.getProduct(match.id);
      }
    } catch {
      // ignore list errors
    }
    throw new NormalizedApiError(
      'TIMEOUT',
      'The request timed out before the product could be confirmed.'
    );
  }

  private async reconcileUpdatedProduct(
    id: string,
    values: ProductFormValues
  ): Promise<ProductDetail> {
    try {
      const product = await this.getProduct(id);
      if (
        product.name.trim().toLowerCase() === values.name.trim().toLowerCase() &&
        product.categoryId === values.categoryId
      ) {
        return product;
      }
    } catch {
      // ignore errors
    }
    throw new NormalizedApiError(
      'TIMEOUT',
      'The request timed out before the product could be confirmed.'
    );
  }

  async createProduct(values: ProductFormValues): Promise<ProductDetail> {
    const formData = new FormData();
    formData.append('name', values.name.trim());
    if (values.description) formData.append('description', values.description.trim());
    formData.append('categoryId', values.categoryId);
    formData.append('quantity', String(values.quantity));
    formData.append('pricingMode', values.pricingMode);

    const numericFields = [
      'priceA',
      'priceB',
      'priceC',
      'basePrice',
      'discountA',
      'discountB',
      'discountC',
    ] as const;
    for (const field of numericFields) {
      if (values[field] !== undefined) {
        formData.append(field, String(values[field]));
      }
    }

    if (values.images && values.images.length > 0) {
      const seen = new Set<string>();
      for (const file of values.images) {
        const key = `${file.name}_${file.size}_${file.type}_${file.lastModified}`;
        if (!seen.has(key)) {
          seen.add(key);
          formData.append('files', file);
        }
      }
    }

    try {
      const result = await apiUpload<{ product: ApiProduct }>('/products', formData);
      return mapProduct(result.product);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (err: any) {
      if (
        err?.type === 'TIMEOUT' ||
        err?.message?.toLowerCase().includes('time out') ||
        err?.message?.toLowerCase().includes('network error') ||
        err?.code === 'ECONNABORTED'
      ) {
        return await this.reconcileCreatedProduct(values);
      }
      throw err;
    }
  }

  async updateProduct(id: string, values: ProductFormValues): Promise<ProductDetail> {
    const formData = new FormData();
    formData.append('name', values.name.trim());
    if (values.description) formData.append('description', values.description.trim());
    formData.append('categoryId', values.categoryId);
    formData.append('quantity', String(values.quantity));
    formData.append('pricingMode', values.pricingMode);

    const numericFields = [
      'priceA',
      'priceB',
      'priceC',
      'basePrice',
      'discountA',
      'discountB',
      'discountC',
    ] as const;
    for (const field of numericFields) {
      if (values[field] !== undefined) {
        formData.append(field, String(values[field]));
      }
    }

    if (values.images && values.images.length > 0) {
      const seen = new Set<string>();
      for (const file of values.images) {
        const key = `${file.name}_${file.size}_${file.type}_${file.lastModified}`;
        if (!seen.has(key)) {
          seen.add(key);
          formData.append('files', file);
        }
      }
    }

    try {
      const result = await apiUploadPut<{ product: ApiProduct }>(`/products/${id}`, formData);
      return mapProduct(result.product);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (err: any) {
      if (
        err?.type === 'TIMEOUT' ||
        err?.message?.toLowerCase().includes('time out') ||
        err?.message?.toLowerCase().includes('network error') ||
        err?.code === 'ECONNABORTED'
      ) {
        return await this.reconcileUpdatedProduct(id, values);
      }
      throw err;
    }
  }

  async deleteProduct(id: string): Promise<void> {
    await apiDelete(`/products/${id}`);
  }
}

// Default export uses the real API gateway. Mocks should be injected in tests.
export const productGateway: ProductGateway = new ApiProductGateway();
