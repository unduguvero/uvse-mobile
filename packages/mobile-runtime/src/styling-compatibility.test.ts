import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    if (!/\.(ts|tsx)$/.test(entry.name) || /\.test\.(ts|tsx)$/.test(entry.name)) {
      return [];
    }
    return [path];
  });
}

it("keeps deprecated React Native ImageBackground out of mobile source", () => {
  const sourceDirectory = dirname(fileURLToPath(import.meta.url));
  const deprecatedUsage = sourceFiles(sourceDirectory).filter((path) =>
    /\bImageBackground\b/.test(readFileSync(path, "utf8")),
  );

  expect(deprecatedUsage).toEqual([]);
});
