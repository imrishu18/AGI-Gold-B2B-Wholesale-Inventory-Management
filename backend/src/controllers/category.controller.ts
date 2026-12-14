import type { RequestHandler } from "express";

import {
  createCategory,
  deleteCategory,
  getActiveCategories,
  updateCategory,
} from "../services/category.service";
import { successResponse } from "../utils/apiResponse";
import { AppError } from "../utils/appError";
import { asyncHandler } from "../utils/asyncHandler";

export const createCategoryController: RequestHandler = asyncHandler(
  async (req, res) => {
    if (!req.file) {
      throw new AppError("A category image is required", 400);
    }
    const category = await createCategory(req.body.name, req.file);
    return successResponse(
      res,
      "Category created successfully",
      { category },
      201,
    );
  },
);

export const getCategoriesController: RequestHandler = asyncHandler(
  async (_req, res) => {
    const categories = await getActiveCategories();
    return successResponse(res, "Categories retrieved successfully", {
      categories,
    });
  },
);

export const updateCategoryController: RequestHandler = asyncHandler(
  async (req, res) => {
    const category = await updateCategory(
      req.params.categoryId as string,
      req.body.name,
      req.file,
    );
    return successResponse(res, "Category updated successfully", { category });
  },
);

export const deleteCategoryController: RequestHandler = asyncHandler(
  async (req, res) => {
    await deleteCategory(req.params.categoryId as string);
    return successResponse(res, "Category deleted successfully", {});
  },
);
