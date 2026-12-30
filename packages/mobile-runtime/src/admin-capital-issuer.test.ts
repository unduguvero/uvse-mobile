import { describe, expect, it } from "vitest";
import { presentCapitalIssuer, type CapitalIssuerLookup, type CapitalIssuerScope } from "./admin-capital-issuer";

const scope: CapitalIssuerScope = {
  organizationId: "foundation-1",
  role: "foundation_admin",
  branchId: "branch-1",
  quoteId: "quote-1",
  issuerId: "issuer-1",
};

const ready: CapitalIssuerLookup = {
  ...scope,
  status: "ready",
  issuerName: "Undugu Vero Foundation",
};

describe("Admin redemption legal issuer field", () => {
  it("shows only a name bound to the current quote and Admin scope", () => {
    expect(presentCapitalIssuer(ready, scope)).toEqual({
      label: "Issuer · Undugu Vero Foundation",
      showRetry: false,
      ready: true,
    });

    for (const changed of [
      { ...scope, quoteId: "quote-2" },
      { ...scope, branchId: "branch-2" },
      { ...scope, organizationId: "foundation-2" },
      { ...scope, role: "branch_admin" as const },
      { ...scope, issuerId: "issuer-2" },
    ]) {
      expect(presentCapitalIssuer(ready, changed)).toEqual({
        label: "Loading legal issuer name",
        showRetry: false,
        ready: false,
      });
    }
  });

  it("shows a plain unavailable field with retry after a failed or empty result", () => {
    expect(presentCapitalIssuer({ ...scope, status: "unavailable" }, scope)).toEqual({
      label: "Issuer name unavailable",
      showRetry: true,
      ready: false,
    });
    expect(presentCapitalIssuer({ ...ready, issuerName: "  " }, scope)).toEqual({
      label: "Issuer name unavailable",
      showRetry: true,
      ready: false,
    });
  });

  it("does not render an old name before the first quote-specific result arrives", () => {
    expect(presentCapitalIssuer(undefined, scope)).toEqual({
      label: "Loading legal issuer name",
      showRetry: false,
      ready: false,
    });
    expect(presentCapitalIssuer({ ...scope, status: "loading" }, scope)).toEqual({
      label: "Loading legal issuer name",
      showRetry: false,
      ready: false,
    });
  });
});
