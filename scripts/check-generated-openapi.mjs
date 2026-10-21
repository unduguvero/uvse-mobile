import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const generatedTypesPath = "packages/contracts/src/generated/openapi.ts";
const existingTypes = readFileSync(generatedTypesPath, "utf8");

try {
  execFileSync("node", ["scripts/generate-openapi-types.mjs"], {
    stdio: "inherit",
  });
} catch (error) {
  writeFileSync(generatedTypesPath, existingTypes);
  throw error;
}

const generatedTypes = readFileSync(generatedTypesPath, "utf8");
if (generatedTypes !== existingTypes) {
  writeFileSync(generatedTypesPath, existingTypes);
  throw new Error(
    "Generated OpenAPI types are out of date. Run `pnpm contracts:generate`.",
  );
}
