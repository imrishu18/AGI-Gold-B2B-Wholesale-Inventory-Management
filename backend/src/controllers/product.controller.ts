import type { RequestHandler } from "express";

import {
  createProduct,
  deleteProduct,
  getProduct,
  listProducts,
  type ProductListQuery,
  updateProduct,
} from "../services/product.service";
import { successResponse } from "../utils/apiResponse";
import { AppError } from "../utils/appError";
import { asyncHandler } from "../utils/asyncHandler";

const uploadedFiles = (files: Express.Request["files"]): Express.Multer.File[] =>
  Array.isArray(files) ? files : [];

export const createProductController: RequestHandler = asyncHandler(
  async (req, res) => {
    const files = uploadedFiles(req.files);
    if (files.length === 0) {
      throw new AppError("At least one product image is required", 400);
    }
    const product = await createProduct(req.body, files);
    return successResponse(
      res,
      "Product created successfully",
      { product },
      201,
    );
  },
);

export const listProductsController: RequestHandler = asyncHandler(
  async (req, res) => {
    if (!req.user) {
      throw new AppError("Authentication required", 401);
    }
    const result = await listProducts(
      req.query as unknown as ProductListQuery,
      req.user.role,
      req.user.id,
      req.user.customerCategory,
    );
    return successResponse(
      res,
      "Products retrieved successfully",
      { products: result.products },
      200,
      result.meta,
    );
  },
);

export const getProductController: RequestHandler = asyncHandler(
  async (req, res) => {
    if (!req.user) {
      throw new AppError("Authentication required", 401);
    }
    const product = await getProduct(
      req.params.productId as string,
      req.user.role,
      req.user.id,
      req.user.customerCategory,
    );
    return successResponse(res, "Product retrieved successfully", { product });
  },
);

export const updateProductController: RequestHandler = asyncHandler(
  async (req, res) => {
    const product = await updateProduct(
      req.params.productId as string,
      req.body,
      uploadedFiles(req.files),
    );
    return successResponse(res, "Product updated successfully", { product });
  },
);

export const deleteProductController: RequestHandler = asyncHandler(
  async (req, res) => {
    await deleteProduct(req.params.productId as string);
    return successResponse(res, "Product deleted successfully", {});
  },
);
