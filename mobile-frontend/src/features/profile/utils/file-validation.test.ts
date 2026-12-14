import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";

import { BUSINESS_DOCUMENT_MAX_BYTES, PROFILE_IMAGE_MAX_BYTES, pickBusinessDocument, pickProfilePicture, validateSelectedFile } from "./file-validation";

jest.mock("expo-image-picker", () => ({ launchImageLibraryAsync: jest.fn() }));
jest.mock("expo-document-picker", () => ({ getDocumentAsync: jest.fn() }));

const imagePicker = ImagePicker.launchImageLibraryAsync as jest.MockedFunction<typeof ImagePicker.launchImageLibraryAsync>;
const documentPicker = DocumentPicker.getDocumentAsync as jest.MockedFunction<typeof DocumentPicker.getDocumentAsync>;

describe("profile file validation", () => {
  afterEach(() => jest.clearAllMocks());

  it("accepts approved profile image MIME types and exact size limit", () => {
    expect(validateSelectedFile({ kind: "profilePic", uri: "file:///a.jpg", name: "a.jpg", mimeType: "image/jpeg", size: PROFILE_IMAGE_MAX_BYTES }).ok).toBe(true);
    expect(validateSelectedFile({ kind: "profilePic", uri: "file:///a.png", name: "a.png", mimeType: "image/png", size: 1 }).ok).toBe(true);
    expect(validateSelectedFile({ kind: "profilePic", uri: "file:///a.webp", name: "a.webp", mimeType: "image/webp", size: 1 }).ok).toBe(true);
  });

  it("rejects unsupported, conflicting, unverifiable, and oversized profile images", () => {
    expect(validateSelectedFile({ kind: "profilePic", uri: "file:///a.pdf", name: "a.pdf", mimeType: "application/pdf", size: 1 }).ok).toBe(false);
    expect(validateSelectedFile({ kind: "profilePic", uri: "file:///a.heic", name: "a.heic", mimeType: "image/heic", size: 1 }).ok).toBe(false);
    expect(validateSelectedFile({ kind: "profilePic", uri: "file:///a.png", name: "a.png", mimeType: "image/jpeg", size: 1 }).ok).toBe(false);
    expect(validateSelectedFile({ kind: "profilePic", uri: "file:///a", name: "a", mimeType: undefined, size: 1 }).ok).toBe(false);
    expect(validateSelectedFile({ kind: "profilePic", uri: "file:///a.jpg", name: "a.jpg", mimeType: "image/jpeg", size: PROFILE_IMAGE_MAX_BYTES + 1 }).ok).toBe(false);
  });

  it("accepts approved documents and exact size limit", () => {
    expect(validateSelectedFile({ kind: "document", uri: "file:///a.pdf", name: "a.pdf", mimeType: "application/pdf", size: BUSINESS_DOCUMENT_MAX_BYTES }).ok).toBe(true);
    expect(validateSelectedFile({ kind: "document", uri: "file:///a.jpg", name: "a.jpg", mimeType: "image/jpeg", size: 1 }).ok).toBe(true);
    expect(validateSelectedFile({ kind: "document", uri: "file:///a.png", name: "a.png", mimeType: "image/png", size: 1 }).ok).toBe(true);
  });

  it("rejects unsafe document selections", () => {
    expect(validateSelectedFile({ kind: "document", uri: "file:///a.webp", name: "a.webp", mimeType: "image/webp", size: 1 }).ok).toBe(false);
    expect(validateSelectedFile({ kind: "document", uri: "file:///a.pdf", name: "a.pdf", mimeType: "application/pdf", size: BUSINESS_DOCUMENT_MAX_BYTES + 1 }).ok).toBe(false);
    expect(validateSelectedFile({ kind: "document", uri: "file:///a.pdf", name: "a.pdf", mimeType: "application/pdf", size: undefined }).ok).toBe(false);
  });

  it("treats picker cancellation as a no-op and verifies document cache-copy options", async () => {
    imagePicker.mockResolvedValue({ canceled: true, assets: null });
    documentPicker.mockResolvedValue({ canceled: true, assets: null });

    await expect(pickProfilePicture()).resolves.toBeNull();
    await expect(pickBusinessDocument()).resolves.toBeNull();
    expect(documentPicker).toHaveBeenCalledWith(expect.objectContaining({ copyToCacheDirectory: true, multiple: false }));
  });

  it("allows replacement by returning the latest selected file", async () => {
    imagePicker.mockResolvedValueOnce({ canceled: false, assets: [{ uri: "file:///old.jpg", fileName: "old.jpg", mimeType: "image/jpeg", fileSize: 1, width: 100, height: 100 }] });
    imagePicker.mockResolvedValueOnce({ canceled: false, assets: [{ uri: "file:///new.png", fileName: "new.png", mimeType: "image/png", fileSize: 2, width: 100, height: 100 }] });

    const first = await pickProfilePicture();
    const second = await pickProfilePicture();

    expect(first?.ok && first.file.name).toBe("old.jpg");
    expect(second?.ok && second.file.name).toBe("new.png");
  });
});
