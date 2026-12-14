export const UPLOAD_TARGETS = [
  "banner",
  "category",
  "product",
  "profilePicture",
  "customerDocument",
  "invoice",
] as const;

export type UploadTarget = (typeof UPLOAD_TARGETS)[number];

export interface CloudinaryImage {
  url: string;
  publicId: string;
}

export interface CloudinaryDocument extends CloudinaryImage {
  originalName: string;
  fileType: string;
  size: number;
}

export type UploadedFile = CloudinaryImage | CloudinaryDocument;

export interface UploadRule {
  folder: string;
  maxSize: number;
  mimeTypes: readonly string[];
  includeMetadata: boolean;
}
