import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";

import type { SelectedUploadFile } from "../api/profile-api";

export const PROFILE_IMAGE_MAX_BYTES = 2 * 1024 * 1024;
export const BUSINESS_DOCUMENT_MAX_BYTES = 5 * 1024 * 1024;

const IMAGE_MIME_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp"] as const;
const DOCUMENT_MIME_TYPES = ["application/pdf", "image/jpeg", "image/jpg", "image/png"] as const;
const IMAGE_EXTENSIONS = ["jpg", "jpeg", "png", "webp"] as const;
const DOCUMENT_EXTENSIONS = ["pdf", "jpg", "jpeg", "png"] as const;

type FileKind = "profilePic" | "document";

type ValidationInput = {
  uri?: string | null;
  name?: string | null;
  mimeType?: string | null;
  size?: number | null;
  kind: FileKind;
};

export type FileValidationResult =
  | { ok: true; file: SelectedUploadFile }
  | { ok: false; message: string };

function extensionFor(name: string | null | undefined): string | null {
  const trimmed = name?.trim();
  if (!trimmed || !trimmed.includes(".")) return null;
  return trimmed.split(".").pop()?.toLowerCase() ?? null;
}

function fallbackName(kind: FileKind, extension: string): string {
  return `${kind === "profilePic" ? "profile-picture" : "business-document"}.${extension}`;
}

function isAllowedMime(kind: FileKind, mimeType: string): boolean {
  return kind === "profilePic"
    ? IMAGE_MIME_TYPES.includes(mimeType as (typeof IMAGE_MIME_TYPES)[number])
    : DOCUMENT_MIME_TYPES.includes(mimeType as (typeof DOCUMENT_MIME_TYPES)[number]);
}

function isAllowedExtension(kind: FileKind, extension: string): boolean {
  return kind === "profilePic"
    ? IMAGE_EXTENSIONS.includes(extension as (typeof IMAGE_EXTENSIONS)[number])
    : DOCUMENT_EXTENSIONS.includes(extension as (typeof DOCUMENT_EXTENSIONS)[number]);
}

function extensionMatchesMime(extension: string, mimeType: string): boolean {
  if (mimeType === "image/jpeg" || mimeType === "image/jpg") return extension === "jpg" || extension === "jpeg";
  if (mimeType === "image/png") return extension === "png";
  if (mimeType === "image/webp") return extension === "webp";
  if (mimeType === "application/pdf") return extension === "pdf";
  return false;
}

export function humanFileSize(size: number): string {
  if (size >= 1024 * 1024) return `${(size / (1024 * 1024)).toFixed(1)} MB`;
  if (size >= 1024) return `${Math.ceil(size / 1024)} KB`;
  return `${size} B`;
}

export function validateSelectedFile(input: ValidationInput): FileValidationResult {
  const uri = input.uri?.trim();
  if (!uri) return { ok: false, message: "Selected file is unavailable." };
  if (typeof input.size !== "number" || !Number.isFinite(input.size) || input.size < 0) {
    return { ok: false, message: "Selected file size could not be verified." };
  }

  const maxBytes = input.kind === "profilePic" ? PROFILE_IMAGE_MAX_BYTES : BUSINESS_DOCUMENT_MAX_BYTES;
  if (input.size > maxBytes) {
    return { ok: false, message: `Selected file must be ${humanFileSize(maxBytes)} or smaller.` };
  }

  const mimeType = input.mimeType?.trim().toLowerCase() ?? null;
  const extension = extensionFor(input.name);
  if (mimeType && !isAllowedMime(input.kind, mimeType)) {
    return { ok: false, message: "Selected file type is not supported." };
  }
  if (extension && !isAllowedExtension(input.kind, extension)) {
    return { ok: false, message: "Selected file extension is not supported." };
  }
  if (mimeType && extension && !extensionMatchesMime(extension, mimeType)) {
    return { ok: false, message: "Selected file type does not match its filename." };
  }
  if (!mimeType && !extension) {
    return { ok: false, message: "Selected file type could not be verified." };
  }

  const resolvedExtension = extension ?? (mimeType === "image/jpeg" ? "jpg" : mimeType?.split("/")[1]);
  if (!resolvedExtension) return { ok: false, message: "Selected file type could not be verified." };

  return {
    ok: true,
    file: {
      uri,
      name: input.name?.trim() || fallbackName(input.kind, resolvedExtension),
      type: mimeType ?? (input.kind === "profilePic" && resolvedExtension === "jpg" ? "image/jpeg" : `${input.kind === "document" && resolvedExtension === "pdf" ? "application" : "image"}/${resolvedExtension}`),
      size: input.size,
    },
  };
}

export async function pickProfilePicture(): Promise<FileValidationResult | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    allowsEditing: false,
    allowsMultipleSelection: false,
    base64: false,
    exif: false,
    mediaTypes: ["images"],
    quality: 1,
  });
  if (result.canceled) return null;
  const asset = result.assets?.[0];
  if (!asset) return { ok: false, message: "No image was selected." };
  return validateSelectedFile({
    kind: "profilePic",
    uri: asset.uri,
    name: asset.fileName,
    mimeType: asset.mimeType,
    size: asset.fileSize,
  });
}

export async function pickBusinessDocument(): Promise<FileValidationResult | null> {
  const result = await DocumentPicker.getDocumentAsync({
    copyToCacheDirectory: true,
    multiple: false,
    type: ["application/pdf", "image/jpeg", "image/jpg", "image/png"],
  });
  if (result.canceled) return null;
  const asset = result.assets?.[0];
  if (!asset) return { ok: false, message: "No document was selected." };
  return validateSelectedFile({
    kind: "document",
    uri: asset.uri,
    name: asset.name,
    mimeType: asset.mimeType,
    size: asset.size,
  });
}
