import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import type {
  AdminCommunityResponse,
  CapitalRedemptionIssuerView,
  CommunityOrganizationView,
  RedemptionQuoteView,
} from "@undugu/contracts";
import type { CapitalRedemptionFunding } from "../../../packages/api/src/release-admin-capital";
import { MobileAppearanceProvider } from "../../../packages/mobile-runtime/src/appearance";
import { ReleaseAdminCapital } from "../../../packages/mobile-runtime/src/release-admin-capital";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const mockSession = { current: undefined as unknown };

jest.mock("../../../packages/mobile-runtime/src/session", () => ({
  useMobileSession: () => mockSession.current,
}));

const branchId = "00000000-0000-4000-8000-000000000001";
const foundationId = "00000000-0000-4000-8000-000000000002";
const quoteId = "00000000-0000-4000-8000-000000000003";
const purchaseId = "00000000-0000-4000-8000-000000000004";
const quoteDigest = "a".repeat(64);
const fundingDigest = "b".repeat(64);
const evidenceId = "00000000-0000-4000-8000-000000000006";
const evidenceDigest = "c".repeat(64);
const issuerName = "North Branch Cooperative";

const branch: CommunityOrganizationView = {
  id: branchId,
  kind: "branch",
  name: "North Branch",
  parent_id: foundationId,
  state: "active",
  version: 1,
  contact_name: null,
  contact_email: null,
  contact_phone: null,
  contact_public: false,
};

const foundation: CommunityOrganizationView = {
  ...branch,
  id: foundationId,
  kind: "foundation",
  name: "North Foundation",
  parent_id: null,
};

const quote = (state: RedemptionQuoteView["state"] = "branch_review"): RedemptionQuoteView => ({
  quote_id: quoteId,
  issuer_id: branchId,
  custody_branch_id: branchId,
  issuer_terms_id: "00000000-0000-4000-8000-000000000005",
  class_code: "ordinary",
  units: 1,
  price_minor: "50000",
  gross_minor: "50000",
  deductions_minor: "0",
  net_minor: "50000",
  currency: "KES",
  opened_at: "2026-12-15T10:00:00Z",
  expires_at: "2026-12-16T10:00:00Z",
  quote_sha256: quoteDigest,
  state,
  lots: [{ purchase_id: purchaseId, units: 1 }],
});

const funding = (state: CapitalRedemptionFunding["state"] = "approved"): CapitalRedemptionFunding => ({
  quote_id: quoteId,
  request_sha256: fundingDigest,
  currency: "KES",
  amount_minor: "50000",
  reserve_floor_minor: "500000",
  expires_at: "2026-12-16T10:00:00Z",
  state,
  funding_batch_id: null,
  settlement_batch_id: null,
});

function communityFor(role: "branch_admin" | "foundation_admin"): AdminCommunityResponse {
  return {
    role,
    scope: role === "branch_admin" ? branch : foundation,
    organizations: [branch],
    next_cursor: null,
  };
}

function sessionFor({
  role = "branch_admin",
  audience = "admin",
  community = communityFor(role),
  page = { items: [quote()], next_after: null },
  fundingStatus,
  reviewResult = quote("foundation_review"),
  settlementResult = funding("settled"),
  evidenceAvailable = false,
}: {
  role?: "branch_admin" | "foundation_admin";
  audience?: "admin" | "client";
  community?: AdminCommunityResponse;
  page?: { items: RedemptionQuoteView[]; next_after: string | null };
  fundingStatus?: CapitalRedemptionFunding;
  reviewResult?: RedemptionQuoteView;
  settlementResult?: CapitalRedemptionFunding;
  evidenceAvailable?: boolean;
} = {}) {
  const readAdminCommunity = jest.fn(async () => community);
  const listRedemptions = jest.fn(async () => page);
  const readRedemptionIssuer = jest.fn(async () => ({ issuer_id: branchId, issuer_name: issuerName }));
  const readFunding = jest.fn(async () => fundingStatus ?? funding());
  const reviewRedemption = jest.fn(async () => reviewResult);
  const settleFunding = jest.fn(async () => settlementResult);
  const reviewRedemptionFunding = jest.fn(async () => funding());
  const proveBusinessTotp = jest.fn(async (): Promise<{ verified: boolean } | undefined> => ({ verified: true }));
  const listEvidence = jest.fn(async () => ({
    items: evidenceAvailable ? [{
      evidence_id: evidenceId,
      evidence_sha256: evidenceDigest,
      issuer_terms_id: quote().issuer_terms_id,
      purpose: "redemption_funding",
      media_type: "image/png",
      byte_size: 1,
      uploaded_at: "2026-12-15T08:00:00Z",
      page_count: null,
    }] : [],
    next_after: null,
  }));
  const openEvidence = jest.fn(async () => ({ mediaType: "image/png", data: Uint8Array.of(88).buffer }));
  const releaseAdminCapital = {
    listRedemptions, readRedemptionIssuer, readFunding, reviewRedemption, settleFunding, reviewRedemptionFunding,
  };
  mockSession.current = {
    audience,
    state: {
      kind: "business",
      audience,
      session: {
        session_id: "00000000-0000-4000-8000-000000000010",
        user_id: "00000000-0000-4000-8000-000000000011",
        audience,
        purpose: "business",
        expires_at: "2099-01-01T00:00:00Z",
        role,
        organization_id: role === "branch_admin" ? branchId : foundationId,
        organization_name: role === "branch_admin" ? branch.name : foundation.name,
        membership_id: null,
        assignment_id: "00000000-0000-4000-8000-000000000012",
        platform_grant_id: null,
        capabilities: [],
      },
    },
    services: {
      community: { readAdminCommunity },
      releaseAdminCapital,
      capitalEvidence: { list: listEvidence, open: openEvidence },
    },
    proveBusinessTotp,
  };
  return { readAdminCommunity, listRedemptions, readRedemptionIssuer, readFunding, reviewRedemption, settleFunding,
    reviewRedemptionFunding, proveBusinessTotp, listEvidence, openEvidence };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((complete) => { resolve = complete; });
  return { promise, resolve };
}

