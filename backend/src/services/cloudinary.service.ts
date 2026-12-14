import type { UploadApiErrorResponse, UploadApiResponse } from "cloudinary";

import {
  cloudinary,
  isCloudinaryConfigured,
} from "../config/cloudinary";
import type {
  UploadedFile,
  UploadTarget,
} from "../types/file.types";
import { AppError } from "../utils/appError";
import { getUploadRule, validateFile, validateProductImageCount } from "../utils/fileValidation";
import { withProviderTimeout } from "../utils/providerTimeout";

const CLOUDINARY_UPLOAD_TIMEOUT_MS = 30_000;
const CLOUDINARY_DELETE_TIMEOUT_MS = 10_000;

const ensureConfigured = (): void => {
  if (!isCloudinaryConfigured()) {
    throw new AppError("Cloudinary upload service is not configured", 503);
  }
};

export const uploadSingleFile = async (
  file: Express.Multer.File,
  target: UploadTarget,
): Promise<UploadedFile> => {
  ensureConfigured();
  validateFile(file, target);
  const rule = getUploadRule(target);

  const result = await withProviderTimeout(
    new Promise<UploadApiResponse>((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        { folder: rule.folder, resource_type: "auto" },
        (
          error: UploadApiErrorResponse | undefined,
          uploaded: UploadApiResponse | undefined,
        ) => {
          if (error || !uploaded) {
            reject(new AppError("Cloudinary upload failed", 502));
            return;
          }
          resolve(uploaded);
        },
      );
      stream.end(file.buffer);
    }),
    CLOUDINARY_UPLOAD_TIMEOUT_MS,
    "Cloudinary upload timed out",
  );

  const uploadedFile: UploadedFile = {
    url: result.secure_url,
    publicId: result.public_id,
    ...(rule.includeMetadata
      ? {
          originalName: file.originalname,
          fileType: file.mimetype,
          size: file.size,
        }
      : {}),
  };
  return uploadedFile;
};

export const deleteFile = async (publicId?: string): Promise<void> => {
  if (!publicId) {
    return;
  }
  ensureConfigured();
  try {
    const imageResult = await withProviderTimeout(
      cloudinary.uploader.destroy(publicId, {
        resource_type: "image",
        invalidate: true,
      }),
      CLOUDINARY_DELETE_TIMEOUT_MS,
      "Cloudinary deletion timed out",
    );
    if (imageResult.result === "not found") {
      await withProviderTimeout(
        cloudinary.uploader.destroy(publicId, {
          resource_type: "raw",
          invalidate: true,
        }),
        CLOUDINARY_DELETE_TIMEOUT_MS,
        "Cloudinary deletion timed out",
      );
    }
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    throw new AppError("Cloudinary deletion failed", 502);
  }
};

export const uploadMultipleFiles = async (
  files: readonly Express.Multer.File[],
  target: UploadTarget,
): Promise<UploadedFile[]> => {
  if (target !== "product") {
    throw new AppError("Multiple upload is supported only for products", 400);
  }
  validateProductImageCount(files.length);

  const results = await Promise.allSettled(
    files.map((file) => uploadSingleFile(file, target))
  );

  const uploaded: UploadedFile[] = [];
  let firstError: unknown = null;

  for (const result of results) {
    if (result.status === "fulfilled") {
      uploaded.push(result.value);
    } else {
      if (!firstError) firstError = result.reason;
    }
  }

  if (firstError) {
    if (uploaded.length > 0) {
      await Promise.allSettled(
        uploaded.map((item) => deleteFile(item.publicId)),
      );
    }
    throw firstError;
  }

  return uploaded;
};
