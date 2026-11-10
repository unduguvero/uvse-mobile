import { beforeEach, expect, it, vi } from "vitest";
import {
  copySecurityMaterial,
  downloadRecoveryCodes,
} from "./security-material";

const native = vi.hoisted(() => ({
  clipboard: vi.fn(),
  picker: vi.fn(),
  contents: new Map<string, string>(),
  write: vi.fn(),
  remove: vi.fn(),
}));
vi.mock("expo-clipboard", () => ({ setStringAsync: native.clipboard }));
vi.mock("expo-file-system", () => ({
  Directory: { pickDirectoryAsync: native.picker },
}));
const codes = Array.from(
  { length: 10 },
  (_, index) => `recovery-code-${index}`,
);
function directory() {
  return {
    list: () => [...native.contents.keys()].map((name) => ({ name })),
    createFile(name: string, mime: string) {
      expect(mime).toBe("text/plain");
      if (native.contents.has(name)) throw new Error("Existing destination");
      native.contents.set(name, "");
      return {
        name,
        async write(value: string) {
          await native.write();
          native.contents.set(name, value);
        },
        delete() {
          native.remove();
          native.contents.delete(name);
        },
      };
    },
  };
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
beforeEach(() => {
  native.contents.clear();
  native.write.mockReset().mockResolvedValue(undefined);
  native.remove.mockReset();
  native.clipboard.mockReset().mockResolvedValue(true);
  native.picker.mockReset().mockResolvedValue(directory());
});
it("copies explicitly requested text with sensitive, device-only clipboard options", async () => {
  expect(await copySecurityMaterial("JBSWY3DPEHPK3PXP", () => true)).toBe(true);
  expect(native.clipboard).toHaveBeenCalledWith("JBSWY3DPEHPK3PXP", {
    android: { isSensitive: true },
    ios: { localOnly: true, expiresAt: expect.any(Date) },
  });
});
it("does not copy after the caller loses ownership and reports a refused clipboard write", async () => {
  expect(await copySecurityMaterial("secret", () => false)).toBe(false);
  expect(native.clipboard).not.toHaveBeenCalled();
  native.clipboard.mockResolvedValueOnce(false);
  await expect(copySecurityMaterial("secret", () => true)).rejects.toThrow(
    "Unable to copy",
  );
});
it("writes exactly ten recovery codes to user-selected codes.txt without a cache copy", async () => {
  expect(await downloadRecoveryCodes(codes, () => true)).toBe("saved");
  expect(native.contents).toEqual(
    new Map([["codes.txt", codes.join("\n") + "\n"]]),
  );
});
it.each(
  [
    [],
    codes.slice(1),
    [...codes.slice(1), "injected\nline"],
    codes.map(() => "duplicate-code"),
  ].map((invalid) => ({ invalid })),
)(
  "rejects incomplete or malformed recovery material before opening a picker",
  async ({ invalid }) => {
    await expect(downloadRecoveryCodes(invalid, () => true)).rejects.toThrow(
      "Recovery codes are unavailable",
    );
    expect(native.picker).not.toHaveBeenCalled();
  },
);
it.each(["ERR_PICKER_CANCELLED", "ERR_FILE_PICKING_CANCELLED"])(
  "does not create a file for %s",
  async (code) => {
    native.picker.mockRejectedValueOnce({ code });
    expect(await downloadRecoveryCodes(codes, () => true)).toBe("cancelled");
    expect(native.contents.size).toBe(0);
  },
);
it("does not create a file when the view unmounts while choosing a folder", async () => {
  const picked = deferred<ReturnType<typeof directory>>();
  native.picker.mockReturnValueOnce(picked.promise);
  let current = true;
  const request = downloadRecoveryCodes(codes, () => current);
  await vi.waitFor(() => expect(native.picker).toHaveBeenCalled());
  current = false;
  picked.resolve(directory());
  expect(await request).toBe("superseded");
  expect(native.contents.size).toBe(0);
});
it("never overwrites an existing codes.txt", async () => {
  native.contents.set("codes.txt", "previous-private-codes");
  await expect(downloadRecoveryCodes(codes, () => true)).rejects.toThrow(
    "already contains codes.txt",
  );
  expect(native.contents.get("codes.txt")).toBe("previous-private-codes");
  expect(native.write).not.toHaveBeenCalled();
});
it("removes only its newly created file after a partial write failure and redacts provider errors", async () => {
  native.write.mockImplementationOnce(async () => {
    native.contents.set("codes.txt", "partial-private-data");
    throw new Error("secret path and content");
  });
  await expect(downloadRecoveryCodes(codes, () => true)).rejects.toThrow(
    "Unable to save codes.txt",
  );
  expect(native.contents.size).toBe(0);
});
it("deletes a late completed export after losing ownership", async () => {
  const written = deferred<void>();
  native.write.mockReturnValueOnce(written.promise);
  let current = true;
  const request = downloadRecoveryCodes(codes, () => current);
  await vi.waitFor(() => expect(native.write).toHaveBeenCalled());
  current = false;
  written.resolve();
  expect(await request).toBe("superseded");
  expect(native.contents.size).toBe(0);
});
it("reports an incomplete cleanup instead of claiming failed export removed all bytes", async () => {
  native.write.mockRejectedValueOnce(new Error("private failure"));
  native.remove.mockImplementationOnce(() => {
    throw new Error("private uri");
  });
  await expect(downloadRecoveryCodes(codes, () => true)).rejects.toThrow(
    "could not be removed",
  );
  expect(native.contents.has("codes.txt")).toBe(true);
});
