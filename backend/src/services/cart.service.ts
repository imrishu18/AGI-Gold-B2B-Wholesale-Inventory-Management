import { Types } from "mongoose";

import type { CustomerCategory } from "../constants/customerCategory";
import { ROLES } from "../constants/roles";
import { CartModel } from "../models/Cart.model";
import { CustomerModel } from "../models/Customer.model";
import { ProductModel } from "../models/Product.model";
import { AppError } from "../utils/appError";
import { availableQuantityFor, ensureExpiredReservationsCurrent } from "./stockReservation.service";

export type CartUserType = typeof ROLES.CUSTOMER | typeof ROLES.SALESPERSON;

interface CartItemValue {
  productId: Types.ObjectId;
  quantity: number;
  addedAt?: Date;
}

interface CartDisplayItem {
  productId: string;
  name: string;
  image: unknown;
  quantity: number;
  price: number;
  subtotal: number;
  availableQuantity: number;
  addedAt?: Date;
}

interface CartOwner {
  id: string;
  role: CartUserType;
  customerCategory?: CustomerCategory;
}

const cartOwnerLocks = new Map<string, Promise<void>>();

const roundMoney = (value: number): number =>
  Math.round((value + Number.EPSILON) * 100) / 100;

const cartOwnerLockKey = (owner: CartOwner): string => `${owner.role}:${owner.id}`;

const withCartOwnerLock = async <T>(
  owner: CartOwner,
  operation: () => Promise<T>,
): Promise<T> => {
  const key = cartOwnerLockKey(owner);
  const previous = cartOwnerLocks.get(key) ?? Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  const tail = previous.catch(() => undefined).then(() => current);
  cartOwnerLocks.set(key, tail);
  await previous.catch(() => undefined);

  try {
    return await operation();
  } finally {
    release();
    if (cartOwnerLocks.get(key) === tail) {
      cartOwnerLocks.delete(key);
    }
  }
};

const mergeDuplicateItems = (items: CartItemValue[]): CartItemValue[] => {
  const mergedByProduct = new Map<string, CartItemValue>();
  for (const item of items) {
    const key = item.productId.toString();
    const existing = mergedByProduct.get(key);
    if (existing) {
      existing.quantity += item.quantity;
      if (item.addedAt && (!existing.addedAt || item.addedAt < existing.addedAt)) {
        existing.addedAt = item.addedAt;
      }
      continue;
    }
    mergedByProduct.set(key, {
      productId: item.productId,
      quantity: item.quantity,
      addedAt: item.addedAt,
    });
  }
  return [...mergedByProduct.values()];
};

const customerCategory = async (
  owner: CartOwner,
): Promise<CustomerCategory | undefined> => {
  if (owner.role !== ROLES.CUSTOMER) return undefined;
  if (owner.customerCategory) return owner.customerCategory;
  const customer = await CustomerModel.findById(owner.id)
    .select("category isActive")
    .lean();
  if (!customer || !customer.isActive) {
    throw new AppError("Customer account not found", 403);
  }
  return customer.category;
};

const emptyCart = (owner: CartOwner) => ({
  id: null,
  userId: owner.id,
  userType: owner.role,
  items: [],
  totalQuantity: 0,
  totalAmount: 0,
  createdAt: null,
  updatedAt: null,
});

const serializeCart = async (
  owner: CartOwner,
  cart: Awaited<ReturnType<typeof CartModel.findOne>>,
) => {
  if (!cart) return emptyCart(owner);
  if (cart.items.length === 0) {
    return {
      id: cart.id,
      userId: cart.userId.toString(),
      userType: cart.userType,
      items: [],
      totalQuantity: 0,
      totalAmount: 0,
      createdAt: cart.createdAt,
      updatedAt: cart.updatedAt,
    };
  }

  const productIds = cart.items.map((item: CartItemValue) => item.productId);
  const products = await ProductModel.find({
    _id: { $in: productIds },
    isDeleted: false,
  })
    .select("name images quantity reservedQuantity priceA priceB priceC")
    .lean();
  const productsById = new Map(
    products.map((product) => [product._id.toString(), product]),
  );

  const availableItems = cart.items.filter((item: CartItemValue) =>
    productsById.has(item.productId.toString()),
  );
  const validItems = mergeDuplicateItems(availableItems);
  if (
    validItems.length !== cart.items.length ||
    validItems.length !== availableItems.length
  ) {
    cart.items = validItems;
    await cart.save();
  }

  const category = await customerCategory(owner);
  const items: CartDisplayItem[] = validItems.map((item: CartItemValue) => {
    const product = productsById.get(item.productId.toString());
    if (!product) {
      throw new AppError("Cart product is unavailable", 409);
    }
    const price =
      category === "A"
        ? product.priceA
        : category === "B"
          ? product.priceB
          : product.priceC;
    return {
      productId: product._id.toString(),
      name: product.name,
      image: product.images[0] ?? null,
      quantity: item.quantity,
      price,
      subtotal: roundMoney(price * item.quantity),
      availableQuantity: availableQuantityFor(product),
      addedAt: item.addedAt,
    };
  });

  return {
    id: cart.id,
    userId: cart.userId.toString(),
    userType: cart.userType,
    items,
    totalQuantity: items.reduce((total, item) => total + item.quantity, 0),
    totalAmount: roundMoney(
      items.reduce((total, item) => total + item.subtotal, 0),
    ),
    createdAt: cart.createdAt,
    updatedAt: cart.updatedAt,
  };
};

