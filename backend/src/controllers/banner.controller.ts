import type { RequestHandler } from "express";

import {
  createBanner,
  deleteBanner,
  getActiveBanners,
  replaceBanner,
} from "../services/banner.service";
import { successResponse } from "../utils/apiResponse";
import { AppError } from "../utils/appError";
import { asyncHandler } from "../utils/asyncHandler";

export const createBannerController: RequestHandler = asyncHandler(
  async (req, res) => {
    if (!req.file) {
      throw new AppError("A banner image is required", 400);
    }
    const banner = await createBanner(req.file, req.body.displayOrder);
    return successResponse(res, "Banner created successfully", { banner }, 201);
  },
);

export const getBannersController: RequestHandler = asyncHandler(
  async (_req, res) => {
    const banners = await getActiveBanners();
    return successResponse(res, "Banners retrieved successfully", { banners });
  },
);

export const replaceBannerController: RequestHandler = asyncHandler(
  async (req, res) => {
    if (!req.file) {
      throw new AppError("A replacement banner image is required", 400);
    }
    const banner = await replaceBanner(
      req.params.bannerId as string,
      req.file,
      req.body.displayOrder,
    );
    return successResponse(res, "Banner replaced successfully", { banner });
  },
);

export const deleteBannerController: RequestHandler = asyncHandler(
  async (req, res) => {
    await deleteBanner(req.params.bannerId as string);
    return successResponse(res, "Banner deleted successfully", {});
  },
);
