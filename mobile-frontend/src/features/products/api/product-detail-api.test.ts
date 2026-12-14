import type { ApiClient } from "@/shared/api";

import {
  getProductDetail,
  productDetailCategoryName,
  productDetailImageUrls,
  productDetailPrice,
  productDetailPriceLabel,
  productDetailQueryKeys,
} from "./product-detail-api";

type RequestConfig = { method: string; url: string; params?: unknown; signal?: AbortSignal };

type TestApiClient = ApiClient & {
  requestMock: jest.Mock<Promise<{ success: true; message: string; data: unknown }>, [RequestConfig, { parse(value: unknown): unknown }]>;
};

function createApiClient(payload: unknown): TestApiClient {
  const request: TestApiClient["requestMock"] = jest.fn(async (config, schema) => ({
    success: true as const,
    message: "ok",
    data: schema.parse(payload),
  }));
  return {
    raw: {} as ApiClient["raw"],
    upload: jest.fn() as ApiClient["upload"],
    request: request as unknown as ApiClient["request"],
    requestMock: request,
  };
}

const customerProduct = {
  product: {
    _id: "507f1f77bcf86cd799439011",
    name: "PVC Pipe",
    description: "Heavy duty pipe",
    categoryId: { _id: "507f1f77bcf86cd799439012", name: "Pipes" },
    images: [{ url: "https://example.test/pipe.png", publicId: "pipe" }, { url: "not a url" }],
    quantity: 0,
    availableQuantity: 0,
    effectivePrice: 91,
    customerCategory: "B",
    priceTier: "B",
    priceA: 120,
    priceB: 110,
    priceC: 100,
    basePrice: 130,
    pricingMode: "discount",
    discountA: 8,
    discountB: 10,
    discountC: 12,
  },
};

const salespersonProduct = {
  product: {
    _id: "507f1f77bcf86cd799439011",
    name: "PVC Pipe",
    description: "Heavy duty pipe",
    categoryId: "507f1f77bcf86cd799439012",
    images: [],
    quantity: 24,
    availableQuantity: 18,
    pricingMode: "direct",
    priceA: 120,
    priceB: 110,
    priceC: 100,
  },
};

describe("Product Detail API adapter", () => {
  it("uses exact product detail endpoint, route parameter, method, envelope, and AbortSignal", async () => {
    const client = createApiClient(customerProduct);
    const signal = new AbortController().signal;

    const product = await getProductDetail(client, {
      role: "customer",
      userId: "customer-1",
      selectedCustomerId: null,
      productId: "507f1f77bcf86cd799439011",
    }, signal);

    expect(product).toMatchObject({ _id: "507f1f77bcf86cd799439011", quantity: 0, availableQuantity: 0, effectivePrice: 91 });
    expect(client.requestMock).toHaveBeenCalledWith(
      expect.objectContaining({ method: "GET", url: "/products/507f1f77bcf86cd799439011", signal }),
      expect.anything(),
    );
    expect(client.requestMock.mock.calls[0]![0].params).toBeUndefined();
  });

  it("parses customer detail without exposing catalog tiers", async () => {
    const product = await getProductDetail(createApiClient(customerProduct), {
      role: "customer",
      userId: "customer-1",
      productId: "507f1f77bcf86cd799439011",
    });

    expect(productDetailPrice(product, "customer")).toBe(91);
    expect(productDetailPriceLabel("customer")).toBe("Your Price");
    expect("priceA" in product).toBe(false);
    expect("priceB" in product).toBe(false);
    expect("priceC" in product).toBe(false);
    expect("basePrice" in product).toBe(false);
    expect("discountA" in product).toBe(false);
    expect("pricingMode" in product).toBe(false);
    expect(productDetailCategoryName(product)).toBe("Pipes");
    expect(productDetailImageUrls(product)).toEqual(["https://example.test/pipe.png", "not a url"]);
  });


  it("handles missing customer effective price without falling back to tier prices", async () => {
    const product = await getProductDetail(createApiClient({
      product: {
        ...customerProduct.product,
        effectivePrice: undefined,
        priceA: 120,
        basePrice: 130,
      },
    }), {
      role: "customer",
      userId: "customer-1",
      productId: "507f1f77bcf86cd799439011",
    });

    expect(productDetailPrice(product, "customer")).toBeNull();
    expect(product).not.toHaveProperty("priceA");
    expect(product).not.toHaveProperty("basePrice");
  });
  it("parses salesperson catalog detail fields", async () => {
    const product = await getProductDetail(createApiClient(salespersonProduct), {
      role: "salesperson",
      userId: "sales-1",
      productId: "507f1f77bcf86cd799439011",
    });

    expect(productDetailPrice(product, "salesperson")).toBe(120);
    expect(productDetailPriceLabel("salesperson")).toBe("Catalog Price");
    expect(productDetailPriceLabel("salesperson", "customer-2")).toBe("Catalog Price");
    expect(product.priceB).toBe(110);
    expect(productDetailCategoryName(product)).toBeNull();
  });

  it("requires valid availableQuantity on product detail responses", async () => {
    await expect(getProductDetail(createApiClient(customerProduct), {
      role: "customer",
      userId: "customer-1",
      productId: "507f1f77bcf86cd799439011",
    })).resolves.toMatchObject({ availableQuantity: 0 });

    await expect(getProductDetail(createApiClient({ product: { ...customerProduct.product, availableQuantity: undefined } }), {
      role: "customer",
      userId: "customer-1",
      productId: "507f1f77bcf86cd799439011",
    })).rejects.toBeTruthy();

    await expect(getProductDetail(createApiClient({ product: { ...customerProduct.product, availableQuantity: -1 } }), {
      role: "customer",
      userId: "customer-1",
      productId: "507f1f77bcf86cd799439011",
    })).rejects.toBeTruthy();

    await expect(getProductDetail(createApiClient({ product: { ...customerProduct.product, availableQuantity: 1.5 } }), {
      role: "customer",
      userId: "customer-1",
      productId: "507f1f77bcf86cd799439011",
    })).rejects.toBeTruthy();
  });

  it("rejects malformed responses and preserves not-found errors from the client", async () => {
    await expect(getProductDetail(createApiClient({ product: { _id: "missing-name" } }), {
      role: "customer",
      userId: "customer-1",
      productId: "missing-name",
    })).rejects.toBeTruthy();

    const notFound = { kind: "not_found", status: 404, message: "Product not found", fieldErrors: [], retryable: false };
    const request = jest.fn(async () => { throw notFound; });
    const client = { raw: {} as ApiClient["raw"], upload: jest.fn() as ApiClient["upload"], request: request as unknown as ApiClient["request"] };
    await expect(getProductDetail(client, { role: "customer", userId: "customer-1", productId: "deleted" })).rejects.toBe(notFound);
  });

  it("builds detail keys with only role, user, and product ID", () => {
    expect(productDetailQueryKeys.detail({ role: "customer", userId: "customer-1" }, "product-1")).toEqual([
      "products", "detail", "customer", "customer-1", "product-1",
    ]);
    expect(productDetailQueryKeys.detail({ role: "salesperson", userId: "sales-1", selectedCustomerId: "customer-2" }, "product-1"))
      .toEqual(productDetailQueryKeys.detail({ role: "salesperson", userId: "sales-1", selectedCustomerId: null }, "product-1"));
  });
});
