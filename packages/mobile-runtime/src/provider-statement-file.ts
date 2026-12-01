import { ProviderStatementImportSchema } from "@undugu/api";
import type { ProviderStatementImport } from "@undugu/contracts";

const MAX_FILE_BYTES = 64 * 1024;

export function parseProviderStatementFile(raw: string): ProviderStatementImport {
  try {
    const payload: unknown = JSON.parse(raw);
    const parsed = ProviderStatementImportSchema.safeParse(payload);
    if (parsed.success) return parsed.data;
  } catch {
    // A statement can contain financial identifiers. Keep parse diagnostics private.
  }
  throw new Error("Choose a normalized JSON statement with a closed window and up to 128 lines.");
}

export async function pickProviderStatementFile(): Promise<ProviderStatementImport | null> {
  const { getDocumentAsync } = await import("expo-document-picker");
  const picked = await getDocumentAsync({
    type: "application/json",
    multiple: false,
    copyToCacheDirectory: true,
    base64: false,
  });
  if (picked.canceled) return null;
  const asset = picked.assets[0];
  if (!asset) throw new Error("Choose a JSON statement.");
  if (asset.file) {
    try {
      if (asset.file.size > MAX_FILE_BYTES) throw new Error("Choose a JSON statement up to 64 KiB.");
      return parseProviderStatementFile(await asset.file.text());
    } finally {
      if (asset.uri.startsWith("blob:")) URL.revokeObjectURL(asset.uri);
    }
  }
  const { File, Paths } = await import("expo-file-system");
  const cache = `${Paths.cache.uri.replace(/\/$/, "")}/`;
  if (!asset.uri.startsWith(cache) || asset.uri.includes("..") || /%2e/i.test(asset.uri) || asset.uri.includes("\\")) {
    throw new Error("The statement must be opened with the app’s document picker.");
  }
  const file = new File(asset.uri);
  try {
    if (!file.size || file.size > MAX_FILE_BYTES || (asset.size ?? 0) > MAX_FILE_BYTES) {
      throw new Error("Choose a JSON statement up to 64 KiB.");
    }
    return parseProviderStatementFile(await file.text());
  } finally {
    if (file.exists) file.delete();
  }
}
