import { setStringAsync } from "expo-clipboard";
import { Directory } from "expo-file-system";

/** Explicit, short-lived handoff of one-time material to a user-selected destination. */
export class SecurityMaterialError extends Error {}

export function recoveryCodesText(codes: readonly string[]): string {
  if (
    codes.length !== 10 ||
    new Set(codes).size !== 10 ||
    !Array.from(codes).every(
      (code) =>
        typeof code === "string" && code.length > 0 && !/[\r\n]/.test(code),
    )
  )
    throw new SecurityMaterialError(
      "Recovery codes are unavailable. Generate a new bundle.",
    );
  return codes.join("\n") + "\n";
}

export async function copySecurityMaterial(
  text: string,
  isCurrent: () => boolean,
): Promise<boolean> {
  try {
    if (!isCurrent()) return false;
    const copied = await setStringAsync(text, {
      android: { isSensitive: true },
      ios: { localOnly: true, expiresAt: new Date(Date.now() + 60_000) },
    });
    if (!copied)
      throw new SecurityMaterialError("Unable to copy. Please retry.");
    return isCurrent();
  } catch {
    throw new SecurityMaterialError("Unable to copy. Please retry.");
  }
}

function pickerWasCancelled(failure: unknown): boolean {
  return (
    failure !== null &&
    typeof failure === "object" &&
    "code" in failure &&
    (failure.code === "ERR_PICKER_CANCELLED" ||
      failure.code === "ERR_FILE_PICKING_CANCELLED")
  );
}

export async function downloadRecoveryCodes(
  codes: readonly string[],
  isCurrent: () => boolean,
): Promise<"saved" | "cancelled" | "superseded"> {
  const text = recoveryCodesText(codes);
  let destination: {
    write(value: string): Promise<void>;
    delete(): void;
  } | null = null;
  let complete = false;
  function removeIncompleteFile() {
    if (!destination || complete) return;
    try {
      destination.delete();
      destination = null;
    } catch {
      throw new SecurityMaterialError(
        "The incomplete codes.txt file could not be removed. Delete it from the chosen folder before retrying.",
      );
    }
  }
  try {
    if (!isCurrent()) return "superseded";
    const directory = await Directory.pickDirectoryAsync();
    if (!isCurrent()) return "superseded";
    if (directory.list().some((item) => item.name === "codes.txt"))
      throw new SecurityMaterialError(
        "This folder already contains codes.txt. Choose another folder.",
      );
    // createFile creates a new child; no existing user file is opened or overwritten.
    destination = directory.createFile("codes.txt", "text/plain");
    await destination.write(text);
    if (!isCurrent()) {
      removeIncompleteFile();
      return "superseded";
    }
    complete = true;
    return "saved";
  } catch (failure) {
    removeIncompleteFile();
    if (pickerWasCancelled(failure)) return "cancelled";
    if (failure instanceof SecurityMaterialError) throw failure;
    throw new SecurityMaterialError(
      "Unable to save codes.txt. Choose a writable folder and retry.",
    );
  }
}
