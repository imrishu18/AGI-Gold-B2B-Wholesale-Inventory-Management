import type { QueryFilter } from "mongoose";

import type { CustomerCategory } from "../constants/customerCategory";
import { ROLES, type Role } from "../constants/roles";
import { CategoryModel } from "../models/Category.model";
import { CustomerModel } from "../models/Customer.model";
import { ProductModel, type Product } from "../models/Product.model";
import { AppError } from "../utils/appError";
import { effectivePriceForCategory } from "../utils/effectivePricing";
import {
  createPaginationMeta,
  type PaginationMeta,
} from "../utils/pagination";
import {
  calculatePricing,
  type PricingInput,
  type PricingMode,
} from "../utils/pricing";
import {
  deleteFile,
  uploadMultipleFiles,
} from "./cloudinary.service";
import { createAdminNotification, resolveStockAlerts } from "./adminNotification.service";
import { availableQuantityFor, ensureExpiredReservationsCurrent, withAvailableQuantity } from "./stockReservation.service";
import { ADMIN_NOTIFICATION_TYPES } from "../models/AdminNotification.model";

interface CreateProductInput extends PricingInput {
  name: string;
  description?: string;
  categoryId: string;
  quantity: number;
}

interface UpdateProductInput {
  name?: string;
  description?: string;
  categoryId?: string;
  quantity?: number;
  pricingMode?: PricingMode;
  priceA?: number;
  priceB?: number;
  priceC?: number;
  basePrice?: number;
  discountA?: number;
  discountB?: number;
  discountC?: number;
}

export interface ProductListQuery {
  page: number;
  limit: number;
  search?: string;
  categoryId?: string;
  minPrice?: number;
  maxPrice?: number;
  minQuantity?: number;
  lowStock?: boolean;
}

export interface ProductListResult {
  products: Record<string, unknown>[];
  meta: PaginationMeta;
}

const availableQuantityExpression = {
  $subtract: [
    "$quantity",
    { $ifNull: ["$reservedQuantity", 0] },
  ],
};

type ProductSerializationSource =
  | Record<string, unknown>
  | { toObject: () => Record<string, unknown> };

const hasToObject = (
  product: ProductSerializationSource,
): product is { toObject: () => Record<string, unknown> } =>
  typeof (product as { toObject?: unknown }).toObject === "function";

const serializeProduct = (
  product: ProductSerializationSource,
): Record<string, unknown> =>
  withAvailableQuantity(hasToObject(product) ? product.toObject() : product);

const cleanupCloudinaryFiles = async (
  publicIds: readonly string[],
): Promise<void> => {
  const results = await Promise.allSettled(
    publicIds.map((publicId) => deleteFile(publicId)),
  );
  if (results.some((result) => result.status === "rejected")) {
    console.warn("Product Cloudinary cleanup could not be completed");
  }
};

const ensureCategoryExists = async (categoryId: string): Promise<void> => {
  if (!(await CategoryModel.exists({ _id: categoryId, isDeleted: false }))) {
    throw new AppError("Active category not found", 400);
  }
};

const getCustomerCategory = async (
  userId: string,
): Promise<CustomerCategory> => {
  const customer = await CustomerModel.findOne({
    _id: userId,
    isActive: true,
  })
    .select("category")
    .lean();
  if (!customer) {
    throw new AppError("Customer account not found", 403);
  }
  return customer.category;
};

const customerProductView = (
  product: ProductSerializationSource,
  category: CustomerCategory,
): Record<string, unknown> => {
  const serialized = serializeProduct(product);
  const priceField = `price${category}` as "priceA" | "priceB" | "priceC";
  const effectivePrice = serialized[priceField];
  const result = { ...serialized };
  for (const field of [
    "priceA",
    "priceB",
    "priceC",
    "basePrice",
    "discountA",
    "discountB",
    "discountC",
    "reservedQuantity",
  ]) {
    delete result[field];
  }
  return {
    ...result,
    effectivePrice,
    customerCategory: category,
    priceTier: category,
  };
};

const priceRange = (
  minPrice?: number,
  maxPrice?: number,
): Record<string, number> | undefined => {
  if (minPrice === undefined && maxPrice === undefined) {
    return undefined;
  }
  return {
    ...(minPrice !== undefined ? { $gte: minPrice } : {}),
    ...(maxPrice !== undefined ? { $lte: maxPrice } : {}),
  };
};

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const normalizeSearch = (value: string): string => value.trim().replace(/\s+/g, " ").slice(0, 100);

const ensureUniqueProductName = async (
  categoryId: string,
  name: string,
  excludeProductId?: string,
): Promise<void> => {
  const trimmed = name.trim().replace(/\s+/g, ' ');
  const filter: Record<string, unknown> = {
    categoryId,
    name: { $regex: new RegExp(`^${escapeRegex(trimmed)}$`, "i") },
    isDeleted: false,
  };
  if (excludeProductId) {
    filter._id = { $ne: excludeProductId };
  }
  const existing = await ProductModel.findOne(filter).select("_id").lean();
  if (existing) {
    throw new AppError("Product with this name already exists in the category", 409);
  }
};

