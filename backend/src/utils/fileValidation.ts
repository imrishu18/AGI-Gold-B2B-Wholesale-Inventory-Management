import {
  DOCUMENT_MIME_TYPES,
  FILE_SIZE_LIMITS,
  IMAGE_MIME_TYPES,
} from "../constants/fileRules";
import {
  UPLOAD_TARGETS,
  type UploadRule,
  type UploadTarget,
} from "../types/file.types";
import { AppError } from "./appError";

const uploadRules: Record<UploadTarget, UploadRule> = {
  banner: {
    folder: "hardware-app/banners",
    maxSize: FILE_SIZE_LIMITS.BANNER_IMAGE,
    mimeTypes: IMAGE_MIME_TYPES,
    includeMetadata: false,
  },
  category: {
    folder: "hardware-app/categories",
    maxSize: FILE_SIZE_LIMITS.CATEGORY_IMAGE,
    mimeTypes: IMAGE_MIME_TYPES,
    includeMetadata: false,
  },
  product: {
    folder: "hardware-app/products",
    maxSize: FILE_SIZE_LIMITS.PRODUCT_IMAGE,
    mimeTypes: IMAGE_MIME_TYPES,
    includeMetadata: false,
  },
  profilePicture: {
    folder: "hardware-app/customers/profile-pictures",
    maxSize: FILE_SIZE_LIMITS.PROFILE_PICTURE,
    mimeTypes: IMAGE_MIME_TYPES,
    includeMetadata: false,
  },
  customerDocument: {
    folder: "hardware-app/customers/documents",
    maxSize: FILE_SIZE_LIMITS.CUSTOMER_DOCUMENT,
    mimeTypes: DOCUMENT_MIME_TYPES,
    includeMetadata: true,
  },
  invoice: {
    folder: "hardware-app/invoices",
    maxSize: FILE_SIZE_LIMITS.INVOICE,
    mimeTypes: DOCUMENT_MIME_TYPES,
    includeMetadata: true,
  },
};

export const isUploadTarget = (value: string): value is UploadTarget =>
  UPLOAD_TARGETS.includes(value as UploadTarget);

export const getUploadRule = (target: string): UploadRule => {
  if (!isUploadTarget(target)) {
    throw new AppError("Invalid upload target", 400);
  }
  return uploadRules[target];
};

export const validateFile = (
  file: Express.Multer.File,
  target: UploadTarget,
): void => {
  const rule = uploadRules[target];
  if (!rule.mimeTypes.includes(file.mimetype)) {
    throw new AppError(`Invalid file type for ${target}`, 400);
  }
  if (file.size > rule.maxSize) {
    throw new AppError(`File exceeds the size limit for ${target}`, 413);
  }
};

export const validateProductImageCount = (count: number): void => {
  if (!Number.isInteger(count) || count < 1 || count > 4) {
    throw new AppError("Product upload requires between 1 and 4 images", 400);
  }
};
