import type { RequestHandler } from "express";
import multer from "multer";

import type { UploadTarget } from "../types/file.types";
import { AppError } from "../utils/appError";
import {
  getUploadRule,
  isUploadTarget,
  validateFile,
} from "../utils/fileValidation";

const storage = multer.memoryStorage();

const normalizeUploadError = (error: unknown): Error => {
  if (error instanceof AppError) {
    return error;
  }
  if (error instanceof multer.MulterError) {
    if (error.code === "LIMIT_FILE_SIZE") {
      return new AppError("Uploaded file exceeds the allowed size", 413);
    }
    if (error.code === "LIMIT_FILE_COUNT") {
      return new AppError("Too many files uploaded", 400);
    }
    return new AppError(`Upload rejected: ${error.code}`, 400);
  }
  return error instanceof Error
    ? error
    : new AppError("File upload failed", 400);
};

const createUploader = (target: UploadTarget): multer.Multer => {
  const rule = getUploadRule(target);
  return multer({
    storage,
    limits: { fileSize: rule.maxSize },
    fileFilter: (_req, file, callback) => {
      try {
        validateFile(file, target);
        callback(null, true);
      } catch (error: unknown) {
        callback(normalizeUploadError(error));
      }
    },
  });
};

export const uploadSingleFor = (target: UploadTarget): RequestHandler => {
  return (req, res, next) => {
    createUploader(target).single("file")(req, res, (error: unknown) => {
      next(error ? normalizeUploadError(error) : undefined);
    });
  };
};

export const uploadCustomerProfile: RequestHandler = (req, res, next) => {
  const uploader = multer({
    storage,
    limits: {
      fileSize: getUploadRule("customerDocument").maxSize,
      files: 2,
    },
    fileFilter: (_req, file, callback) => {
      const target =
        file.fieldname === "profilePic"
          ? "profilePicture"
          : file.fieldname === "document"
            ? "customerDocument"
            : undefined;
      if (!target) {
        callback(new AppError("Unexpected customer profile file field", 400));
        return;
      }
      try {
        validateFile(file, target);
        callback(null, true);
      } catch (error: unknown) {
        callback(normalizeUploadError(error));
      }
    },
  }).fields([
    { name: "profilePic", maxCount: 1 },
    { name: "document", maxCount: 1 },
  ]);

  uploader(req, res, (error: unknown) => {
    if (error) {
      next(normalizeUploadError(error));
      return;
    }
    try {
      const files = !req.files || Array.isArray(req.files) ? {} : req.files;
      if (files.profilePic?.[0]) {
        validateFile(files.profilePic[0], "profilePicture");
      }
      if (files.document?.[0]) {
        validateFile(files.document[0], "customerDocument");
      }
      next();
    } catch (validationError: unknown) {
      next(normalizeUploadError(validationError));
    }
  });
};

export const uploadSingle: RequestHandler = (req, res, next) => {
  const targetValue = req.params.target;
  const target = Array.isArray(targetValue) ? targetValue[0] : targetValue;
  if (!target || !isUploadTarget(target)) {
    next(new AppError("Invalid upload target", 400));
    return;
  }
  createUploader(target).single("file")(req, res, (error: unknown) => {
    next(error ? normalizeUploadError(error) : undefined);
  });
};

export const uploadMultipleFor = (
  target: UploadTarget,
  maxFiles: number,
): RequestHandler => {
  return (req, res, next) => {
    createUploader(target).array("files", maxFiles)(req, res, (error: unknown) => {
      next(error ? normalizeUploadError(error) : undefined);
    });
  };
};

export const uploadMultipleProducts: RequestHandler = (req, res, next) => {
  const targetValue = req.params.target;
  const target = Array.isArray(targetValue) ? targetValue[0] : targetValue;
  if (target !== "product") {
    next(new AppError("Multiple upload is supported only for products", 400));
    return;
  }
  createUploader("product").array("files", 4)(req, res, (error: unknown) => {
    next(error ? normalizeUploadError(error) : undefined);
  });
};