export const getCart = async (owner: CartOwner) => {
  await ensureExpiredReservationsCurrent();
  const cart = await CartModel.findOne({
    userId: owner.id,
    userType: owner.role,
  });
  return serializeCart(owner, cart);
};

const requireActiveProduct = async (productId: string) => {
  const product = await ProductModel.findOne({
    _id: productId,
    isDeleted: false,
  }).select("_id name quantity reservedQuantity");
  if (!product) throw new AppError("Product not found or unavailable", 404);
  return product;
};

const assertStockAvailable = (
  product: {
    name: string;
    quantity: number;
    reservedQuantity?: number | null;
    id?: string;
    _id?: Types.ObjectId;
  },
  requestedQuantity: number,
): void => {
  const availableQuantity = availableQuantityFor(product);
  if (!Number.isInteger(requestedQuantity) || requestedQuantity < 1) {
    throw new AppError("Cart quantity must be a positive integer", 400);
  }
  if (requestedQuantity > availableQuantity) {
    throw new AppError(
      `Only ${availableQuantity} units are currently available.`,
      409,
      undefined,
      true,
      "INSUFFICIENT_STOCK",
      {
        requestedQuantity,
        availableQuantity: availableQuantityFor(product),
        product: product.name,
        productId: product.id || String(product._id),
      },
    );
  }
};

export const addCartItem = async (
  owner: CartOwner,
  productId: string,
  quantity: number,
) => {
  await ensureExpiredReservationsCurrent();
  return withCartOwnerLock(owner, async () => {
    const product = await requireActiveProduct(productId);
    let cart = await CartModel.findOne({
      userId: owner.id,
      userType: owner.role,
    });
    if (!cart) {
      try {
        cart = await CartModel.create({
          userId: new Types.ObjectId(owner.id),
          userType: owner.role,
          items: [],
        });
      } catch (error: unknown) {
        if (
          typeof error === "object" &&
          error !== null &&
          "code" in error &&
          error.code === 11000
        ) {
          cart = await CartModel.findOne({
            userId: owner.id,
            userType: owner.role,
          });
        } else {
          throw error;
        }
      }
    }
    if (!cart) throw new AppError("Unable to create cart", 500);

    const existingItem = cart.items.find(
      (item: CartItemValue) => item.productId.toString() === product.id,
    );

    if (existingItem) {
      assertStockAvailable(product, existingItem.quantity + quantity);
      existingItem.quantity += quantity;
    } else {
      assertStockAvailable(product, quantity);
      cart.items.push({
        productId: product._id,
        quantity,
        addedAt: new Date(),
      });
    }
    await cart.save();
    return serializeCart(owner, cart);
  });
};

export const updateCartItem = async (
  owner: CartOwner,
  productId: string,
  quantity: number,
) => {
  await ensureExpiredReservationsCurrent();
  return withCartOwnerLock(owner, async () => {
    const product = await requireActiveProduct(productId);
    const cart = await CartModel.findOne({
      userId: owner.id,
      userType: owner.role,
    });
    const item = cart?.items.find(
      (candidate: CartItemValue) => candidate.productId.toString() === productId,
    );
    if (!cart || !item) throw new AppError("Cart item not found", 404);
    assertStockAvailable(product, quantity);
    item.quantity = quantity;
    await cart.save();
    return serializeCart(owner, cart);
  });
};

export const removeCartItem = async (
  owner: CartOwner,
  productId: string,
) => {
  return withCartOwnerLock(owner, async () => {
    const cart = await CartModel.findOne({
      userId: owner.id,
      userType: owner.role,
    });
    if (!cart) throw new AppError("Cart item not found", 404);
    const originalLength = cart.items.length;
    cart.items = cart.items.filter(
      (item: CartItemValue) => item.productId.toString() !== productId,
    );
    if (cart.items.length === originalLength) {
      throw new AppError("Cart item not found", 404);
    }
    await cart.save();
    return serializeCart(owner, cart);
  });
};

export const clearCart = async (owner: CartOwner) => {
  return withCartOwnerLock(owner, async () => {
    const cart = await CartModel.findOne({
      userId: owner.id,
      userType: owner.role,
    });
    if (cart) {
      cart.items = [];
      await cart.save();
    }
    return serializeCart(owner, cart);
  });
};
