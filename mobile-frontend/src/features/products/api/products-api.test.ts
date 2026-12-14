import type { ApiClient, ApiMeta } from "@/shared/api";

import {
  buildProductListParams,
  listProductCategories,
  listProducts,
  productDisplayPrice,
  productPriceLabel,
  productQueryKeys,
} from "./products-api";

type RequestConfig = { method: string; url: string; params?: unknown; signal?: AbortSignal };

type TestApiClient = ApiClient & {
  requestMock: jest.Mock<Promise<{ success: true; message: string; data: unknown; meta?: ApiMeta }>, [RequestConfig, { parse(value: unknown): unknown }]>;
};

function createApiClient(payloads: Record<string, { data: unknown; meta?: ApiMeta }>): TestApiClient {
  const request: TestApiClient["requestMock"] = jest.fn(async (config, schema) => {
    const payload = payloads[config.url];
    if (!payload) throw new Error(`Missing fixture for ${config.url}`);
    return {
      success: true as const,
      message: "ok",
      data: schema.parse(payload.data),
      meta: payload.meta,
    };
  });

  return {
    raw: {} as ApiClient["raw"],
    upload: jest.fn() as ApiClient["upload"],
    request: request as unknown as ApiClient["request"],
    requestMock: request,
  };
}

const product = {
  _id: "product-1",
  name: "PVC Pipe",
  categoryId: { _id: "category-1", name: "Pipes", image: { url: "https://example.test/cat.png" } },
  images: [{ url: "https://example.test/pipe.png" }],
  quantity: 12,
  availableQuantity: 7,
  effectivePrice: 91,
  customerCategory: "B" as const,
  priceTier: "B" as const,
};

const productWithInternalPrices = {
  ...product,
  priceA: 120,
  priceB: 110,
  priceC: 100,
  basePrice: 130,
  pricingMode: "discount",
  discountA: 8,
  discountB: 10,
  discountC: 12,
};

