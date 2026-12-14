import type { RequestHandler } from "express";

import { ROLES } from "../constants/roles";
import {
  addCartItem,
  clearCart,
  getCart,
  removeCartItem,
  type CartUserType,
  updateCartItem,
} from "../services/cart.service";
import { successResponse } from "../utils/apiResponse";
import { AppError } from "../utils/appError";
import { asyncHandler } from "../utils/asyncHandler";

const cartOwner = (req: Parameters<RequestHandler>[0]) => {
  if (
    !req.user ||
    (req.user.role !== ROLES.CUSTOMER &&
      req.user.role !== ROLES.SALESPERSON)
  ) {
    throw new AppError("Cart access is not allowed", 403);
  }
  return {
    id: req.user.id,
    role: req.user.role as CartUserType,
    customerCategory: req.user.customerCategory,
  };
};

export const getCartController: RequestHandler = asyncHandler(
  async (req, res) => {
    const cart = await getCart(cartOwner(req));
    return successResponse(res, "Cart retrieved successfully", { cart });
  },
);

export const addCartItemController: RequestHandler = asyncHandler(
  async (req, res) => {
    const cart = await addCartItem(
      cartOwner(req),
      req.body.productId,
      req.body.quantity,
    );
    return successResponse(res, "Cart item added successfully", { cart });
  },
);

export const updateCartItemController: RequestHandler = asyncHandler(
  async (req, res) => {
    const cart = await updateCartItem(
      cartOwner(req),
      req.params.productId as string,
      req.body.quantity,
    );
    return successResponse(res, "Cart item updated successfully", { cart });
  },
);

export const removeCartItemController: RequestHandler = asyncHandler(
  async (req, res) => {
    const cart = await removeCartItem(
      cartOwner(req),
      req.params.productId as string,
    );
    return successResponse(res, "Cart item removed successfully", { cart });
  },
);

export const clearCartController: RequestHandler = asyncHandler(
  async (req, res) => {
    const cart = await clearCart(cartOwner(req));
    return successResponse(res, "Cart cleared successfully", { cart });
  },
);
