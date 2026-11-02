import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { openApiPaths, type OpenApiOperations } from "./generated/openapi";
const schema = JSON.parse(
  readFileSync(new URL("../openapi.json", import.meta.url), "utf8"),
) as {
  paths: Record<string, Record<string, { responses: Record<string, unknown> }>>;
};
describe("API-owned contracts", () => {
  it("contains only FastAPI-owned v1 endpoints and no old login or refresh", () => {
    expect(openApiPaths).toContain("/api/v1/auth/register");
    expect(openApiPaths).toContain("/api/v1/onboarding/{audience}/state");
    expect(
      openApiPaths.every(
        (path) =>
          path.startsWith("/api/v1/") ||
          path === "/health/live" ||
          path === "/health/ready",
      ),
    ).toBe(true);
    expect(
      openApiPaths.some((path) => /refresh|client\/member|wallets/.test(path)),
    ).toBe(false);
  });
  it("generates every response status declared by the authoritative schema", () => {
    const generated = readFileSync(
      new URL("./generated/openapi.ts", import.meta.url),
      "utf8",
    );
    for (const path of Object.values(schema.paths))
      for (const operation of Object.values(path)) {
        for (const status of Object.keys(operation.responses ?? {}))
          expect(generated).toContain(`"${status}":`);
      }
    type Conflict =
      OpenApiOperations["/api/v1/auth/register"]["post"]["responses"]["409"];
    const conflict: Conflict = {
      error: {
        code: "legal_stale",
        message: "Review current documents",
        request_id: "request",
      },
    };
    expect(conflict.error.code).toBe("legal_stale");
  });
});
