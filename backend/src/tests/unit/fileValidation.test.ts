import { FILE_SIZE_LIMITS } from "../../constants/fileRules";
import type { UploadTarget } from "../../types/file.types";
import { validateFile, validateProductImageCount } from "../../utils/fileValidation";

const file = (mimetype: string, size: number): Express.Multer.File => ({
  mimetype,
  size,
} as Express.Multer.File);

describe("file validation", () => {
  it.each([
    "image/jpeg", "image/jpg", "image/png", "image/webp",
  ])("allows image type %s for image targets", (mimetype) => {
    for (const target of ["banner", "category", "product"] as UploadTarget[]) {
      expect(() => validateFile(file(mimetype, 1), target)).not.toThrow();
    }
  });

  it.each(["application/pdf", "image/jpeg", "image/jpg", "image/png"])(
    "allows document type %s",
    (mimetype) => {
      expect(() => validateFile(file(mimetype, 1), "customerDocument")).not.toThrow();
      expect(() => validateFile(file(mimetype, 1), "invoice")).not.toThrow();
    },
  );

  it("rejects invalid MIME types", () => {
    expect(() => validateFile(file("text/plain", 1), "invoice")).toThrow("Invalid file type");
    expect(() => validateFile(file("application/pdf", 1), "product")).toThrow("Invalid file type");
  });

  it.each([
    ["product", FILE_SIZE_LIMITS.PRODUCT_IMAGE],
    ["banner", FILE_SIZE_LIMITS.BANNER_IMAGE],
    ["category", FILE_SIZE_LIMITS.CATEGORY_IMAGE],
    ["profilePicture", FILE_SIZE_LIMITS.PROFILE_PICTURE],
    ["customerDocument", FILE_SIZE_LIMITS.CUSTOMER_DOCUMENT],
    ["invoice", FILE_SIZE_LIMITS.INVOICE],
  ] as const)("enforces %s size limit", (target, maximum) => {
    const mimetype = target === "customerDocument" || target === "invoice" ? "application/pdf" : "image/png";
    expect(() => validateFile(file(mimetype, maximum), target)).not.toThrow();
    expect(() => validateFile(file(mimetype, maximum + 1), target)).toThrow("size limit");
  });

  it("enforces product image count", () => {
    expect(() => validateProductImageCount(1)).not.toThrow();
    expect(() => validateProductImageCount(4)).not.toThrow();
    expect(() => validateProductImageCount(0)).toThrow("between 1 and 4");
    expect(() => validateProductImageCount(5)).toThrow("between 1 and 4");
  });
});