export const createProduct = async (
  input: CreateProductInput,
  files: readonly Express.Multer.File[],
): Promise<Record<string, unknown>> => {
  await ensureCategoryExists(input.categoryId);
  await ensureUniqueProductName(input.categoryId, input.name);
  const pricing = calculatePricing(input);
  const uploaded = await uploadMultipleFiles(files, "product");

  try {
    const newProduct = await ProductModel.create({
      name: input.name.trim().replace(/\s+/g, ' '),
      description: input.description?.trim() ?? "",
      categoryId: input.categoryId,
      quantity: input.quantity,
      images: uploaded.map(({ url, publicId }) => ({ url, publicId })),
      ...pricing,
      isDeleted: false,
    });
    
    if (newProduct.quantity < 20 && newProduct.quantity > 0) {
      await createAdminNotification(ADMIN_NOTIFICATION_TYPES.LOW_STOCK, "Low Stock Alert", `${newProduct.name} was created with low stock (Remaining: ${newProduct.quantity}).`, String(newProduct._id));
    } else if (newProduct.quantity === 0) {
      await createAdminNotification(ADMIN_NOTIFICATION_TYPES.OUT_OF_STOCK, "Out of Stock Alert", `${newProduct.name} was created out of stock.`, String(newProduct._id));
    }
    
    return serializeProduct(newProduct);
  } catch (error: unknown) {
    await cleanupCloudinaryFiles(uploaded.map((item) => item.publicId));
    if (typeof error === "object" && error !== null && "code" in error && (error as any).code === 11000) {
      throw new AppError("Product with this name already exists in the category", 409);
    }
    throw error;
  }
};

export const listProducts = async (
  query: ProductListQuery,
  role: Role,
  userId: string,
  authenticatedCustomerCategory?: CustomerCategory,
): Promise<ProductListResult> => {
  await ensureExpiredReservationsCurrent();
  const page = Number(query.page);
  const limit = Number(query.limit);
  const filter: QueryFilter<Product> = { isDeleted: false };
  const exprConditions: Record<string, unknown>[] = [];
  if (query.search) {
    const normalizedSearch = normalizeSearch(query.search);
    const escaped = escapeRegex(normalizedSearch);
    if (normalizedSearch) {
      filter.name = { $regex: escaped, $options: "i" };
    }
  }
  if (query.categoryId) {
    filter.categoryId = query.categoryId;
  }
  if (query.minQuantity !== undefined) {
    exprConditions.push({
      $gte: [availableQuantityExpression, Number(query.minQuantity)],
    });
  }
  if (query.lowStock) {
    exprConditions.push({
      $lt: [availableQuantityExpression, 20],
    });
  }
  if (exprConditions.length === 1) {
    filter.$expr = exprConditions[0];
  } else if (exprConditions.length > 1) {
    filter.$expr = { $and: exprConditions };
  }

  const range = priceRange(query.minPrice, query.maxPrice);
  let customerCategory: CustomerCategory | undefined;
  if (role === ROLES.CUSTOMER) {
    customerCategory =
      authenticatedCustomerCategory ?? await getCustomerCategory(userId);
    if (range) {
      filter[`price${customerCategory}`] = range;
    }
  } else if (range) {
    const priceConditions = ["priceA", "priceB", "priceC"].map((field) => ({
      [field]: range,
    }));
    if (filter.$or) {
      filter.$and = [{ $or: filter.$or }, { $or: priceConditions }];
      delete filter.$or;
    } else {
      filter.$or = priceConditions;
    }
  }

  const [products, total] = await Promise.all([
    ProductModel.find(filter)
      .populate("categoryId", "name image")
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    ProductModel.countDocuments(filter),
  ]);
  const views = products.map((product) => {
    const record = product as unknown as Record<string, unknown>;
    return customerCategory
      ? customerProductView(record, customerCategory)
      : serializeProduct(record);
  });

  return {
    products: views,
    meta: createPaginationMeta(page, limit, total),
  };
};

export const getProduct = async (
  productId: string,
  role: Role,
  userId: string,
  authenticatedCustomerCategory?: CustomerCategory,
): Promise<Record<string, unknown>> => {
  await ensureExpiredReservationsCurrent();
  const product = await ProductModel.findOne({
    _id: productId,
    isDeleted: false,
  })
    .populate("categoryId", "name image")
    .lean();
  if (!product) {
    throw new AppError("Product not found", 404);
  }
  const record = product as unknown as Record<string, unknown>;
  if (role !== ROLES.CUSTOMER) {
    return serializeProduct(record);
  }
  return customerProductView(
    record,
    authenticatedCustomerCategory ?? await getCustomerCategory(userId),
  );
};

