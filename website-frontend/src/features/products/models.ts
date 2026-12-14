export type PricingMode = 'direct' | 'discount';

export interface ProductSummary {
  id: string;
  name: string;
  description?: string;
  categoryId: string;
  categoryName: string;
  firstImageUrl?: string;
  quantity: number;
  reservedQuantity: number;
  availableQuantity: number;
  pricingMode: PricingMode;
  priceA: number;
  priceB: number;
  priceC: number;
  updatedAt?: string;
}

export interface ProductDetail extends ProductSummary {
  images: string[];
  basePrice?: number;
  discountA?: number;
  discountB?: number;
  discountC?: number;
}

export interface PaginatedResult<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  pageSize?: number;
  totalCount?: number;
}

export interface ProductFilters {
  page: number;
  limit: number;
  search?: string;
  categoryId?: string;
  minPrice?: number;
  maxPrice?: number;
  minQuantity?: number;
  lowStock?: boolean;
}

export interface ProductFormValues {
  name: string;
  description?: string;
  categoryId: string;
  images: File[];
  quantity: number;
  pricingMode: PricingMode;
  priceA?: number;
  priceB?: number;
  priceC?: number;
  basePrice?: number;
  discountA?: number;
  discountB?: number;
  discountC?: number;
  existingImages?: string[];
}
