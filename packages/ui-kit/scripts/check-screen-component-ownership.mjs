import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import process, { stderr, stdout } from "node:process";
import ts from "typescript";
import { fileURLToPath } from "node:url";

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const workspaceRoot = path.resolve(packageRoot, "../..");
const routeRoots = [
  path.join(workspaceRoot, "apps/admin/app"),
  path.join(workspaceRoot, "apps/client/app"),
];

async function routeFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map((entry) => {
      const entryPath = path.join(directory, entry.name);
      return entry.isDirectory()
        ? routeFiles(entryPath)
        : /\.tsx?$/.test(entry.name)
          ? [entryPath]
          : [];
    }),
  );
  return nested.flat();
}

function containsJsx(node) {
  let found = false;
  function visit(current) {
    if (ts.isJsxElement(current) || ts.isJsxSelfClosingElement(current) || ts.isJsxFragment(current)) {
      found = true;
      return;
    }
    ts.forEachChild(current, visit);
  }
  visit(node);
  return found;
}

const violations = [];
let routeFileCount = 0;

for (const root of routeRoots) {
  for (const file of await routeFiles(root)) {
    routeFileCount += 1;
    const source = await readFile(file, "utf8");
    const sourceFile = ts.createSourceFile(
      file,
      source,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.TSX,
    );

    function visit(node) {
      if (
        ts.isFunctionDeclaration(node) &&
        node.name &&
        !node.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.DefaultKeyword) &&
        node.body &&
        containsJsx(node.body)
      ) {
        violations.push({ file, node, name: node.name.text, sourceFile });
      }

      if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name)) {
        const name = node.name.text;
        if (
          /^[A-Z]/.test(name) &&
          node.initializer &&
          containsJsx(node.initializer)
        ) {
          violations.push({ file, node, name, sourceFile });
        }
      }
      ts.forEachChild(node, visit);
    }

    visit(sourceFile);
  }
}

if (violations.length) {
  stderr.write(
    violations
      .map(({ file, node, name, sourceFile }) => {
        const { line } = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
        return `${path.relative(workspaceRoot, file)}:${line + 1}: screen-local UI component "${name}"`;
      })
      .join("\n") + "\n",
  );
  process.exitCode = 1;
} else {
  stdout.write(
    `No screen-local UI component declarations across ${routeFileCount} Admin/Client route files.\n`,
  );
}
