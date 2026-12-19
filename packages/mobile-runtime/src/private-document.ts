import type { PrivateImage, PrivateKycDocument } from "@undugu/api";

const maxImageBytes = 4 * 1024 * 1024;
const maxPdfBytes = 10 * 1024 * 1024;
const imageTypes = ["image/jpeg", "image/png"] as const;
const kycTypes = [...imageTypes, "application/pdf"] as const;

export class PrivateDocumentError extends Error {}

const recoveryInvalid = "Choose a JPEG or PNG image up to 4 MiB.";
const kycInvalid = "Choose a valid JPEG, PNG, or PDF up to its allowed size.";
const combinedIdInvalid = "Choose a PDF file for the combined National ID document.";

type MediaType = PrivateKycDocument["contentType"];
type KycImageSource = "camera" | "gallery";

function isMediaType(value: string | undefined): value is MediaType {
  return kycTypes.includes(value as MediaType);
}

function validSize(type: MediaType, size: number | undefined): size is number {
  return (
    typeof size === "number" &&
    size > 0 &&
    size <= (type === "application/pdf" ? maxPdfBytes : maxImageBytes)
  );
}

function hasValidSignature(type: MediaType, data: ArrayBuffer): boolean {
  const bytes = new Uint8Array(data);
  if (type === "image/png")
    return (
      bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    );
  if (type === "image/jpeg")
    return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  return (
    bytes.length >= 5 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  );
}

async function validateBlob(
  blob: Blob,
  declaredType: string | undefined,
  allowPdf: boolean,
): Promise<MediaType> {
  const type = declaredType ?? blob.type;
  if (!isMediaType(type) || (!allowPdf && type === "application/pdf"))
    throw new PrivateDocumentError(allowPdf ? kycInvalid : recoveryInvalid);
  if (declaredType && blob.type && declaredType !== blob.type)
    throw new PrivateDocumentError(allowPdf ? kycInvalid : recoveryInvalid);
  if (!validSize(type, blob.size))
    throw new PrivateDocumentError(allowPdf ? kycInvalid : recoveryInvalid);
  if (!hasValidSignature(type, await blob.slice(0, 8).arrayBuffer()))
    throw new PrivateDocumentError(allowPdf ? kycInvalid : recoveryInvalid);
  return type;
}

function safeCacheUri(uri: string, cache: string): boolean {
  return (
    uri.startsWith(cache) &&
    !uri.includes("..") &&
    !/%2e/i.test(uri) &&
    !uri.includes("\\")
  );
}

async function readNativeFile(
  uri: string,
  declaredType: string | undefined,
  reportedSize: number | undefined,
  allowPdf: boolean,
  ownedByPicker: boolean,
): Promise<PrivateKycDocument> {
  const { File, Paths } = await import("expo-file-system");
  const cache = `${Paths.cache.uri.replace(/\/$/, "")}/`;
  if (!safeCacheUri(uri, cache))
    throw new PrivateDocumentError(allowPdf ? kycInvalid : recoveryInvalid);
  const file = new File(uri);
  const ownImagePickerCopy = ownedByPicker && uri.includes("/ImagePicker/");
  try {
    if (!isMediaType(declaredType) || (!allowPdf && declaredType === "application/pdf"))
      throw new PrivateDocumentError(allowPdf ? kycInvalid : recoveryInvalid);
    const size = reportedSize ?? file.size;
    if (!validSize(declaredType, size) || !validSize(declaredType, file.size))
      throw new PrivateDocumentError(allowPdf ? kycInvalid : recoveryInvalid);
    const body = await file.arrayBuffer();
    if (
      !validSize(declaredType, body.byteLength) ||
      !hasValidSignature(declaredType, body)
    )
      throw new PrivateDocumentError(allowPdf ? kycInvalid : recoveryInvalid);
    return { body, contentType: declaredType };
  } finally {
    // DocumentPicker copies into the app cache; ImagePicker creates an app-owned
    // cache file. Other library URIs are rejected and never deleted.
    if ((ownedByPicker || ownImagePickerCopy) && file.exists) file.delete();
  }
}

