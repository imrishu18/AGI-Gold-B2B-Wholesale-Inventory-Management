import { z } from "zod";

import type { ApiClient } from "@/shared/api";
import { homeQueryKeys } from "@/features/home";

const cloudinaryFileSchema = z
  .object({
    url: z.string(),
    originalName: z.string().optional(),
    fileType: z.string().optional(),
    size: z.number().nonnegative().optional(),
  })
  .passthrough()
  .nullable()
  .optional()
  .transform((file) => {
    if (!file) return null;
    return {
      url: file.url,
      originalName: file.originalName,
      fileType: file.fileType,
      size: file.size,
    };
  });

const customerSchema = z
  .object({
    id: z.string().optional(),
    _id: z.string().optional(),
    name: z.string(),
    phone: z.string(),
    email: z.string(),
    panOrGst: z.string().nullable().optional(),
    category: z.enum(["A", "B", "C"]).optional(),
    role: z.literal("customer"),
    isActive: z.boolean().optional(),
    profilePic: cloudinaryFileSchema,
    document: cloudinaryFileSchema,
    createdAt: z.union([z.string(), z.date()]).optional(),
    updatedAt: z.union([z.string(), z.date()]).optional(),
  })
  .passthrough()
  .transform((customer) => {
    const id = customer.id ?? customer._id;
    if (!id) throw new Error("Customer profile ID missing");
    return {
      id,
      name: customer.name,
      phone: customer.phone,
      email: customer.email,
      panOrGst: customer.panOrGst ?? null,
      category: customer.category,
      role: customer.role,
      isActive: customer.isActive,
      profilePic: customer.profilePic,
      document: customer.document,
      createdAt: customer.createdAt instanceof Date ? customer.createdAt.toISOString() : customer.createdAt,
      updatedAt: customer.updatedAt instanceof Date ? customer.updatedAt.toISOString() : customer.updatedAt,
    };
  });

const customerEnvelopeSchema = z.object({ customer: customerSchema });

export type CustomerProfile = z.infer<typeof customerSchema>;

export type ReactNativeUploadFile = {
  uri: string;
  name: string;
  type: string;
};

export type SelectedUploadFile = ReactNativeUploadFile & {
  size: number;
};

export type UpdateCustomerProfileInput = {
  name?: string;
  panOrGst?: string;
  profilePic?: SelectedUploadFile;
  document?: SelectedUploadFile;
};

export const customerProfileQueryKeys = {
  all: ["profile"] as const,
  customerRoot: (customerId: string) => ["profile", "customer", customerId] as const,
  detail: (customerId: string) => [...customerProfileQueryKeys.customerRoot(customerId), "detail"] as const,
};

export function updateRelatedProfileCaches(customer: CustomerProfile) {
  return [
    { queryKey: customerProfileQueryKeys.detail(customer.id), value: customer },
    {
      queryKey: homeQueryKeys.profile("customer", customer.id),
      value: {
        id: customer.id,
        name: customer.name,
        email: customer.email,
        phone: customer.phone,
        role: customer.role,
        isActive: customer.isActive,
        category: customer.category,
      },
    },
  ] as const;
}

export async function getCustomerProfile(apiClient: ApiClient, signal?: AbortSignal): Promise<CustomerProfile> {
  const response = await apiClient.request({ method: "GET", url: "/customers/me", signal }, customerEnvelopeSchema);
  return response.data.customer;
}

function appendUploadFile(formData: FormData, field: "profilePic" | "document", file: SelectedUploadFile) {
  formData.append(field, { uri: file.uri, name: file.name, type: file.type } as unknown as Blob);
}

export function buildCustomerProfileFormData(input: UpdateCustomerProfileInput): FormData {
  const formData = new FormData();
  const trimmedName = input.name?.trim();
  const trimmedPanOrGst = input.panOrGst?.trim();
  if (trimmedName) formData.append("name", trimmedName);
  if (trimmedPanOrGst) formData.append("panOrGst", trimmedPanOrGst.toUpperCase());
  if (input.profilePic) appendUploadFile(formData, "profilePic", input.profilePic);
  if (input.document) appendUploadFile(formData, "document", input.document);
  return formData;
}

export async function updateCustomerProfile(apiClient: ApiClient, input: UpdateCustomerProfileInput): Promise<CustomerProfile> {
  const response = await apiClient.upload(
    { method: "PUT", url: "/customers/me", data: buildCustomerProfileFormData(input) },
    customerEnvelopeSchema,
  );
  return response.data.customer;
}
