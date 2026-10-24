import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import process, { stderr, stdout } from "node:process";
import { fileURLToPath } from "node:url";

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceRoot = path.join(packageRoot, "src");
const inventoryPath = path.join(packageRoot, "COMPONENT_INVENTORY.md");

async function sourceFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map((entry) => {
      const entryPath = path.join(directory, entry.name);
      return entry.isDirectory()
        ? sourceFiles(entryPath)
        : /\.(ts|tsx)$/.test(entry.name)
          ? [entryPath]
          : [];
    }),
  );
  return nested.flat();
}

const declarations = new Set();
for (const file of await sourceFiles(sourceRoot)) {
  const contents = await readFile(file, "utf8");
  for (const match of contents.matchAll(/export\s+(?:function|type|interface|const|class)\s+([A-Za-z_$][\w$]*)/g)) {
    declarations.add(match[1]);
  }
}

const inventory = await readFile(inventoryPath, "utf8");
const documented = new Set(
  [...inventory.matchAll(/^\|\s+`([A-Za-z_$][\w$]*)`\s+\|/gm)].map((match) => match[1]),
);
const missing = [...declarations].filter((name) => !documented.has(name));
const stale = [...documented].filter((name) => !declarations.has(name));

if (missing.length || stale.length) {
  stderr.write(
    [
      missing.length ? `Missing from inventory: ${missing.join(", ")}` : "",
      stale.length ? `No longer exported: ${stale.join(", ")}` : "",
    ]
      .filter(Boolean)
      .join("\n") + "\n",
  );
  process.exitCode = 1;
} else {
  stdout.write(`Inventory covers all ${declarations.size} public declarations.\n`);
}
