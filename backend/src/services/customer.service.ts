import type { QueryFilter } from "mongoose";

import type { CustomerCategory } from "../constants/customerCategory";
import { CustomerModel, type Customer } from "../models/Customer.model";
import {
  createPaginationMeta,
  normalizePagination,
  type PaginationMeta,
} from "../utils/pagination";
import { AppError } from "../utils/appError";
import { deleteFile, uploadSingleFile } from "./cloudinary.service";

export interface CustomerListQuery {
  page: number;
  limit: number;
  search?: string;
  category?: CustomerCategory;
}

export interface CustomerSearchQuery {
  search?: string;
  page?: number;
  limit?: number;
}

export interface CustomerListResult {
  customers: Record<string, unknown>[];
  meta: PaginationMeta;
}

interface ProfileFiles {
  profilePic?: Express.Multer.File;
  document?: Express.Multer.File;
}

interface ProfileUpdate {
  name?: string;
  panOrGst?: string;
}

const safeCustomer = (
  customer: Record<string, unknown>,
): Record<string, unknown> => ({
  id: String(customer._id),
  name: customer.name,
  phone: customer.phone,
  email: customer.email,
  profilePic: customer.profilePic,
  document: customer.document,
  panOrGst: customer.panOrGst,
  category: customer.category,
  role: customer.role,
  isActive: customer.isActive,
  createdAt: customer.createdAt,
  updatedAt: customer.updatedAt,
});

const dropdownCustomer = (
  customer: Record<string, unknown>,
): Record<string, unknown> => ({
  id: String(customer._id),
  name: customer.name,
  phone: customer.phone,
  email: customer.email,
  category: customer.category,
});

const searchConditions = (search: string): QueryFilter<Customer>[] => {
  const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return ["name", "phone", "email", "panOrGst"].map((field) => ({
    [field]: { $regex: escaped, $options: "i" },
  }));
};

const isDuplicateKeyError = (error: unknown): boolean =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  error.code === 11000;

const cleanupFile = async (publicId?: string): Promise<void> => {
  if (!publicId) return;
  try {
    await deleteFile(publicId);
  } catch {
    console.warn("Customer Cloudinary cleanup could not be completed");
  }
};

export const listCustomers = async (
  query: CustomerListQuery,
): Promise<CustomerListResult> => {
  const page = Number(query.page);
  const limit = Number(query.limit);
  const filter: QueryFilter<Customer> = {};
  if (query.search) filter.$or = searchConditions(query.search);
  if (query.category) filter.category = query.category;

  const [customers, total] = await Promise.all([
    CustomerModel.find(filter)
      .select(
        "name phone email profilePic document panOrGst category role isActive createdAt updatedAt",
      )
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    CustomerModel.countDocuments(filter),
  ]);

  return {
    customers: customers.map((customer) =>
      safeCustomer(customer as unknown as Record<string, unknown>),
    ),
    meta: createPaginationMeta(page, limit, total),
  };
};

export const searchCustomers = async (
  query: CustomerSearchQuery,
): Promise<CustomerListResult> => {
  const { page, limit, skip } = normalizePagination(query, { page: 1, limit: 10, maxLimit: 50 });
  const filter: QueryFilter<Customer> = { isActive: true };
  if (query.search) filter.$or = searchConditions(query.search);
  const [customers, total] = await Promise.all([
    CustomerModel.find(filter)
      .select("name phone email category")
      .sort({ name: 1, _id: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    CustomerModel.countDocuments(filter),
  ]);
  return {
    customers: customers.map((customer) =>
      dropdownCustomer(customer as unknown as Record<string, unknown>),
    ),
    meta: createPaginationMeta(page, limit, total),
  };
};

export const getCustomerById = async (
  customerId: string,
): Promise<Record<string, unknown>> => {
  const customer = await CustomerModel.findById(customerId)
    .select(
      "name phone email profilePic document panOrGst category role isActive createdAt updatedAt",
    )
    .lean();
  if (!customer) throw new AppError("Customer not found", 404);
  return safeCustomer(customer as unknown as Record<string, unknown>);
};

export const updateCustomerCategory = async (
  customerId: string,
  category: CustomerCategory,
): Promise<Record<string, unknown>> => {
  const customer = await CustomerModel.findByIdAndUpdate(
    customerId,
    { $set: { category } },
    { returnDocument: "after", runValidators: true },
  )
    .select(
      "name phone email profilePic document panOrGst category role isActive createdAt updatedAt",
    )
    .lean();
  if (!customer) throw new AppError("Customer not found", 404);
  return safeCustomer(customer as unknown as Record<string, unknown>);
};

export const getMyProfile = (customerId: string) =>
  getCustomerById(customerId);

export const updateMyProfile = async (
  customerId: string,
  input: ProfileUpdate,
  files: ProfileFiles,
): Promise<Record<string, unknown>> => {
  if (Object.keys(input).length === 0 && !files.profilePic && !files.document) {
    throw new AppError("Provide profile fields or files to update", 400);
  }
  const customer = await CustomerModel.findById(customerId);
  if (!customer) throw new AppError("Customer not found", 404);

  const normalizedPanOrGst = input.panOrGst?.trim().toUpperCase();
  if (
    normalizedPanOrGst &&
    (await CustomerModel.exists({
      _id: { $ne: customer._id },
      panOrGst: normalizedPanOrGst,
    }))
  ) {
    throw new AppError("PAN/GST is already in use", 409);
  }

  const newFiles: { profilePic?: Awaited<ReturnType<typeof uploadSingleFile>>; document?: Awaited<ReturnType<typeof uploadSingleFile>> } = {};
  try {
    if (files.profilePic) {
      newFiles.profilePic = await uploadSingleFile(
        files.profilePic,
        "profilePicture",
      );
    }
    if (files.document) {
      newFiles.document = await uploadSingleFile(
        files.document,
        "customerDocument",
      );
    }
  } catch (error: unknown) {
    await Promise.allSettled([
      cleanupFile(newFiles.profilePic?.publicId),
      cleanupFile(newFiles.document?.publicId),
    ]);
    throw error;
  }

  const oldProfilePublicId = customer.profilePic?.publicId;
  const oldDocumentPublicId = customer.document?.publicId;
  try {
    if (input.name !== undefined) customer.name = input.name.trim();
    if (normalizedPanOrGst !== undefined) {
      customer.panOrGst = normalizedPanOrGst;
    }
    if (newFiles.profilePic) {
      customer.profilePic = {
        url: newFiles.profilePic.url,
        publicId: newFiles.profilePic.publicId,
      };
    }
    if (newFiles.document) {
      customer.document = {
        url: newFiles.document.url,
        publicId: newFiles.document.publicId,
        ...("originalName" in newFiles.document
          ? {
              originalName: newFiles.document.originalName,
              fileType: newFiles.document.fileType,
              size: newFiles.document.size,
            }
          : {}),
      };
    }
    await customer.save();
  } catch (error: unknown) {
    await Promise.allSettled([
      cleanupFile(newFiles.profilePic?.publicId),
      cleanupFile(newFiles.document?.publicId),
    ]);
    if (isDuplicateKeyError(error)) {
      throw new AppError("PAN/GST is already in use", 409);
    }
    throw error;
  }

  await Promise.allSettled([
    newFiles.profilePic ? cleanupFile(oldProfilePublicId) : Promise.resolve(),
    newFiles.document ? cleanupFile(oldDocumentPublicId) : Promise.resolve(),
  ]);
  return getCustomerById(customerId);
};
