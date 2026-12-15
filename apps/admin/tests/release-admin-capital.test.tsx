import { fireEvent, render, waitFor } from "@testing-library/react-native";
import type {
  AdminCommunityResponse,
  CommunityOrganizationView,
  RedemptionQuoteView,
  uvse_api__api__journeys__finance_share_capital_redemption_funding__FundingView as FundingView,
} from "@undugu/contracts";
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

const funding = (state: FundingView["state"] = "approved"): FundingView => ({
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
}: {
  role?: "branch_admin" | "foundation_admin";
  audience?: "admin" | "client";
  community?: AdminCommunityResponse;
  page?: { items: RedemptionQuoteView[]; next_after: string | null };
  fundingStatus?: FundingView;
  reviewResult?: RedemptionQuoteView;
  settlementResult?: FundingView;
} = {}) {
  const readAdminCommunity = jest.fn(async () => community);
  const listRedemptions = jest.fn(async () => page);
  const readFunding = jest.fn(async () => fundingStatus ?? funding());
  const reviewRedemption = jest.fn(async () => reviewResult);
  const settleFunding = jest.fn(async () => settlementResult);
  const proveBusinessTotp = jest.fn(async () => undefined);
  const releaseAdminCapital = { listRedemptions, readFunding, reviewRedemption, settleFunding };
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
    },
    proveBusinessTotp,
  };
  return { readAdminCommunity, listRedemptions, readFunding, reviewRedemption, settleFunding, proveBusinessTotp };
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
    await fireEvent.press(screen.getByRole("button", { name: "Review exact quote" }));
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
    await fireEvent.press(screen.getByRole("button", { name: "Review exact quote" }));
    await waitFor(() => expect(api.readFunding).toHaveBeenCalledWith(branchId, quoteId, expect.any(AbortSignal)));
    expect(screen.getByText("Approved for Foundation settlement")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Settle approved funding" }));
    await fireEvent.press(screen.getByLabelText("Confirm settlement of the already approved exact funding request"));
    await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "654321");
    await fireEvent.press(screen.getByRole("button", { name: "Confirm exact action" }));

    await waitFor(() => expect(api.settleFunding).toHaveBeenCalledWith(
      branchId,
      quoteId,
      { request_sha256: fundingDigest },
      expect.any(String),
    ));
    expect(api.proveBusinessTotp).toHaveBeenCalledWith("654321");
    expect(screen.getByText("Settled")).toBeTruthy();
  });

  it("shows awaiting funding review without exposing unsupported evidence fields", async () => {
    const api = sessionFor({
      role: "foundation_admin",
      community: communityFor("foundation_admin"),
      page: { items: [quote("funding_pending")], next_after: null },
      fundingStatus: funding("awaiting_foundation"),
    });
    const screen = await openQueue();
    await fireEvent.press(screen.getByRole("button", { name: "North Branch" }));
    await waitFor(() => expect(api.listRedemptions).toHaveBeenCalled());
    await fireEvent.press(screen.getByRole("button", { name: "Review exact quote" }));
    await waitFor(() => expect(api.readFunding).toHaveBeenCalled());
    expect(screen.getByText(/status omits the referenced funding evidence identity and digest/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Settle approved funding" })).toBeNull();
    expect(api.settleFunding).not.toHaveBeenCalled();
  });

  it("hides the Admin capital queue from the Client audience", async () => {
    const api = sessionFor({ audience: "client" });
    const screen = await render(
      <MobileAppearanceProvider>
        <ReleaseAdminCapital format={(minor) => minor} />
      </MobileAppearanceProvider>,
    );
    expect(screen.queryByText("Share redemption reviews")).toBeNull();
    expect(api.readAdminCommunity).not.toHaveBeenCalled();
  });
});