async function openQueue() {
  const screen = await render(
    <MobileAppearanceProvider>
      <ReleaseAdminCapital format={(minor) => `KES ${Number(minor) / 100}`} />
    </MobileAppearanceProvider>,
  );
  await fireEvent.press(screen.getByRole("button", { name: "Open scoped review queue" }));
  return screen;
}

describe("Admin share capital review", () => {
  it("reviews the exact quote with independent Branch scope, TOTP and idempotency", async () => {
    const api = sessionFor();
    const screen = await openQueue();

    await waitFor(() => expect(api.listRedemptions).toHaveBeenCalledWith(branchId, undefined, 25, expect.any(AbortSignal)));
    await fireEvent.press(screen.getByRole("button", { name: "Review ordinary redemption quote" }));
    await waitFor(() => expect(screen.getByText(`Issuer · ${issuerName}`)).toBeTruthy());
    expect(screen.getByText(`Quote SHA-256 · ${quoteDigest}`)).toBeTruthy();
    expect(screen.getByText("1 fully paid purchase lot(s) are bound to this quote.")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Review and approve exact quote" }));
    await fireEvent.press(screen.getByLabelText("Confirm this exact quote is based on unencumbered share lots"));
    await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "123456");
    await fireEvent.press(screen.getByRole("button", { name: "Confirm exact action" }));

    await waitFor(() => expect(api.reviewRedemption).toHaveBeenCalledWith(
      branchId,
      quoteId,
      "branch",
      { quote_sha256: quoteDigest, decision: "approved", confirm_unencumbered: true },
      expect.any(String),
    ));
    expect(api.proveBusinessTotp).toHaveBeenCalledWith("123456");
    expect(screen.getByText("Awaiting Foundation review")).toBeTruthy();
  });

  it("lets a Foundation select an API-returned Branch and settle only already approved funding", async () => {
    const api = sessionFor({
      role: "foundation_admin",
      community: communityFor("foundation_admin"),
      page: { items: [quote("funding_pending")], next_after: null },
      fundingStatus: funding("approved"),
    });
    const screen = await openQueue();

    await waitFor(() => expect(api.readAdminCommunity).toHaveBeenCalledWith(undefined, 100, undefined, "branch"));
    await fireEvent.press(screen.getByRole("button", { name: "North Branch" }));
    await waitFor(() => expect(api.listRedemptions).toHaveBeenCalledWith(branchId, undefined, 25, expect.any(AbortSignal)));
    await fireEvent.press(screen.getByRole("button", { name: "Review ordinary redemption quote" }));
    await waitFor(() => expect(screen.getByText(`Issuer · ${issuerName}`)).toBeTruthy());
    await waitFor(() => expect(api.readFunding).toHaveBeenCalledWith(branchId, quoteId, "50000", expect.any(AbortSignal)));
    expect(screen.getByText("Approved for Foundation settlement")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Settle approved funding" }));
    await fireEvent.press(screen.getByLabelText("Confirm settlement of the already approved exact funding request"));
    api.proveBusinessTotp.mockResolvedValueOnce(undefined);
    await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "654321");
    await fireEvent.press(screen.getByRole("button", { name: "Confirm exact action" }));
    await waitFor(() => expect(screen.getByText("Enter a current authenticator code, then retry the same review.")).toBeTruthy());
    expect(api.settleFunding).not.toHaveBeenCalled();
    await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "654321");
    await fireEvent.press(screen.getByRole("button", { name: "Confirm exact action" }));

    await waitFor(() => expect(api.settleFunding).toHaveBeenCalledWith(
      branchId,
      quoteId,
      "50000",
      { request_sha256: fundingDigest },
      expect.any(String),
    ));
    expect(api.proveBusinessTotp).toHaveBeenCalledWith("654321");
    expect(screen.getByText("Settled")).toBeTruthy();
  });

  it("holds approval if the protected catalogue has no exact evidence", async () => {
    const api = sessionFor({
      role: "foundation_admin",
      community: communityFor("foundation_admin"),
      page: { items: [quote("funding_pending")], next_after: null },
      fundingStatus: funding("awaiting_foundation"),
    });
    const screen = await openQueue();
    await fireEvent.press(screen.getByRole("button", { name: "North Branch" }));
    await waitFor(() => expect(api.listRedemptions).toHaveBeenCalled());
    await fireEvent.press(screen.getByRole("button", { name: "Review ordinary redemption quote" }));
    await waitFor(() => expect(screen.getByText(`Issuer · ${issuerName}`)).toBeTruthy());
    await waitFor(() => expect(api.readFunding).toHaveBeenCalled());
    expect(screen.getByRole("button", { name: "Review funding approval" })).toBeDisabled();
    await fireEvent.press(screen.getByRole("button", { name: "View issuer funding evidence" }));
    await fireEvent.changeText(screen.getByLabelText("Authenticator code for issuer funding evidence"), "654321");
    await fireEvent.press(screen.getByRole("button", { name: "Open protected evidence" }));
    await waitFor(() => expect(screen.getByText("The bound evidence could not be opened in this session.")).toBeTruthy());
    expect(screen.getByRole("button", { name: "Review funding approval" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Review funding rejection" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: "Settle approved funding" })).toBeNull();
    expect(api.openEvidence).not.toHaveBeenCalled();
    expect(api.reviewRedemptionFunding).not.toHaveBeenCalled();
    expect(api.settleFunding).not.toHaveBeenCalled();
  });

  it("enables the exact reserve decision after the protected evidence renders", async () => {
    const api = sessionFor({
      role: "foundation_admin",
      community: communityFor("foundation_admin"),
      page: { items: [quote("funding_pending")], next_after: null },
      fundingStatus: funding("awaiting_foundation"),
      evidenceAvailable: true,
    });
    const screen = await openQueue();
    await fireEvent.press(screen.getByRole("button", { name: "North Branch" }));
    await waitFor(() => expect(api.listRedemptions).toHaveBeenCalled());
    await fireEvent.press(screen.getByRole("button", { name: "Review ordinary redemption quote" }));
    await waitFor(() => expect(screen.getByText(`Issuer · ${issuerName}`)).toBeTruthy());
    await waitFor(() => expect(api.readFunding).toHaveBeenCalled());
    await fireEvent.press(screen.getByRole("button", { name: "View issuer funding evidence" }));
    expect(api.listEvidence).not.toHaveBeenCalled();
    await fireEvent.changeText(screen.getByLabelText("Authenticator code for issuer funding evidence"), "654321");
    await fireEvent.press(screen.getByRole("button", { name: "Open protected evidence" }));
    await waitFor(() => expect(api.openEvidence).toHaveBeenCalledWith(expect.objectContaining({
      branchId, caseId: quoteId, purpose: "redemption_funding",
    }), evidenceId, expect.any(AbortSignal)));
    const preview = await screen.findByLabelText("issuer funding evidence");
    expect(screen.getByRole("button", { name: "Review funding approval" })).toBeDisabled();
    await fireEvent(preview, "load");
    await fireEvent.press(screen.getByRole("button", { name: "Review funding approval" }));
    await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "654321");
    await fireEvent.press(screen.getByRole("button", { name: "Confirm decision" }));
    await waitFor(() => expect(api.reviewRedemptionFunding).toHaveBeenCalledWith(
      branchId, quoteId, "foundation", "50000", {
        request_sha256: fundingDigest, decision: "approved", confirm_reserves_and_obligations: true,
      }, expect.any(String),
    ));
  });

  it("hides the Admin capital queue from the Client audience", async () => {
    const api = sessionFor({ audience: "client" });
    const screen = await render(
      <MobileAppearanceProvider>
        <ReleaseAdminCapital format={(minor) => minor} />
      </MobileAppearanceProvider>,
    );
    expect(screen.queryByText("Share capital reviews")).toBeNull();
    expect(api.readAdminCommunity).not.toHaveBeenCalled();
  });

  it("holds new review actions until the exact issuer name resolves for the selected quote", async () => {
    const api = sessionFor();
    const pending = deferred<CapitalRedemptionIssuerView>();
    api.readRedemptionIssuer.mockReturnValue(pending.promise);
    const screen = await openQueue();

    await fireEvent.press(screen.getByRole("button", { name: "Review ordinary redemption quote" }));
    await waitFor(() => expect(api.readRedemptionIssuer).toHaveBeenCalledWith(
      branchId, quoteId, branchId, expect.any(AbortSignal),
    ));
    expect(screen.getByText("Loading legal issuer name")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Review and approve exact quote" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Reject exact quote" })).toBeNull();

    await act(async () => {
      pending.resolve({ issuer_id: branchId, issuer_name: issuerName });
      await pending.promise;
    });
    await waitFor(() => expect(screen.getByText(`Issuer · ${issuerName}`)).toBeTruthy());
    expect(screen.getByRole("button", { name: "Review and approve exact quote" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Reject exact quote" })).toBeEnabled();
  });
});
