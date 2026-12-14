import type { ApiClient } from "@/shared/api";

import { addCartItem, cartPriceLabel, cartQueryKeys, clearCart, getCart, removeCartItem, updateCartItem } from "./cart-api";

type RequestConfig = { method?: string; url: string; data?: unknown; signal?: AbortSignal };
type TestApiClient = ApiClient & {
  requestMock: jest.Mock<Promise<{ success: true; message: string; data: unknown }>, [RequestConfig, { parse(value: unknown): unknown }]>;
};

const customerCartPayload = {
  cart: {
    id: "cart-1",
    userId: "customer-1",
    userType: "customer",
    items: [
      {
        productId: "507f1f77bcf86cd799439011",
        name: "PVC Pipe",
        image: { url: "https://example.test/pipe.png" },
        quantity: 2,
        price: 91,
        subtotal: 182,
        availableQuantity: 10,
      },
    ],
    totalQuantity: 2,
    totalAmount: 182,
  },
};

const salespersonCartPayload = {
  cart: {
    id: "cart-2",
    userId: "sales-1",
    userType: "salesperson",
    items: [
      {
        productId: "507f1f77bcf86cd799439011",
        name: "PVC Pipe",
        image: null,
        quantity: 1,
        price: 30,
        subtotal: 30,
        availableQuantity: 4,
      },
    ],
    totalQuantity: 1,
    totalAmount: 30,
  },
};

const emptyCartPayload = {
  cart: {
    items: [],
    totalQuantity: 0,
    totalAmount: 0,
  },
};

function createApiClient(payload: unknown = customerCartPayload): TestApiClient {
  const request: TestApiClient["requestMock"] = jest.fn(async (_config, schema) => ({
    success: true as const,
    message: "ok",
    data: schema.parse(payload),
  }));
  return { raw: {} as ApiClient["raw"], upload: jest.fn() as ApiClient["upload"], request: request as unknown as ApiClient["request"], requestMock: request };
}

describe("Cart API contract", () => {
  it("uses backend cart routes, payloads, productId params, and server totals", async () => {
    const api = createApiClient();
    const signal = new AbortController().signal;

    await expect(getCart(api, { role: "customer", userId: "customer-1" }, signal)).resolves.toMatchObject({ totalQuantity: 2, totalAmount: 182 });
    await addCartItem(api, { productId: "product-1", quantity: 1 });
    await updateCartItem(api, { productId: "product-1", quantity: 3 });
    await removeCartItem(api, "product-1");
    await clearCart(api);

    expect(api.requestMock.mock.calls.map(([config]) => config)).toEqual([
      { method: "GET", url: "/cart", signal },
      { method: "POST", url: "/cart/items", data: { productId: "product-1", quantity: 1 } },
      { method: "PUT", url: "/cart/items/product-1", data: { quantity: 3 } },
      { method: "DELETE", url: "/cart/items/product-1" },
      { method: "DELETE", url: "/cart" },
    ]);
  });

  it("parses empty, customer, and salesperson carts without invented request fields", async () => {
    await expect(getCart(createApiClient(emptyCartPayload), { role: "customer", userId: "customer-1" })).resolves.toMatchObject({
      items: [],
      totalQuantity: 0,
      totalAmount: 0,
    });
    await expect(getCart(createApiClient(customerCartPayload), { role: "customer", userId: "customer-1" })).resolves.toMatchObject({ userType: "customer", totalAmount: 182, items: [expect.objectContaining({ availableQuantity: 10 })] });
    await expect(getCart(createApiClient(salespersonCartPayload), { role: "salesperson", userId: "sales-1" })).resolves.toMatchObject({ userType: "salesperson", totalAmount: 30, items: [expect.objectContaining({ availableQuantity: 4 })] });
  });

  it("normalizes populated cart product references to product IDs", async () => {
    const api = createApiClient({
      cart: {
        ...customerCartPayload.cart,
        items: [{ ...customerCartPayload.cart.items[0], productId: { _id: "507f1f77bcf86cd799439011", name: "PVC Pipe" } }],
      },
    });

    await expect(getCart(api, { role: "customer", userId: "customer-1" })).resolves.toMatchObject({
      items: [expect.objectContaining({ productId: "507f1f77bcf86cd799439011" })],
    });
  });
  it("requires availableQuantity on non-empty cart items", async () => {
    await expect(getCart(createApiClient({
      cart: {
        ...customerCartPayload.cart,
        items: [{ ...customerCartPayload.cart.items[0], availableQuantity: undefined }],
      },
    }), { role: "customer", userId: "customer-1" })).rejects.toBeTruthy();

    await expect(getCart(createApiClient({
      cart: {
        ...customerCartPayload.cart,
        items: [{ ...customerCartPayload.cart.items[0], availableQuantity: -1 }],
      },
    }), { role: "customer", userId: "customer-1" })).rejects.toBeTruthy();

    await expect(getCart(createApiClient({
      cart: {
        ...customerCartPayload.cart,
        items: [{ ...customerCartPayload.cart.items[0], availableQuantity: 1.5 }],
      },
    }), { role: "customer", userId: "customer-1" })).rejects.toBeTruthy();
  });

  it("rejects malformed responses", async () => {
    await expect(getCart(createApiClient({ cart: { items: [{ productId: "bad" }], totalQuantity: 1, totalAmount: 0 } }), { role: "customer", userId: "customer-1" })).rejects.toBeTruthy();
  });
  it("prevents invalid add and update quantities before a backend request", async () => {
    const api = createApiClient();

    await expect(addCartItem(api, { productId: "product-1", quantity: 0 })).rejects.toThrow("Cart quantity must be a positive integer.");
    await expect(updateCartItem(api, { productId: "product-1", quantity: -1 })).rejects.toThrow("Cart quantity must be a positive integer.");
    await expect(updateCartItem(api, { productId: "product-1", quantity: 1.5 })).rejects.toThrow("Cart quantity must be a positive integer.");
    expect(api.requestMock).not.toHaveBeenCalled();
  });

  it("keys carts by actual backend owner identity only", () => {
    expect(cartQueryKeys.detail({ role: "customer", userId: "customer-1" })).toEqual(["cart", "customer", "customer-1"]);
    expect(cartQueryKeys.detail({ role: "salesperson", userId: "sales-1", selectedCustomerId: "customer-2" }))
      .toEqual(cartQueryKeys.detail({ role: "salesperson", userId: "sales-1" }));
    expect(cartQueryKeys.detail({ role: "salesperson", userId: "sales-1", selectedCustomerId: "customer-a" }))
      .toEqual(cartQueryKeys.detail({ role: "salesperson", userId: "sales-1", selectedCustomerId: "customer-b" }));
    expect(cartPriceLabel("customer")).toBe("Your Price");
    expect(cartPriceLabel("salesperson")).toBeNull();
    expect(cartPriceLabel("salesperson", "customer-2")).toBeNull();
  });
});
