import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { openApiPaths, type OpenApiOperations } from "./generated/openapi";
const schema = JSON.parse(
  readFileSync(new URL("../openapi.json", import.meta.url), "utf8"),
) as {
  paths: Record<string, Record<string, { responses: Record<string, unknown> }>>;
  components: {
    schemas: Record<
      string,
      { properties?: Record<string, unknown>; required?: string[] }
    >;
  };
};
describe("API-owned contracts", () => {
  it("contains FastAPI-owned refresh and excludes legacy namespaces", () => {
    expect(openApiPaths).toContain("/api/v1/auth/register");
    expect(openApiPaths).toContain("/api/v1/auth/refresh");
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
      openApiPaths.some((path) => /client\/member|wallets/.test(path)),
    ).toBe(false);
  });
  it("separates secret-free session views from required credential pairs", () => {
    const schemas = schema.components.schemas;
    const view = schemas.BusinessSessionView;
    const authenticated = schemas.AuthenticatedSessionResponse;
    const activation = schemas.BusinessSessionResponse;
    if (!view || !authenticated || !activation)
      throw new Error("Missing business session schema");
    const secrets = ["access_token", "refresh_token"];
    for (const field of secrets)
      expect(view.properties).not.toHaveProperty(field);
    for (const field of [
      ...secrets,
      "family_id",
      "refresh_expires_at",
      "refresh_absolute_expires_at",
    ]) {
      expect(authenticated.required).toContain(field);
      expect(activation.required).toContain(field);
    }
    expect(authenticated.properties).not.toHaveProperty("receipt_id");
    expect(activation.required).toContain("receipt_id");
  });
  it("keeps own-session metadata free of credentials and authority fields", () => {
    expect(openApiPaths).toContain("/api/v1/auth/sessions");
    expect(openApiPaths).toContain("/api/v1/auth/sessions/{session_id}/revoke");
    expect(openApiPaths).toContain("/api/v1/auth/sessions/logout-all");
    const metadata = schema.components.schemas.OwnSessionResponse;
    if (!metadata?.properties)
      throw new Error("Missing own-session metadata schema");
    for (const field of [
      "access_token",
      "refresh_token",
      "token_digest",
      "security_version",
      "factor_id",
      "user_id",
      "role",
      "capabilities",
      "organization_id",
      "membership_id",
      "assignment_id",
      "platform_grant_id",
    ])
      expect(metadata.properties).not.toHaveProperty(field);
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
