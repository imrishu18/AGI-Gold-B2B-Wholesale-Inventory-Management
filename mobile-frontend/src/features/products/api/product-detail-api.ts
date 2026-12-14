import { z } from "zod";

import type { ApiClient } from "@/shared/api";

import { hideCustomerPricingInternals, type ProductRole } from "./products-api";

const detailImageSchema = z
  .object({
    url: z.string().optional(),
    publicId: z.string().optional(),
  })
  .passthrough();

const detailCategorySchema = z
  .object({
    _id: z.string(),
    name: z.string().optional(),
    image: detailImageSchema.optional(),
  })
  .passthrough();

const detailCategoryReferenceSchema = z.union([z.string(), detailCategorySchema]);

const productDetailSchema = z
  .object({
    _id: z.string().min(1),
    name: z.string().min(1),
    description: z.string().nullable().optional(),
    categoryId: detailCategoryReferenceSchema.optional(),
    images: z.array(detailImageSchema).default([]),
    quantity: z.number().finite().nonnegative().optional(),
    availableQuantity: z.number().int().nonnegative(),
    pricingMode: z.enum(["direct", "discount"]).optional(),
    effectivePrice: z.number().finite().nonnegative().optional(),
    customerCategory: z.enum(["A", "B", "C"]).optional(),
    priceTier: z.enum(["A", "B", "C"]).optional(),
    priceA: z.number().finite().nonnegative().optional(),
    priceB: z.number().finite().nonnegative().optional(),
    priceC: z.number().finite().nonnegative().optional(),
    basePrice: z.number().finite().nonnegative().optional(),
    createdAt: z.string().optional(),
    updatedAt: z.string().optional(),
  })
  .passthrough();

const productDetailEnvelopeSchema = z.object({
  product: productDetailSchema,
});

export type ProductDetail = z.infer<typeof productDetailSchema>;

export type ProductDetailContext = {
  role: ProductRole;
  userId: string;
  selectedCustomerId?: string | null;
};

export type ProductDetailRequest = ProductDetailContext & {
  productId: string;
};

export const productDetailQueryKeys = {
  detailRoot: (context: ProductDetailContext) =>
    ["products", "detail", context.role, context.userId] as const,
  detail: (context: ProductDetailContext, productId: string) =>
    ["products", "detail", context.role, context.userId, productId] as const,
};

export function productDetailCategoryName(product: ProductDetail): string | null {
  const category = product.categoryId;
  if (typeof category === "object" && category !== null) return category.name ?? null;
  return null;
}

export function productDetailImageUrls(product: ProductDetail): string[] {
  return product.images
    .map((image) => image.url?.trim())
    .filter((url): url is string => Boolean(url));
}

export function productDetailPrice(product: ProductDetail, role: ProductRole): number | null {
  if (role === "customer") return product.effectivePrice ?? null;
  return product.priceA ?? product.basePrice ?? null;
}

export function productDetailPriceLabel(role: ProductRole, _selectedCustomerId?: string | null): "Your Price" | "Catalog Price" {
  return role === "customer" ? "Your Price" : "Catalog Price";
}

export async function getProductDetail(
  apiClient: ApiClient,
  request: ProductDetailRequest,
  signal?: AbortSignal,
): Promise<ProductDetail> {
  const productId = request.productId.trim();
  const response = await apiClient.request(
    {
      method: "GET",
      url: `/products/${encodeURIComponent(productId)}`,
      signal,
    },
    productDetailEnvelopeSchema,
  );
  return hideCustomerPricingInternals(response.data.product, request.role);
}
