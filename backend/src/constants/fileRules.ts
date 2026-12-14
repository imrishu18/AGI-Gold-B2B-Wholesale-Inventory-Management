const MEGABYTE = 1024 * 1024;

export const IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
] as const;

export const DOCUMENT_MIME_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/jpg",
  "image/png",
] as const;

export const FILE_SIZE_LIMITS = {
  BANNER_IMAGE: 2 * MEGABYTE,
  CATEGORY_IMAGE: 2 * MEGABYTE,
  PRODUCT_IMAGE: 2 * MEGABYTE,
  PROFILE_PICTURE: 2 * MEGABYTE,
  CUSTOMER_DOCUMENT: 5 * MEGABYTE,
  INVOICE: 5 * MEGABYTE,
} as const;