const hasPricingUpdate = (input: UpdateProductInput): boolean =>
  [
    "pricingMode",
    "priceA",
    "priceB",
    "priceC",
    "basePrice",
    "discountA",
    "discountB",
    "discountC",
  ].some((field) => input[field as keyof UpdateProductInput] !== undefined);

export const updateProduct = async (
  productId: string,
  input: UpdateProductInput,
  files: readonly Express.Multer.File[],
): Promise<Record<string, unknown>> => {
  if (Object.keys(input).length === 0 && files.length === 0) {
    throw new AppError("Provide product fields or images to update", 400);
  }
  const product = await ProductModel.findOne({
    _id: productId,
    isDeleted: false,
  });
  if (!product) {
    throw new AppError("Product not found", 404);
  }
  if (input.categoryId) {
    await ensureCategoryExists(input.categoryId);
  }
  if (input.name !== undefined || input.categoryId !== undefined) {
    await ensureUniqueProductName(
      input.categoryId ?? product.categoryId.toString(),
      input.name ?? product.name,
      productId,
    );
  }

  const pricing = hasPricingUpdate(input)
    ? calculatePricing({
        pricingMode: input.pricingMode ?? product.pricingMode,
        priceA: input.priceA ?? product.priceA,
        priceB: input.priceB ?? product.priceB,
        priceC: input.priceC ?? product.priceC,
        basePrice: input.basePrice ?? product.basePrice,
        discountA: input.discountA ?? product.discountA,
        discountB: input.discountB ?? product.discountB,
        discountC: input.discountC ?? product.discountC,
      })
    : undefined;
  const oldPublicIds = product.images.map((image: { publicId: string }) => image.publicId);
  const uploaded =
    files.length > 0 ? await uploadMultipleFiles(files, "product") : undefined;

  try {
    const oldQuantity = product.quantity;
    if (input.name !== undefined) product.name = input.name.trim().replace(/\s+/g, ' ');
    if (input.description !== undefined) {
      product.description = input.description.trim();
    }
    if (input.categoryId !== undefined) {
      product.categoryId = input.categoryId;
    }
    if (input.quantity !== undefined) {
      const reservedQuantity = product.reservedQuantity ?? 0;
      if (input.quantity < reservedQuantity) {
        throw new AppError(`Physical quantity cannot be lower than the ${reservedQuantity} units reserved for pending orders.`, 409, undefined, true, "QUANTITY_BELOW_RESERVED_STOCK", { reservedQuantity });
      }
      product.quantity = input.quantity;
    }
    if (pricing) {
      product.set({
        pricingMode: pricing.pricingMode,
        priceA: pricing.priceA,
        priceB: pricing.priceB,
        priceC: pricing.priceC,
        basePrice: pricing.basePrice,
        discountA: pricing.discountA,
        discountB: pricing.discountB,
        discountC: pricing.discountC,
      });
    }
    if (uploaded) {
      product.images = uploaded.map(({ url, publicId }) => ({ url, publicId }));
    }
    await product.save();

    if (input.quantity !== undefined) {
      const newQuantity = product.quantity;
      const newAvailableQuantity = availableQuantityFor(product);
      if (newAvailableQuantity >= 20) {
        await resolveStockAlerts(String(product._id));
      } else if (oldQuantity >= 20 && newAvailableQuantity < 20 && newAvailableQuantity > 0) {
        await createAdminNotification(ADMIN_NOTIFICATION_TYPES.LOW_STOCK, "Low Stock Alert", `${product.name} has fallen below 20 items (Remaining: ${newAvailableQuantity}).`, String(product._id));
      } else if (oldQuantity > 0 && newAvailableQuantity === 0) {
        await createAdminNotification(ADMIN_NOTIFICATION_TYPES.OUT_OF_STOCK, "Out of Stock Alert", `${product.name} is now out of stock.`, String(product._id));
      }
    }
  } catch (error: unknown) {
    if (uploaded) {
      await cleanupCloudinaryFiles(uploaded.map((item) => item.publicId));
    }
    if (typeof error === "object" && error !== null && "code" in error && (error as any).code === 11000) {
      throw new AppError("Product with this name already exists in the category", 409);
    }
    throw error;
  }

  if (uploaded) {
    await cleanupCloudinaryFiles(oldPublicIds);
  }
  return serializeProduct(product);
};

export const deleteProduct = async (productId: string): Promise<void> => {
  const product = await ProductModel.findOne({
    _id: productId,
    isDeleted: false,
  });
  if (!product) {
    throw new AppError("Product not found", 404);
  }
  if ((product.reservedQuantity ?? 0) > 0) {
    throw new AppError("Product has active stock reservations", 409, undefined, true, "PRODUCT_HAS_ACTIVE_RESERVATIONS", { reservedQuantity: product.reservedQuantity });
  }
  product.isDeleted = true;
  await product.save();
};

