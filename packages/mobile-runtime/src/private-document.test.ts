import { describe, expect, it, vi } from "vitest";
import { pickKycDocument, pickPrivateDocument } from "./private-document";

const picker = vi.hoisted(() => vi.fn());
const imagePicker = vi.hoisted(() => ({
  requestCameraPermissionsAsync: vi.fn(),
  launchCameraAsync: vi.fn(),
  launchImageLibraryAsync: vi.fn(),
}));
vi.mock("expo-document-picker", () => ({ getDocumentAsync: picker }));
vi.mock("expo-image-picker", () => imagePicker);

const pngBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
const oversizedPng = new Uint8Array(4 * 1024 * 1024 + 1);
oversizedPng.set(pngBytes);
const pdfBytes = new Uint8Array([37, 80, 68, 70, 45, 49, 46, 55]);
const nativeCopy = vi.hoisted(() => ({ deleted: false, buffer: new ArrayBuffer(8) }));
vi.mock("expo-file-system", () => ({
  Paths: { cache: { uri: "file:///private/cache/" } },
  File: class {
    size = nativeCopy.buffer.byteLength;
    exists = true;
    async arrayBuffer() {
      return nativeCopy.buffer;
    }
    delete() {
      nativeCopy.deleted = true;
      this.exists = false;
    }
  },
}));

function bufferOf(bytes: Uint8Array) {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

describe("private document selection", () => {
  it("keeps factor-recovery selection image-only and skips cancellation", async () => {
    picker.mockResolvedValueOnce({ canceled: true, assets: null });
    expect(await pickPrivateDocument()).toBeNull();
    const file = new File([pngBytes], "private-name.png", { type: "image/png" });
    picker.mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: "blob:local", mimeType: "image/png", size: pngBytes.byteLength, file }],
    });
    const selected = await pickPrivateDocument();
    expect(selected?.contentType).toBe("image/png");
    expect((selected?.body as Blob).size).toBe(pngBytes.byteLength);
    expect(selected?.body).toBe(file);
  });

  it.each([
    { type: "application/pdf", bytes: pdfBytes, size: pdfBytes.byteLength },
    { type: "image/png", bytes: oversizedPng, size: oversizedPng.byteLength },
    { type: "image/png", bytes: new Uint8Array([1, 2, 3]), size: 3 },
  ])("rejects unsupported, oversized, or mislabeled recovery evidence", async ({ type, bytes, size }) => {
    picker.mockResolvedValueOnce({
      canceled: false,
      assets: [{
        uri: "blob:local",
        mimeType: type,
        size,
        file: new File([bytes], "private", { type }),
      }],
    });
    await expect(pickPrivateDocument()).rejects.toThrow(
      "Choose a JPEG or PNG image up to 4 MiB.",
    );
  });

  it("accepts a bounded PDF for KYC and deletes its copied cache file", async () => {
    nativeCopy.deleted = false;
    nativeCopy.buffer = bufferOf(pdfBytes);
    picker.mockResolvedValueOnce({
      canceled: false,
      assets: [{
        uri: "file:///private/cache/DocumentPicker/evidence.pdf",
        mimeType: "application/pdf",
        size: pdfBytes.byteLength,
      }],
    });
    const document = await pickKycDocument("file");
    expect(document).toMatchObject({ body: nativeCopy.buffer, contentType: "application/pdf" });
    expect(nativeCopy.deleted).toBe(true);
  });

  it("requires a PDF for a combined National ID document set", async () => {
    nativeCopy.deleted = false;
    nativeCopy.buffer = bufferOf(pngBytes);
    picker.mockResolvedValueOnce({
      canceled: false,
      assets: [{
        uri: "file:///private/cache/DocumentPicker/evidence.png",
        mimeType: "image/png",
        size: pngBytes.byteLength,
      }],
    });
    await expect(pickKycDocument("file", { pdfOnly: true })).rejects.toThrow(
      "Choose a PDF file for the combined National ID document.",
    );
    expect(nativeCopy.deleted).toBe(true);
  });

  it("accepts a camera image only after camera permission and removes its temporary copy", async () => {
    nativeCopy.deleted = false;
    nativeCopy.buffer = bufferOf(pngBytes);
    imagePicker.requestCameraPermissionsAsync.mockResolvedValueOnce({ granted: true });
    imagePicker.launchCameraAsync.mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: "file:///private/cache/ImagePicker/camera.png", mimeType: "image/png", fileSize: pngBytes.byteLength }],
    });
    const document = await pickKycDocument("camera");
    expect(document).toMatchObject({ body: nativeCopy.buffer, contentType: "image/png" });
    expect(imagePicker.launchCameraAsync).toHaveBeenCalledWith({ mediaTypes: ["images"], quality: 1 });
    expect(nativeCopy.deleted).toBe(true);
  });

  it("does not open camera when permission is denied", async () => {
    imagePicker.requestCameraPermissionsAsync.mockResolvedValueOnce({ granted: false });
    await expect(pickKycDocument("camera")).rejects.toThrow("Camera access is needed");
    expect(imagePicker.launchCameraAsync).not.toHaveBeenCalled();
  });
});
