import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const sourceDirectory = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(join(sourceDirectory, "release-admin-capital.tsx"), "utf8");

describe("Admin share redemption review accessibility", () => {
  it("distinguishes each quote row with its class code", () => {
    expect(source).toContain('accessibilityLabel={`Review ${quote.class_code} redemption quote`}');
  });

  it("does not display an organization identifier as the issuer name", () => {
    expect(source).not.toContain("Issuer · {selectedQuote.issuer_id}");
    expect(source).toContain("issuerPresentation.label");
    expect(source).toContain('accessibilityLabel="Retry legal issuer name"');
  });

  it("requires the exact issuer lookup before new quote, funding, or settlement actions", () => {
    expect(source).toContain("const canReviewQuote = issuerPresentation.ready");
    expect(source).toContain("const canSettle = issuerPresentation.ready");
    expect(source).toContain("const canRequestFunding = issuerPresentation.ready");
    expect(source).toContain("const canReviewFunding = issuerPresentation.ready");
    expect(source).toContain("retryOnly || !issuerPresentation.ready");
    expect(source).toContain("(!retryOnly && !issuerPresentation.ready)");
    expect(source).toContain('{retryOnly ? "Retry exact action" : "Confirm exact action"}');
  });
});
