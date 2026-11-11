import { describe, expect, it, vi } from "vitest";
import { pickPrivateDocument } from "./private-document";
const picker = vi.hoisted(() => vi.fn());
vi.mock("expo-document-picker", () => ({ getDocumentAsync: picker }));

describe("private document selection", () => {
  it("returns only bounded image bytes and skips cancellation", async () => {
    picker.mockResolvedValueOnce({ canceled: true, assets: null });
    expect(await pickPrivateDocument()).toBeNull();
    const file = new File([new Uint8Array([1, 2, 3])], "private-name.png", {
      type: "image/png",
    });
    picker.mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: "blob:local", mimeType: "image/png", size: 3, file }],
    });
    const selected = await pickPrivateDocument();
    expect(selected?.contentType).toBe("image/png");
    expect((selected?.body as Blob).size).toBe(3);
    expect(selected?.body).toBe(file);
  });
  it.each([
    { type: "application/pdf", size: 3 },
    { type: "image/png", size: 4194305 },
  ])(
    "rejects unsupported or oversized picker data before upload",
    async ({ type, size }) => {
      picker.mockResolvedValueOnce({
        canceled: false,
        assets: [
          {
            uri: "blob:local",
            mimeType: type,
            size,
            file: new File([], "private", { type }),
          },
        ],
      });
      await expect(pickPrivateDocument()).rejects.toThrow(
        "Choose a JPEG or PNG image up to 4 MiB.",
      );
    },
  );
});

const nativeCopy = vi.hoisted(() => ({
  deleted: false,
  buffer: new ArrayBuffer(3),
}));
vi.mock("expo-file-system", () => ({
  Paths: { cache: { uri: "file:///private/cache/" } },
  File: class {
    size = 3;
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
it("reads native bytes without unsupported React Native Blob construction and deletes the cache copy", async () => {
  nativeCopy.deleted = false;
  picker.mockResolvedValueOnce({
    canceled: false,
    assets: [
      {
        uri: "file:///private/cache/image.png",
        mimeType: "image/png",
        size: 3,
      },
    ],
  });
  vi.stubGlobal(
    "Blob",
    class {
      constructor() {
        throw new Error("Creating blobs from ArrayBuffer is not supported");
      }
    },
  );
  try {
    const image = await pickPrivateDocument();
    expect(image).toMatchObject({
      body: nativeCopy.buffer,
      contentType: "image/png",
    });
    expect(nativeCopy.deleted).toBe(true);
  } finally {
    vi.unstubAllGlobals();
  }
});