describe("Products API adapter", () => {
  it("uses exact list endpoint and supported search/category/page params", async () => {
    const client = createApiClient({
      "/products": {
        data: { products: [productWithInternalPrices] },
        meta: { page: 2, limit: 20, total: 21, totalPages: 2 },
      },
    });

    const result = await listProducts(client, {
      role: "customer",
      userId: "customer-1",
      selectedCustomerId: null,
      search: "  pvc  ",
      categoryId: "category-1",
      minPrice: null,
      maxPrice: null,
      minQuantity: null,
      lowStock: false,
      page: 2,
      limit: 20,
    });

    expect(result.meta).toEqual({ page: 2, limit: 20, total: 21, totalPages: 2 });
    expect(result.products[0]).toMatchObject({ _id: "product-1", quantity: 12, availableQuantity: 7, effectivePrice: 91 });
    expect(result.products[0]).not.toHaveProperty("priceA");
    expect(result.products[0]).not.toHaveProperty("priceB");
    expect(result.products[0]).not.toHaveProperty("priceC");
    expect(result.products[0]).not.toHaveProperty("basePrice");
    expect(result.products[0]).not.toHaveProperty("discountA");
    expect(client.requestMock).toHaveBeenCalledWith(
      expect.objectContaining({
        method: "GET",
        url: "/products",
        params: { page: 2, limit: 20, search: "pvc", categoryId: "category-1" },
      }),
      expect.anything(),
    );
  });


  it("preserves salesperson catalog fields without simulating selected-customer pricing", async () => {
    const client = createApiClient({
      "/products": {
        data: { products: [productWithInternalPrices] },
        meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
      },
    });

    const result = await listProducts(client, {
      role: "salesperson",
      userId: "sales-1",
      selectedCustomerId: "customer-2",
      search: "",
      categoryId: null,
      minPrice: null,
      maxPrice: null,
      minQuantity: null,
      lowStock: false,
      page: 1,
      limit: 20,
    });

    expect(result.products[0]).toMatchObject({ priceA: 120, basePrice: 130 });
    expect(productDisplayPrice(result.products[0]!, "salesperson")).toBe(120);
    expect(productPriceLabel("salesperson", "customer-2")).toBe("Catalog Price");
    expect(client.requestMock.mock.calls[0]![0].params).toEqual({ page: 1, limit: 20 });
  });
  it("omits unsupported or empty params", () => {
    expect(buildProductListParams({
      role: "salesperson",
      userId: "sales-1",
      search: "   ",
      categoryId: null,
      minPrice: null,
      maxPrice: null,
      minQuantity: null,
      lowStock: false,
      page: 1,
      limit: 20,
    })).toEqual({ page: 1, limit: 20 });
  });


  it("constructs verified price, quantity, and low-stock params without sort", () => {
    expect(buildProductListParams({
      role: "customer",
      userId: "customer-1",
      search: " fittings ",
      categoryId: "category-1",
      minPrice: 50,
      maxPrice: 150,
      minQuantity: 1,
      lowStock: true,
      page: 3,
      limit: 10,
    })).toEqual({
      page: 3,
      limit: 10,
      search: "fittings",
      categoryId: "category-1",
      minPrice: 50,
      maxPrice: 150,
      minQuantity: 1,
      lowStock: "true",
    });
  });

  it("does not send an invalid price range or unsupported sort param", () => {
    expect(buildProductListParams({
      role: "customer",
      userId: "customer-1",
      search: "pipe",
      categoryId: null,
      minPrice: 200,
      maxPrice: 100,
      minQuantity: null,
      lowStock: false,
      page: 1,
      limit: 20,
    })).toEqual({ page: 1, limit: 20, search: "pipe" });
  });
  it("requires valid availableQuantity on product list items", async () => {
    const baseRequest = {
      role: "customer" as const,
      userId: "customer-1",
      search: "",
      categoryId: null,
      minPrice: null,
      maxPrice: null,
      minQuantity: null,
      lowStock: false,
      page: 1,
      limit: 20,
    };

    await expect(listProducts(createApiClient({
      "/products": { data: { products: [product] }, meta: { page: 1, limit: 20, total: 1, totalPages: 1 } },
    }), baseRequest)).resolves.toMatchObject({ products: [expect.objectContaining({ availableQuantity: 7 })] });

    await expect(listProducts(createApiClient({
      "/products": { data: { products: [{ ...product, availableQuantity: undefined }] }, meta: { page: 1, limit: 20, total: 1, totalPages: 1 } },
    }), baseRequest)).rejects.toBeTruthy();

    await expect(listProducts(createApiClient({
      "/products": { data: { products: [{ ...product, availableQuantity: -1 }] }, meta: { page: 1, limit: 20, total: 1, totalPages: 1 } },
    }), baseRequest)).rejects.toBeTruthy();

    await expect(listProducts(createApiClient({
      "/products": { data: { products: [{ ...product, availableQuantity: 1.5 }] }, meta: { page: 1, limit: 20, total: 1, totalPages: 1 } },
    }), baseRequest)).rejects.toBeTruthy();
  });

  it("passes AbortSignal through salesperson search requests", async () => {
    const controller = new AbortController();
    const client = createApiClient({
      "/products": {
        data: { products: [productWithInternalPrices] },
        meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
      },
    });

    await listProducts(client, {
      role: "salesperson",
      userId: "sales-1",
      search: " plast ",
      categoryId: null,
      minPrice: null,
      maxPrice: null,
      minQuantity: null,
      lowStock: false,
      page: 1,
      limit: 20,
    }, controller.signal);

    expect(client.requestMock).toHaveBeenCalledWith(
      expect.objectContaining({
        params: { page: 1, limit: 20, search: "plast" },
        signal: controller.signal,
      }),
      expect.anything(),
    );
  });

  it("parses categories and rejects malformed product pagination", async () => {
    const client = createApiClient({
      "/categories": { data: { categories: [{ _id: "category-1", name: "Pipes", image: { url: "https://example.test/cat.png" } }] } },
      "/products": { data: { products: [productWithInternalPrices] }, meta: { page: 1, limit: 20, totalPages: 1 } },
    });

    await expect(listProductCategories(client)).resolves.toHaveLength(1);
    await expect(listProducts(client, {
      role: "customer",
      userId: "customer-1",
      search: "",
      categoryId: null,
      minPrice: null,
      maxPrice: null,
      minQuantity: null,
      lowStock: false,
      page: 1,
      limit: 20,
    })).rejects.toBeTruthy();
  });

  it("keeps only real backend inputs in keys and role-specific price labels", () => {
    expect(productQueryKeys.list({ role: "customer", userId: "customer-1" }, { search: "pvc", categoryId: null, minPrice: null, maxPrice: null, minQuantity: null, lowStock: false }, 20))
      .not.toEqual(productQueryKeys.list({ role: "salesperson", userId: "sales-1" }, { search: "pvc", categoryId: null, minPrice: null, maxPrice: null, minQuantity: null, lowStock: false }, 20));
    expect(productQueryKeys.list({ role: "salesperson", userId: "sales-1", selectedCustomerId: "customer-2" }, { search: "pvc", categoryId: null, minPrice: null, maxPrice: null, minQuantity: null, lowStock: false }, 20))
      .toEqual(productQueryKeys.list({ role: "salesperson", userId: "sales-1", selectedCustomerId: null }, { search: "pvc", categoryId: null, minPrice: null, maxPrice: null, minQuantity: null, lowStock: false }, 20));
    expect(productQueryKeys.list({ role: "salesperson", userId: "sales-1", selectedCustomerId: "customer-a" }, { search: "pvc", categoryId: null, minPrice: null, maxPrice: null, minQuantity: null, lowStock: false }, 20))
      .toEqual(productQueryKeys.list({ role: "salesperson", userId: "sales-1", selectedCustomerId: "customer-b" }, { search: "pvc", categoryId: null, minPrice: null, maxPrice: null, minQuantity: null, lowStock: false }, 20));
    expect(productPriceLabel("customer")).toBe("Your Price");
    expect(productPriceLabel("salesperson")).toBe("Catalog Price");
    expect(productPriceLabel("salesperson", "customer-2")).toBe("Catalog Price");
    expect(productDisplayPrice(product, "customer")).toBe(91);
    expect(productDisplayPrice({ ...product, effectivePrice: undefined, priceA: 120 }, "salesperson")).toBe(120);
  });
});
