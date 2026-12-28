export type CapitalIssuerScope = {
  organizationId: string;
  role: "branch_admin" | "foundation_admin";
  branchId: string;
  quoteId: string;
  issuerId: string;
};

export type CapitalIssuerLookup = CapitalIssuerScope & (
  | { status: "loading" }
  | { status: "unavailable" }
  | { status: "ready"; issuerName: string }
);

export type CapitalIssuerPresentation = {
  label: string;
  showRetry: boolean;
  ready: boolean;
};

export function presentCapitalIssuer(
  lookup: CapitalIssuerLookup | undefined,
  current: CapitalIssuerScope | undefined,
): CapitalIssuerPresentation {
  if (!current) return { label: "Issuer name unavailable", showRetry: false, ready: false };
  if (!lookup || lookup.organizationId !== current.organizationId
      || lookup.role !== current.role
      || lookup.branchId !== current.branchId
      || lookup.quoteId !== current.quoteId
      || lookup.issuerId.toLowerCase() !== current.issuerId.toLowerCase())
    return { label: "Loading legal issuer name", showRetry: false, ready: false };
  if (lookup.status === "loading") return { label: "Loading legal issuer name", showRetry: false, ready: false };
  if (lookup.status === "unavailable" || !lookup.issuerName.trim())
    return { label: "Issuer name unavailable", showRetry: true, ready: false };
  return { label: `Issuer · ${lookup.issuerName}`, showRetry: false, ready: true };
}
