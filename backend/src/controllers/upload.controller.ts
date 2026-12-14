import type { RequestHandler } from "express";

import {
  uploadMultipleFiles,
  uploadSingleFile,
} from "../services/cloudinary.service";
import type { UploadTarget } from "../types/file.types";
import { successResponse } from "../utils/apiResponse";
import { AppError } from "../utils/appError";
import { asyncHandler } from "../utils/asyncHandler";

export const uploadSingleController: RequestHandler = asyncHandler(
  async (req, res) => {
    if (!req.file) {
      throw new AppError("A file is required", 400);
    }
    const file = await uploadSingleFile(
      req.file,
      req.params.target as UploadTarget,
    );
    return successResponse(res, "File uploaded successfully", { file }, 201);
  },
);

export const uploadMultipleController: RequestHandler = asyncHandler(
  async (req, res) => {
    const files = Array.isArray(req.files) ? req.files : [];
    if (files.length === 0) {
      throw new AppError("At least one file is required", 400);
    }
    const uploadedFiles = await uploadMultipleFiles(files, "product");
    return successResponse(
      res,
      "Files uploaded successfully",
      { files: uploadedFiles },
      201,
    );
  },
);
