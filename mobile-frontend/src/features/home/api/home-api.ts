import { z } from "zod";

import type { ApiClient } from "@/shared/api";
import { hideCustomerPricingInternals } from "@/features/products/api/products-api";

export type HomeRole = "customer" | "salesperson";

const imageSchema = z
  .object({
    url: z.string().url().optional(),
    publicId: z.string().optional(),
  })
  .passthrough();

const profileSchema = z
  .object({
    user: z
      .object({
        _id: z.string().optional(),
        id: z.string().optional(),
        name: z.string().nullable().optional(),
        email: z.string().nullable().optional(),
        phone: z.string().nullable().optional(),
        role: z.enum(["customer", "salesperson"]),
        isActive: z.boolean().optional(),
        category: z.enum(["A", "B", "C"]).optional(),
        status: z.enum(["active", "pending", "blocked"]).optional(),
      })
      .passthrough(),
  })
  .transform(({ user }) => ({
    id: user.id ?? user._id ?? "current-user",
    name: user.name ?? null,
    email: user.email ?? null,
    phone: user.phone ?? null,
    role: user.role,
    isActive: user.isActive,
    category: user.category,
    status: user.status,
  }));

const bannersSchema = z.object({
  banners: z.array(
    z
      .object({
        _id: z.string(),
        image: imageSchema,
        displayOrder: z.number().nullable().optional(),
      })
      .passthrough(),
  ),
});

const categoriesSchema = z.object({
  categories: z.array(
    z
      .object({
        _id: z.string(),
        name: z.string(),
        image: imageSchema,
      })
      .passthrough(),
  ),
});

const categoryReferenceSchema = z.union([
  z.string(),
  z
    .object({
      _id: z.string(),
      name: z.string().optional(),
      image: imageSchema.optional(),
    })
    .passthrough(),
]);

const productsSchema = z.object({
  products: z.array(
    z
      .object({
        _id: z.string(),
        name: z.string(),
        description: z.string().optional(),
        categoryId: categoryReferenceSchema.optional(),
        images: z.array(imageSchema).default([]),
        quantity: z.number().optional(),
        availableQuantity: z.number().int().nonnegative(),
        effectivePrice: z.number().optional(),
        customerCategory: z.enum(["A", "B", "C"]).optional(),
        priceTier: z.enum(["A", "B", "C"]).optional(),
        priceA: z.number().optional(),
        priceB: z.number().optional(),
        priceC: z.number().optional(),
        basePrice: z.number().optional(),
      })
      .passthrough(),
  ),
});

const ordersSchema = z.object({
  orders: z.array(
    z
      .object({
        id: z.string(),
        orderId: z.string(),
        customerName: z.string().optional(),
        productSummary: z.string().optional(),
        totalQuantity: z.number().optional(),
        totalAmount: z.number().optional(),
        orderStatus: z.string().optional(),
        paymentStatus: z.string().optional(),
        placedBy: z.enum(["customer", "salesperson"]).optional(),
        salespersonName: z.string().optional(),
        createdAt: z.string().optional(),
      })
      .passthrough(),
  ),
});


export type HomeProfile = z.infer<typeof profileSchema>;
export type HomeBanner = z.infer<typeof bannersSchema>["banners"][number];
export type HomeCategory = z.infer<typeof categoriesSchema>["categories"][number];
export type HomeProduct = z.infer<typeof productsSchema>["products"][number];
export type HomeOrder = z.infer<typeof ordersSchema>["orders"][number];

export const homeQueryKeys = {
  all: ["home"] as const,
  profile: (role: HomeRole, userId: string) => ["home", role, userId, "profile"] as const,
  banners: (role: HomeRole, userId: string) => ["home", role, userId, "banners"] as const,
  categories: (role: HomeRole, userId: string) => ["home", role, userId, "categories"] as const,
  products: (role: HomeRole, userId: string) => ["home", role, userId, "products", { page: 1, limit: 6 }] as const,
  orders: (role: HomeRole, userId: string) => ["home", role, userId, "orders", { page: 1, limit: 3 }] as const,
};

export async function getHomeProfile(apiClient: ApiClient, signal?: AbortSignal): Promise<HomeProfile> {
  const response = await apiClient.request({ method: "GET", url: "/auth/me", signal }, profileSchema);
  return response.data;
}

export async function getHomeBanners(apiClient: ApiClient, signal?: AbortSignal): Promise<HomeBanner[]> {
  const response = await apiClient.request({ method: "GET", url: "/banners", signal }, bannersSchema);
  return response.data.banners;
}

export async function getHomeCategories(apiClient: ApiClient, signal?: AbortSignal): Promise<HomeCategory[]> {
  const response = await apiClient.request({ method: "GET", url: "/categories", signal }, categoriesSchema);
  return response.data.categories;
}

export async function getHomeProducts(apiClient: ApiClient, role: HomeRole, signal?: AbortSignal): Promise<HomeProduct[]> {
  const response = await apiClient.request(
    { method: "GET", url: "/products", params: { page: 1, limit: 6 }, signal },
    productsSchema,
  );
  return response.data.products.map((product) => hideCustomerPricingInternals(product, role));
}

export async function getHomeOrders(apiClient: ApiClient, signal?: AbortSignal): Promise<HomeOrder[]> {
  const response = await apiClient.request(
    { method: "GET", url: "/orders/my-orders", params: { page: 1, limit: 3 }, signal },
    ordersSchema,
  );
  return response.data.orders;
}
