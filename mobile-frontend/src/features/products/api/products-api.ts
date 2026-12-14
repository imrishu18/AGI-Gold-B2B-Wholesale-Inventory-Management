import { z } from "zod";

import type { ApiClient, ApiMeta, QueryParams } from "@/shared/api";

export type ProductRole = "customer" | "salesperson";
export type ProductCategory = "A" | "B" | "C";

export const PRODUCT_PAGE_SIZE = 20;
export const normalizeProductSearch = (value: string): string => value.trim().replace(/\s+/g, " ").slice(0, 100);

const imageSchema = z
  .object({
    url: z.string().url().optional(),
    publicId: z.string().optional(),
  })
  .passthrough();

const categorySchema = z
  .object({
    _id: z.string(),
    name: z.string(),
    image: imageSchema.optional(),
  })
  .passthrough();

const categoryReferenceSchema = z.union([z.string(), categorySchema]);

const productSchema = z
  .object({
    _id: z.string(),
    name: z.string(),
    description: z.string().nullable().optional(),
    categoryId: categoryReferenceSchema.optional(),
    images: z.array(imageSchema).default([]),
    quantity: z.number().finite().optional(),
    availableQuantity: z.number().int().nonnegative(),
    effectivePrice: z.number().finite().optional(),
    customerCategory: z.enum(["A", "B", "C"]).optional(),
    priceTier: z.enum(["A", "B", "C"]).optional(),
    priceA: z.number().finite().optional(),
    priceB: z.number().finite().optional(),
    priceC: z.number().finite().optional(),
    basePrice: z.number().finite().optional(),
  })
  .passthrough();

const productsEnvelopeSchema = z.object({
  products: z.array(productSchema),
});

const categoriesEnvelopeSchema = z.object({
  categories: z.array(categorySchema),
});

const paginationSchema = z.object({
  page: z.number().int().positive(),
  limit: z.number().int().positive(),
  total: z.number().int().nonnegative(),
  totalPages: z.number().int().nonnegative(),
});

export type ProductListItem = z.infer<typeof productSchema>;
export type ProductListCategory = z.infer<typeof categorySchema>;
export type ProductPagination = z.infer<typeof paginationSchema>;

export type ProductListFilters = {
  search: string;
  categoryId: string | null;
  minPrice: number | null;
  maxPrice: number | null;
  minQuantity: number | null;
  lowStock: boolean;
};

export type ProductListContext = {
  role: ProductRole;
  userId: string;
  selectedCustomerId?: string | null;
};

export type ProductListRequest = ProductListContext &
  ProductListFilters & {
    page: number;
    limit: number;
  };

export type ProductListPage = {
  products: ProductListItem[];
  meta: ProductPagination;
};

export function hideCustomerPricingInternals<T extends Record<string, unknown>>(product: T, role: ProductRole): T {
  if (role !== "customer") return product;
  const {
    priceA: _priceA,
    priceB: _priceB,
    priceC: _priceC,
    basePrice: _basePrice,
    pricingMode: _pricingMode,
    discountA: _discountA,
    discountB: _discountB,
    discountC: _discountC,
    ...customerProduct
  } = product;
  return customerProduct as T;
}

export const productQueryKeys = {
  all: ["products"] as const,
  categories: (role: ProductRole, userId: string) => ["products", role, userId, "categories"] as const,
  listRoot: (context: ProductListContext) => ["products", context.role, context.userId, "list"] as const,
  list: (
    context: ProductListContext,
    filters: ProductListFilters,
    pageSize: number,
  ) =>
    [
      "products",
      context.role,
      context.userId,
      "list",
      {
        search: filters.search,
        categoryId: filters.categoryId,
        minPrice: filters.minPrice,
        maxPrice: filters.maxPrice,
        minQuantity: filters.minQuantity,
        lowStock: filters.lowStock,
        pageSize,
      },
    ] as const,
};

function parsePagination(meta: ApiMeta | null | undefined): ProductPagination {
  return paginationSchema.parse({
    page: meta?.page,
    limit: meta?.limit,
    total: meta?.total,
    totalPages: meta?.totalPages,
  });
}

export function productCategoryName(product: ProductListItem): string | null {
  const category = product.categoryId;
  if (typeof category === "object" && category !== null) return category.name;
  return null;
}

export function productImageUrl(product: ProductListItem): string | null {
  const url = product.images[0]?.url?.trim();
  return url ? url : null;
}

export function productStableId(product: ProductListItem): string {
  return product._id;
}

export function productSku(product: ProductListItem): string | null {
  const productRecord = product as Record<string, unknown>;
  const sku = productRecord.sku ?? productRecord.SKU ?? productRecord.productSku ?? productRecord.productCode;
  return typeof sku === "string" && sku.trim() ? sku.trim() : null;
}

export function productDisplayPrice(product: ProductListItem, role: ProductRole): number | null {
  if (role === "customer") return product.effectivePrice ?? null;
  return product.priceA ?? product.basePrice ?? null;
}

export function productPriceLabel(role: ProductRole, _selectedCustomerId?: string | null): "Your Price" | "Catalog Price" {
  return role === "customer" ? "Your Price" : "Catalog Price";
}

export function buildProductListParams(request: ProductListRequest): QueryParams {
  const search = normalizeProductSearch(request.search);
  const hasValidPriceRange =
    typeof request.minPrice !== "number" ||
    typeof request.maxPrice !== "number" ||
    request.minPrice <= request.maxPrice;

  return {
    page: request.page,
    limit: request.limit,
    ...(search ? { search } : {}),
    ...(request.categoryId ? { categoryId: request.categoryId } : {}),
    ...(hasValidPriceRange && typeof request.minPrice === "number" ? { minPrice: request.minPrice } : {}),
    ...(hasValidPriceRange && typeof request.maxPrice === "number" ? { maxPrice: request.maxPrice } : {}),
    ...(typeof request.minQuantity === "number" ? { minQuantity: request.minQuantity } : {}),
    ...(request.lowStock ? { lowStock: "true" } : {}),
  };
}

export async function listProducts(
  apiClient: ApiClient,
  request: ProductListRequest,
  signal?: AbortSignal,
): Promise<ProductListPage> {
  const response = await apiClient.request(
    {
      method: "GET",
      url: "/products",
      params: buildProductListParams(request),
      signal,
    },
    productsEnvelopeSchema,
  );

  return {
    products: response.data.products.map((product) => hideCustomerPricingInternals(product, request.role)),
    meta: parsePagination(response.meta),
  };
}

export async function listProductCategories(
  apiClient: ApiClient,
  signal?: AbortSignal,
): Promise<ProductListCategory[]> {
  const response = await apiClient.request(
    { method: "GET", url: "/categories", signal },
    categoriesEnvelopeSchema,
  );
  return response.data.categories;
}
