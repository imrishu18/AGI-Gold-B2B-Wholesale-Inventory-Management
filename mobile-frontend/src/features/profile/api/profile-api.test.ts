import type { ApiClient } from "@/shared/api";

import { buildCustomerProfileFormData, customerProfileQueryKeys, getCustomerProfile, updateCustomerProfile, type SelectedUploadFile } from "./profile-api";

type RequestConfig = { method?: string; url: string; signal?: AbortSignal; data?: unknown };
type ApiSuccess = { success: true; message: string; data: unknown };
type TestApiClient = ApiClient & {
  requestMock: jest.Mock<Promise<ApiSuccess>, [RequestConfig, { parse(value: unknown): unknown }]>;
  uploadMock: jest.Mock<Promise<ApiSuccess>, [RequestConfig, { parse(value: unknown): unknown }]>;
};

function customer(overrides: Record<string, unknown> = {}) {
  return {
    _id: "customer-1",
    name: "Shree Ram Hardware",
    phone: "9876543210",
    email: "customer@example.test",
    panOrGst: "ABCDE1234F",
    category: "C",
    role: "customer",
    isActive: true,
    profilePic: null,
    document: null,
    ...overrides,
  };
}

function createApiClient(payload = customer()): TestApiClient {
  const request: TestApiClient["requestMock"] = jest.fn(async (_config, schema) => ({ success: true as const, message: "ok", data: schema.parse({ customer: payload }) }));
  const upload: TestApiClient["uploadMock"] = jest.fn(async (_config, schema) => ({ success: true as const, message: "ok", data: schema.parse({ customer: payload }) }));
  return { raw: {} as ApiClient["raw"], request: request as unknown as ApiClient["request"], upload: upload as unknown as ApiClient["upload"], requestMock: request, uploadMock: upload };
}

function file(name: string, type: string): SelectedUploadFile {
  return { uri: `file:///${name}`, name, type, size: 1024 };
}

function formPartNames(formData: FormData): string[] {
  const candidate = formData as unknown as { _parts?: [string, unknown][]; entries?: () => IterableIterator<[string, unknown]> };
  if (candidate._parts) return candidate._parts.map(([name]) => name);
  if (candidate.entries) return Array.from(candidate.entries()).map(([name]) => name);
  return [];
}

function formPartValue(formData: FormData, name: string): unknown {
  const candidate = formData as unknown as { _parts?: [string, unknown][]; entries?: () => IterableIterator<[string, unknown]> };
  if (candidate._parts) return candidate._parts.find(([partName]) => partName === name)?.[1];
  if (candidate.entries) return Array.from(candidate.entries()).find(([partName]) => partName === name)?.[1];
  return undefined;
}

describe("profile API", () => {
  it("fetches the customer profile from the exact envelope and normalizes _id", async () => {
    const api = createApiClient(customer({ profilePic: { url: "https://example.test/profile.png", publicId: "hidden" }, document: { url: "https://example.test/doc.pdf", publicId: "hidden-doc", originalName: "gst.pdf", fileType: "application/pdf", size: 2048 } }));
    const signal = new AbortController().signal;

    const profile = await getCustomerProfile(api, signal);

    expect(api.requestMock.mock.calls[0]![0]).toMatchObject({ method: "GET", url: "/customers/me", signal });
    expect(profile).toMatchObject({ id: "customer-1", name: "Shree Ram Hardware", role: "customer", document: expect.objectContaining({ originalName: "gst.pdf" }) });
    expect(JSON.stringify(profile)).not.toContain("publicId");
  });

  it("rejects malformed critical profile data", async () => {
    const api = createApiClient(customer({ role: "salesperson" }));
    await expect(getCustomerProfile(api)).rejects.toThrow();
  });

  it("builds multipart data with only mobile-approved fields", async () => {
    const formData = buildCustomerProfileFormData({ name: "  New Shop  ", panOrGst: " 29abcde1234f1z5 ", profilePic: file("profile.jpg", "image/jpeg"), document: file("document.pdf", "application/pdf") });

    expect(formPartNames(formData)).toEqual(["name", "panOrGst", "profilePic", "document"]);
    expect(formPartValue(formData, "panOrGst")).toBe("29ABCDE1234F1Z5");
    expect(formPartNames(formData)).not.toEqual(expect.arrayContaining(["phone", "email", "category", "role", "status", "isActive", "id", "_id", "publicId"]));
  });

  it("supports name-only, image-only, document-only, and combined updates", async () => {
    const api = createApiClient();
    await updateCustomerProfile(api, { name: "New Name" });
    await updateCustomerProfile(api, { panOrGst: "NEWPAN1234F" });
    await updateCustomerProfile(api, { profilePic: file("profile.png", "image/png") });
    await updateCustomerProfile(api, { document: file("document.pdf", "application/pdf") });
    await updateCustomerProfile(api, { name: "Both", profilePic: file("profile.webp", "image/webp"), document: file("document.jpg", "image/jpeg") });

    expect(api.uploadMock).toHaveBeenCalledTimes(5);
    expect(api.uploadMock.mock.calls.every(([config]) => config.method === "PUT" && config.url === "/customers/me")).toBe(true);
  });

  it("provides customer-scoped profile query keys", () => {
    expect(customerProfileQueryKeys.detail("customer-a")).not.toEqual(customerProfileQueryKeys.detail("customer-b"));
  });
});
