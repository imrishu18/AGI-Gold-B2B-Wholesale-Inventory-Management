import type { NormalizedError } from "@/shared/api";

export type StockConflictDetails = {
  productId?: string;
  productName?: string;
  requestedQuantity: number;
  availableQuantity: number;
};

const stockConflictCodes = new Set(["INSUFFICIENT_AVAILABLE_STOCK", "INSUFFICIENT_STOCK"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isStockConflictError(error: unknown): error is NormalizedError {
  return isRecord(error) && typeof error.code === "string" && stockConflictCodes.has(error.code);
}

export function stockConflictDetails(error: unknown): StockConflictDetails | null {
  if (!isStockConflictError(error) || !isRecord(error.details)) return null;

  const productId = typeof error.details.productId === "string" ? error.details.productId : undefined;
  const productName = typeof error.details.productName === "string" ? error.details.productName : undefined;
  const requestedQuantity = error.details.requestedQuantity;
  const availableQuantity = error.details.availableQuantity;

  if (typeof requestedQuantity !== "number" || !Number.isInteger(requestedQuantity) || requestedQuantity < 0) return null;
  if (typeof availableQuantity !== "number" || !Number.isInteger(availableQuantity) || availableQuantity < 0) return null;

  return {
    ...(productId ? { productId } : {}),
    ...(productName ? { productName } : {}),
    requestedQuantity,
    availableQuantity,
  };
}

export function stockConflictMessage(error: unknown): string | null {
  const details = stockConflictDetails(error);
  if (!details) return null;

  const productLabel = details.productName ?? details.productId ?? "this product";
  return `Only ${details.availableQuantity} units of ${productLabel} are currently available. Your cart contains ${details.requestedQuantity}.`;
}