async function readPickedFile(
  asset: {
    uri: string;
    mimeType?: string | null;
    size?: number | null;
    file?: Blob | null;
  },
  allowPdf: boolean,
  pickerCopy: boolean,
): Promise<PrivateKycDocument> {
  if (asset.file) {
    try {
      const contentType = await validateBlob(asset.file, asset.mimeType ?? undefined, allowPdf);
      return { body: asset.file, contentType };
    } finally {
      if (asset.uri.startsWith("blob:")) URL.revokeObjectURL(asset.uri);
    }
  }
  return readNativeFile(
    asset.uri,
    asset.mimeType ?? undefined,
    asset.size ?? undefined,
    allowPdf,
    pickerCopy,
  );
}

async function readDocumentPicker(
  allowPdf: boolean,
  pdfOnly = false,
): Promise<PrivateKycDocument | null> {
  const { getDocumentAsync } = await import("expo-document-picker");
  const result = await getDocumentAsync({
    type: pdfOnly ? ["application/pdf"] : allowPdf ? [...kycTypes] : [...imageTypes],
    multiple: false,
    copyToCacheDirectory: true,
    base64: false,
  });
  if (result.canceled) return null;
  const asset = result.assets[0];
  if (!asset) throw new PrivateDocumentError(allowPdf ? kycInvalid : recoveryInvalid);
  const document = await readPickedFile(asset, allowPdf, true);
  if (pdfOnly && document.contentType !== "application/pdf")
    throw new PrivateDocumentError(combinedIdInvalid);
  return document;
}

/** Factor-recovery evidence remains image-only. */
export async function pickPrivateDocument(): Promise<PrivateImage | null> {
  try {
    const document = await readDocumentPicker(false);
    if (!document) return null;
    if (document.contentType === "application/pdf")
      throw new PrivateDocumentError(recoveryInvalid);
    return { body: document.body, contentType: document.contentType };
  } catch (failure) {
    if (failure instanceof PrivateDocumentError) throw failure;
    throw new PrivateDocumentError("Unable to open the selected image. Please retry.");
  }
}

export async function pickCapitalEvidenceDocument(): Promise<PrivateKycDocument | null> {
  try {
    const document = await readDocumentPicker(true);
    if (document && (document.body instanceof ArrayBuffer ? document.body.byteLength : document.body.size) > maxImageBytes)
      throw new PrivateDocumentError("Choose a JPEG, PNG or PDF up to 4 MiB.");
    return document;
  } catch {
    throw new PrivateDocumentError("Choose a valid JPEG, PNG or PDF up to 4 MiB.");
  }
}

/** Pick private KYC image evidence from camera/gallery or select an image/PDF file. */
export async function pickKycDocument(
  source: KycImageSource | "file",
  options: { pdfOnly?: boolean } = {},
): Promise<PrivateKycDocument | null> {
  try {
    if (options.pdfOnly && source !== "file")
      throw new PrivateDocumentError(combinedIdInvalid);
    if (source === "file") return await readDocumentPicker(true, options.pdfOnly);
    const picker = await import("expo-image-picker");
    if (source === "camera") {
      const permission = await picker.requestCameraPermissionsAsync();
      if (!permission.granted)
        throw new PrivateDocumentError("Camera access is needed to take an identity photo.");
    }
    const result =
      source === "camera"
        ? await picker.launchCameraAsync({ mediaTypes: ["images"], quality: 1 })
        : await picker.launchImageLibraryAsync({
            mediaTypes: ["images"],
            quality: 1,
            allowsMultipleSelection: false,
          });
    if (result.canceled) return null;
    const asset = result.assets[0];
    if (!asset) throw new PrivateDocumentError(kycInvalid);
    return readPickedFile(
      { uri: asset.uri, mimeType: asset.mimeType, size: asset.fileSize },
      false,
      true,
    );
  } catch (failure) {
    if (failure instanceof PrivateDocumentError) throw failure;
    throw new PrivateDocumentError("Unable to open the selected document. Please retry.");
  }
}
