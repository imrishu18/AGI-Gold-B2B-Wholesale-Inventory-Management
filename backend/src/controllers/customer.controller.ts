import type { RequestHandler } from "express";

import type { CustomerCategory } from "../constants/customerCategory";
import {
  getCustomerById,
  getMyProfile,
  listCustomers,
  searchCustomers,
  type CustomerListQuery,
  type CustomerSearchQuery,
  updateCustomerCategory,
  updateMyProfile,
} from "../services/customer.service";
import { successResponse } from "../utils/apiResponse";
import { AppError } from "../utils/appError";
import { asyncHandler } from "../utils/asyncHandler";

const profileFiles = (
  files: Express.Request["files"],
): { profilePic?: Express.Multer.File; document?: Express.Multer.File } => {
  if (!files || Array.isArray(files)) return {};
  return {
    profilePic: files.profilePic?.[0],
    document: files.document?.[0],
  };
};

export const listCustomersController: RequestHandler = asyncHandler(
  async (req, res) => {
    const result = await listCustomers(
      req.query as unknown as CustomerListQuery,
    );
    return successResponse(
      res,
      "Customers retrieved successfully",
      { customers: result.customers },
      200,
      result.meta,
    );
  },
);

export const searchCustomersController: RequestHandler = asyncHandler(
  async (req, res) => {
    const result = await searchCustomers(
      req.query as unknown as CustomerSearchQuery,
    );
    return successResponse(
      res,
      "Customers retrieved successfully",
      { customers: result.customers },
      200,
      result.meta,
    );
  },
);

export const getCustomerController: RequestHandler = asyncHandler(
  async (req, res) => {
    const customer = await getCustomerById(req.params.customerId as string);
    return successResponse(res, "Customer retrieved successfully", {
      customer,
    });
  },
);

export const updateCustomerCategoryController: RequestHandler = asyncHandler(
  async (req, res) => {
    const customer = await updateCustomerCategory(
      req.params.customerId as string,
      req.body.category as CustomerCategory,
    );
    return successResponse(res, "Customer category updated successfully", {
      customer,
    });
  },
);

export const getMyProfileController: RequestHandler = asyncHandler(
  async (req, res) => {
    if (!req.user) throw new AppError("Authentication required", 401);
    const customer = await getMyProfile(req.user.id);
    return successResponse(res, "Profile retrieved successfully", { customer });
  },
);

export const updateMyProfileController: RequestHandler = asyncHandler(
  async (req, res) => {
    if (!req.user) throw new AppError("Authentication required", 401);
    const customer = await updateMyProfile(
      req.user.id,
      req.body,
      profileFiles(req.files),
    );
    return successResponse(res, "Profile updated successfully", { customer });
  },
);
