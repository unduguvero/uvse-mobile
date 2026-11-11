import type { PrivateImage } from "@undugu/api";
const maxBytes = 4 * 1024 * 1024;
export class PrivateDocumentError extends Error {}

const invalid = "Choose a JPEG or PNG image up to 4 MiB.";

function allowed(type: string | undefined, size: number | undefined) {
  return (
    (type === "image/jpeg" || type === "image/png") &&
    typeof size === "number" &&
    size > 0 &&
    size <= maxBytes
  );
}

/** Read a picker-owned image copy once; never retain its name or URI in state. */
async function readPrivateDocument(): Promise<PrivateImage | null> {
  const { getDocumentAsync } = await import("expo-document-picker");
  const result = await getDocumentAsync({
    type: ["image/jpeg", "image/png"],
    multiple: false,
    copyToCacheDirectory: true,
    base64: false,
  });
  if (result.canceled) return null;
  const asset = result.assets[0];
  if (!asset) throw new PrivateDocumentError(invalid);
  if (asset.file) {
    try {
      if (
        !allowed(
          asset.mimeType ?? asset.file.type,
          asset.size ?? asset.file.size,
        ) ||
        !allowed(asset.file.type, asset.file.size)
      )
        throw new PrivateDocumentError(invalid);
      const contentType = asset.file.type;
      if (contentType !== "image/png" && contentType !== "image/jpeg")
        throw new PrivateDocumentError(invalid);
      return { body: asset.file, contentType };
    } finally {
      if (asset.uri.startsWith("blob:")) URL.revokeObjectURL(asset.uri);
    }
  }
  const { File, Paths } = await import("expo-file-system");
  const cache = `${Paths.cache.uri.replace(/\/$/, "")}/`;
  // Only the app's explicit picker cache copy may be read or removed here.
  if (!asset.uri.startsWith(cache) || /\.\.|%2e/i.test(asset.uri))
    throw new PrivateDocumentError(invalid);
  const copy = new File(asset.uri);
  try {
    if (
      !allowed(asset.mimeType, asset.size ?? copy.size) ||
      !allowed(asset.mimeType, copy.size)
    )
      throw new PrivateDocumentError(invalid);
    const bytes = await copy.arrayBuffer();
    if (!allowed(asset.mimeType, bytes.byteLength))
      throw new PrivateDocumentError(invalid);
    const contentType = asset.mimeType;
    if (contentType !== "image/png" && contentType !== "image/jpeg")
      throw new PrivateDocumentError(invalid);
    // React Native supports raw ArrayBuffer request bodies; its Blob constructor
    // explicitly rejects ArrayBuffer parts. Keep these bounded bytes independent
    // of the picker cache copy, which is removed before the request starts.
    return { body: bytes, contentType };
  } finally {
    if (copy.exists) copy.delete();
  }
}

export async function pickPrivateDocument(): Promise<PrivateImage | null> {
  try {
    return await readPrivateDocument();
  } catch (failure) {
    if (failure instanceof PrivateDocumentError) throw failure;
    throw new PrivateDocumentError(
      "Unable to open the selected image. Please retry.",
    );
  }
}
