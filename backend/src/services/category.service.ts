import { CategoryModel, type Category } from "../models/Category.model";
import { ProductModel } from "../models/Product.model";
import { AppError } from "../utils/appError";
import { deleteFile, uploadSingleFile } from "./cloudinary.service";

const escapeRegExp = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const duplicateNameQuery = (
  name: string,
  excludeId?: string,
): Record<string, unknown> => ({
  name: { $regex: `^${escapeRegExp(name)}$`, $options: "i" },
  isDeleted: false,
  ...(excludeId ? { _id: { $ne: excludeId } } : {}),
});

const isDuplicateKeyError = (error: unknown): boolean =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  error.code === 11000;

const cleanupCloudinaryFile = async (publicId: string): Promise<void> => {
  try {
    await deleteFile(publicId);
  } catch {
    console.warn("Category Cloudinary cleanup could not be completed");
  }
};

export const createCategory = async (
  name: string,
  file: Express.Multer.File,
): Promise<Category> => {
  const normalizedName = name.trim();
  if (await CategoryModel.exists(duplicateNameQuery(normalizedName))) {
    throw new AppError("Category name already exists", 409);
  }

  const uploaded = await uploadSingleFile(file, "category");
  try {
    return await CategoryModel.create({
      name: normalizedName,
      image: { url: uploaded.url, publicId: uploaded.publicId },
      isDeleted: false,
    });
  } catch (error: unknown) {
    await cleanupCloudinaryFile(uploaded.publicId);
    if (isDuplicateKeyError(error)) {
      throw new AppError("Category name already exists", 409);
    }
    throw error;
  }
};

export const getActiveCategories = async (): Promise<Category[]> =>
  CategoryModel.find({ isDeleted: false })
    .sort({ name: 1, createdAt: 1 })
    .collation({ locale: "en", strength: 2 })
    .lean();

export const updateCategory = async (
  categoryId: string,
  name?: string,
  file?: Express.Multer.File,
): Promise<Category> => {
  if (name === undefined && !file) {
    throw new AppError("Provide a category name or image to update", 400);
  }

  const category = await CategoryModel.findOne({
    _id: categoryId,
    isDeleted: false,
  });
  if (!category) {
    throw new AppError("Category not found", 404);
  }

  const normalizedName = name?.trim();
  if (
    normalizedName &&
    (await CategoryModel.exists(
      duplicateNameQuery(normalizedName, categoryId),
    ))
  ) {
    throw new AppError("Category name already exists", 409);
  }

  const oldPublicId = category.image.publicId;
  const uploaded = file ? await uploadSingleFile(file, "category") : undefined;
  try {
    if (normalizedName !== undefined) {
      category.name = normalizedName;
    }
    if (uploaded) {
      category.image = {
        url: uploaded.url,
        publicId: uploaded.publicId,
      };
    }
    await category.save();
  } catch (error: unknown) {
    if (uploaded) {
      await cleanupCloudinaryFile(uploaded.publicId);
    }
    if (isDuplicateKeyError(error)) {
      throw new AppError("Category name already exists", 409);
    }
    throw error;
  }

  if (uploaded) {
    await cleanupCloudinaryFile(oldPublicId);
  }
  return category;
};

export const deleteCategory = async (categoryId: string): Promise<void> => {
  const category = await CategoryModel.findOne({
    _id: categoryId,
    isDeleted: false,
  });
  if (!category) {
    throw new AppError("Category not found", 404);
  }

  const hasActiveProducts = await ProductModel.exists({
    categoryId: category._id,
    isDeleted: false,
  });
  if (hasActiveProducts) {
    throw new AppError(
      "Category with active products cannot be deleted.",
      409,
    );
  }

  category.isDeleted = true;
  await category.save();
  await cleanupCloudinaryFile(category.image.publicId);
};
