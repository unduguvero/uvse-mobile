import { fireEvent, render, waitFor } from "@testing-library/react-native";
import type {
  AdminCommunityResponse,
  CommunityOrganizationView,
  ExitReceipt,
  ExitStatus,
  SuccessionClaimView,
  TransferDisputeReviewView,
  TransferView,
} from "@undugu/contracts";
import { MobileAppearanceProvider } from "../../../packages/mobile-runtime/src/appearance";
import { ReleaseAdminCases } from "../../../packages/mobile-runtime/src/release-admin-cases";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const mockSession = { current: undefined as unknown };

jest.mock("../../../packages/mobile-runtime/src/session", () => ({
  useMobileSession: () => mockSession.current,
}));

const branchId = "00000000-0000-4000-8000-000000000001";
const destinationBranchId = "00000000-0000-4000-8000-000000000002";
const transferId = "00000000-0000-4000-8000-000000000003";
const digest = "a".repeat(64);

const transfer: TransferView = {
  transfer_id: transferId,
  member_id: "00000000-0000-4000-8000-000000000004",
  source_membership_id: "00000000-0000-4000-8000-000000000005",
  source_cbo_id: "00000000-0000-4000-8000-000000000006",
  source_group_id: null,
  source_branch_id: branchId,
  destination_cbo_id: "00000000-0000-4000-8000-000000000007",
  destination_branch_id: destinationBranchId,
  terms_sha256: digest,
  approved_sides: ["destination"],
  state: "pending",
  requested_at: "2026-12-14T10:00:00Z",
  decided_at: null,
  destination_membership_id: null,
};

function sessionFor(
  role = "branch_admin",
  capabilities = ["memberships.manage"],
  organizationId = branchId,
  community?: AdminCommunityResponse,
  disputeState: TransferDisputeReviewView["state"] = "pending_review",
) {
  const readMembershipTransfer = jest.fn(async () => transfer);
  const listMembershipTransfers = jest.fn(async () => ({ items: [transfer], next_after: null }));
  const reviewMembershipTransfer = jest.fn(async () => ({ ...transfer, state: "approved" as const }));
  const readCommunity = jest.fn(async () => community);
  const sessionId = "00000000-0000-4000-8000-000000000010";
  const userId = "00000000-0000-4000-8000-000000000011";
  const accessToken = "test-admin-access-token";
  const credential = { accessToken, revision: Symbol("admin-test"), assertCurrent: jest.fn() };
  const proveBusinessTotp = jest.fn(async (): Promise<{ verified: boolean } | undefined> => ({ verified: true }));
  const sessionManager = { get: jest.fn(async () => ({
    audience: "admin", purpose: "business", session_id: sessionId, user_id: userId,
    access_token: accessToken,
  })) };
  const disputeId = "00000000-0000-4000-8000-000000000050";
  let disputeReview: TransferDisputeReviewView = {
    dispute_id: disputeId,
    transfer_id: "00000000-0000-4000-8000-000000000051",
    original_batch_id: "00000000-0000-4000-8000-000000000052",
    opened_at: "2026-12-14T10:00:00Z",
    reason: "incorrect_amount",
    source_wallet_id: "00000000-0000-4000-8000-000000000053",
    destination_wallet_id: "00000000-0000-4000-8000-000000000054",
    amount_minor: "2500",
    currency: "KES",
    state: disputeState,
    provenance_sha256: digest,
    review_scope_id: organizationId,
    review_scope_kind: role === "foundation_admin" ? "foundation" : "branch",
    terms_sha256: digest,
    expires_at: "2026-12-16T10:00:00Z",
  };
  const listTransferDisputes = jest.fn(async () => ({ items: [{
    dispute_id: disputeId,
    transfer_id: disputeReview.transfer_id,
    opened_at: disputeReview.opened_at,
    amount_minor: disputeReview.amount_minor,
    currency: "KES" as const,
  }], next_cursor: null }));
  const readTransferDisputeReview = jest.fn(async () => disputeReview);
  const reviewTransferDispute = jest.fn(async (_id: string, body: { decision: "approved" | "declined" }) => {
    disputeReview = { ...disputeReview, state: body.decision === "approved" ? "awaiting_recipient" : "review_declined" };
    return disputeReview;
  });
  const compensateTransferDispute = jest.fn(async () => ({
    dispute_id: disputeId,
    terms_sha256: digest,
    amount_minor: "2500",
    currency: "KES" as const,
    state: "compensated" as const,
    journal_batch_id: "00000000-0000-4000-8000-000000000055",
    posted_at: "2026-12-15T10:00:00Z",
  }));
  const releaseAdminCases = {
    listTransferDisputes,
    readTransferDisputeReview,
    reviewTransferDispute,
    compensateTransferDispute,
    listMembershipTransfers,
    readMembershipTransfer,
    reviewMembershipTransfer,
    listBranchExitCases: jest.fn(async (): Promise<{ items: ExitReceipt[]; next_after: string | null }> => ({ items: [], next_after: null })),
    readBranchExitCase: jest.fn(),
    reviewMemberExit: jest.fn(),
    listSuccessionClaims: jest.fn(async (): Promise<{ items: SuccessionClaimView[]; next_after: string | null }> => ({ items: [], next_after: null })),
    readSuccessionClaim: jest.fn(),
    verifySuccessionEvidence: jest.fn(),
    reviewSuccessionEvidence: jest.fn(),
  };
  mockSession.current = {
    audience: "admin",
    state: {
      kind: "business",
      audience: "admin",
      session: {
        session_id: sessionId,
        user_id: userId,
        audience: "admin",
        purpose: "business",
        expires_at: "2099-01-01T00:00:00Z",
        role,
        organization_id: organizationId,
        organization_name: organizationId === branchId ? "North Branch" : "North Foundation",
        membership_id: null,
        assignment_id: "00000000-0000-4000-8000-000000000012",
        platform_grant_id: null,
        capabilities,
      },
    },
    proveBusinessTotp,
    readCommunity,
    services: {
      credentialLifecycle: { getRequestCredential: jest.fn(async () => credential) },
      sessionManager,
      releaseAdminCases,
    },
  };
  return Object.assign({ readMembershipTransfer, listMembershipTransfers, reviewMembershipTransfer, readCommunity, releaseAdminCases }, {
    proveBusinessTotp, sessionManager, credential,
  });
}

describe("Release Admin case queues", () => {
  it("loads a selectable scoped transfer and presents its exact independent review", async () => {
    const api = sessionFor("branch_admin", ["memberships.manage"]);
    const screen = await render(
      <MobileAppearanceProvider>
        <ReleaseAdminCases />
      </MobileAppearanceProvider>,
    );

    await waitFor(() => expect(api.listMembershipTransfers).toHaveBeenCalledTimes(1));
    expect(screen.getByText(`Transfer ${transferId.slice(0, 8)}…${transferId.slice(-4)}`)).toBeTruthy();
    expect(screen.getByText(/Source Branch/)).toBeTruthy();

    await fireEvent.press(screen.getByRole("button", { name: "Approve transfer" }));
    await waitFor(() => expect(api.readMembershipTransfer).toHaveBeenCalledWith(transferId));
    expect(screen.getByText("Your decision applies to the source side.")).toBeTruthy();
    expect(screen.getByText(/Terms fingerprint/)).toBeTruthy();
    expect(screen.getByText("The other side has approved. This approval can complete the transfer.")).toBeTruthy();
    expect(screen.getByLabelText("Authenticator code")).toBeTruthy();
  });

  it("hides all release queues from an Admin role without the owning capability", async () => {
    sessionFor("branch_admin", []);
    const screen = await render(
      <MobileAppearanceProvider>
        <ReleaseAdminCases />
      </MobileAppearanceProvider>,
    );
    expect(screen.queryByText("Release case reviews")).toBeNull();
  });

  it("loads only the assigned dispute queue, requires independent review proof and separates approval from settlement", async () => {
    const api = sessionFor("branch_admin", ["finance.contribution.manage"]);
    const screen = await render(<MobileAppearanceProvider><ReleaseAdminCases /></MobileAppearanceProvider>);
    await fireEvent.press(screen.getByRole("button", { name: "Transfer disputes" }));
    await fireEvent.changeText(screen.getByLabelText("Authenticator code to load scoped queue"), "123456");
    await fireEvent.press(screen.getByRole("button", { name: "Load scoped dispute queue" }));
    await waitFor(() => expect(api.releaseAdminCases.listTransferDisputes).toHaveBeenCalledWith(undefined, 20));
    await fireEvent.press(screen.getByRole("button", { name: "Open dispute 00000000…0050" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Approve exact offer for recipient review" })).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: "Approve exact offer for recipient review" }));
    expect(screen.getByText(/Approval only presents the authorized offer to the recipient/)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(/I independently reviewed and approve this exact/));
    await fireEvent.changeText(screen.getByLabelText("Fresh authenticator code"), "654321");
    await fireEvent.press(screen.getByRole("button", { name: "Confirm review approval" }));
    await waitFor(() => expect(api.releaseAdminCases.reviewTransferDispute).toHaveBeenCalledWith(
      "00000000-0000-4000-8000-000000000050",
      { decision: "approved", amount_minor: "2500", provenance_sha256: digest },
    ));
    expect(screen.getByText(/The exact offer awaits recipient authorization or decline/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Review exact compensation settlement" })).toBeNull();
  });

  it("settles only the same currently authorized amount and offer after explicit confirmation and fresh TOTP", async () => {
    const api = sessionFor("branch_admin", ["finance.contribution.manage"], branchId, undefined, "authorized");
    const screen = await render(<MobileAppearanceProvider><ReleaseAdminCases /></MobileAppearanceProvider>);
    await fireEvent.press(screen.getByRole("button", { name: "Transfer disputes" }));
    await fireEvent.changeText(screen.getByLabelText("Authenticator code to load scoped queue"), "123456");
    await fireEvent.press(screen.getByRole("button", { name: "Load scoped dispute queue" }));
    await waitFor(() => expect(api.releaseAdminCases.listTransferDisputes).toHaveBeenCalledTimes(1));
    await fireEvent.press(screen.getByRole("button", { name: "Open dispute 00000000…0050" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Review exact compensation settlement" })).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: "Review exact compensation settlement" }));
    expect(screen.getByText(/This posts the exact authorized compensation from the recipient’s wallet/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Post compensation" }).props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(screen.getByLabelText(/I confirm posting exactly/));
    await fireEvent.changeText(screen.getByLabelText("Fresh authenticator code"), "654321");
    await fireEvent.press(screen.getByRole("button", { name: "Post compensation" }));
    await waitFor(() => expect(api.releaseAdminCases.compensateTransferDispute).toHaveBeenCalledWith(
      "00000000-0000-4000-8000-000000000050",
      { terms_sha256: digest },
    ));
    expect(screen.getByText("Compensation receipt")).toBeTruthy();
    expect(screen.getByText(/KES 25.00 · posted/)).toBeTruthy();
  });

  it("loads a selectable Branch exit case and displays the authoritative preflight before review", async () => {
    const api = sessionFor("branch_admin", ["finance.contribution.manage"]);
    const exitCaseId = "00000000-0000-4000-8000-000000000020";
    const exitReceipt: ExitReceipt = {
      case_id: exitCaseId,
      membership_id: "00000000-0000-4000-8000-000000000021",
      branch_id: branchId,
      requested_at: "2026-12-14T10:00:00Z",
    };
    const exitStatus: ExitStatus = {
      ...exitReceipt,
      latest_review: null,
      next_review_number: 1,
      current_status: "resolution_required",
      checklist_sha256: digest,
      completion: null,
    };
    api.releaseAdminCases.listBranchExitCases = jest.fn(async () => ({ items: [exitReceipt], next_after: null }));
    api.releaseAdminCases.readBranchExitCase = jest.fn(async () => exitStatus);

    const screen = await render(
      <MobileAppearanceProvider>
        <ReleaseAdminCases />
      </MobileAppearanceProvider>,
    );
    await waitFor(() => expect(api.releaseAdminCases.listBranchExitCases).toHaveBeenCalledWith(branchId, undefined, 20, expect.anything()));
    await fireEvent.press(screen.getByRole("button", { name: "Read current exit status" }));
    await waitFor(() => expect(api.releaseAdminCases.readBranchExitCase).toHaveBeenCalledWith(branchId, exitCaseId, expect.anything()));
    expect(screen.getByText("Current checks found items needing resolution.")).toBeTruthy();
    expect(screen.getByLabelText("Authenticator code")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /settle|pay out/i })).toBeNull();
  });

  it("does not submit a Branch exit review when a stale TOTP proof returns undefined", async () => {
    const api = sessionFor("branch_admin", ["finance.contribution.manage"]);
    const exitCaseId = "00000000-0000-4000-8000-000000000022";
    const exitReceipt: ExitReceipt = {
      case_id: exitCaseId,
      membership_id: "00000000-0000-4000-8000-000000000023",
      branch_id: branchId,
      requested_at: "2026-12-18T10:00:00Z",
    };
    const exitStatus: ExitStatus = {
      ...exitReceipt,
      latest_review: null,
      next_review_number: 1,
      current_status: "resolution_required",
      checklist_sha256: digest,
      completion: null,
    };
    api.releaseAdminCases.listBranchExitCases = jest.fn(async () => ({ items: [exitReceipt], next_after: null }));
    api.releaseAdminCases.readBranchExitCase = jest.fn(async () => exitStatus);
    api.releaseAdminCases.reviewMemberExit = jest.fn();
    api.proveBusinessTotp.mockResolvedValueOnce(undefined);
    const screen = await render(<MobileAppearanceProvider><ReleaseAdminCases /></MobileAppearanceProvider>);
    await fireEvent.press(screen.getByRole("button", { name: "Member exits" }));
    await waitFor(() => expect(api.releaseAdminCases.listBranchExitCases).toHaveBeenCalledWith(branchId, undefined, 20, expect.anything()));
    await fireEvent.press(screen.getByRole("button", { name: "Read current exit status" }));
    await waitFor(() => expect(screen.getByText("Current checks found items needing resolution.")).toBeTruthy());
    await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "123456");
    await fireEvent.press(screen.getByRole("button", { name: "Record preflight review" }));
    await waitFor(() => expect(api.proveBusinessTotp).toHaveBeenCalled());
    expect(api.releaseAdminCases.reviewMemberExit).not.toHaveBeenCalled();
    expect(screen.getByText("Authenticator verification could not be completed.")).toBeTruthy();
  });

  it("lets a Foundation choose a scoped Branch while keeping succession evidence private", async () => {
    const foundationId = "00000000-0000-4000-8000-000000000030";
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
    const community: AdminCommunityResponse = {
      role: "foundation_admin",
      scope: { ...branch, id: foundationId, kind: "foundation", name: "North Foundation", parent_id: null },
      organizations: [branch],
      next_cursor: null,
    };
    const api = sessionFor("foundation_admin", ["finance.contribution.manage"], foundationId, community);
    const claim: SuccessionClaimView = {
      claim_id: "00000000-0000-4000-8000-000000000031",
      branch_id: branchId,
      private_evidence_id: "00000000-0000-4000-8000-000000000032",
      private_evidence_sha256: digest,
      terms_sha256: "b".repeat(64),
      state: "awaiting_foundation_review",
      branch_outcome: "verified",
      foundation_outcome: null,
      opened_at: "2026-12-14T10:00:00Z",
      reviewed_at: null,
    };
    api.releaseAdminCases.listSuccessionClaims = jest.fn(async () => ({ items: [claim], next_after: null }));
    api.releaseAdminCases.readSuccessionClaim = jest.fn(async () => claim);

    const screen = await render(
      <MobileAppearanceProvider>
        <ReleaseAdminCases />
      </MobileAppearanceProvider>,
    );
    await waitFor(() => expect(api.readCommunity).toHaveBeenCalledWith(undefined, 100, undefined, "branch"));
    await fireEvent.press(screen.getByRole("button", { name: "North Branch" }));
    await waitFor(() => expect(api.releaseAdminCases.listSuccessionClaims).toHaveBeenCalledWith(branchId, undefined));
    expect(screen.getByText(/Private evidence files are not displayed here/)).toBeTruthy();
    expect(screen.queryByText(claim.private_evidence_id)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Evidence reviewed" }));
    await waitFor(() => expect(api.releaseAdminCases.readSuccessionClaim).toHaveBeenCalledWith(branchId, claim.claim_id));
    expect(screen.getByText(/Independent Foundation review/)).toBeTruthy();
    expect(screen.getByText(/Exact review fingerprint/)).toBeTruthy();
    expect(screen.getByLabelText("Authenticator code")).toBeTruthy();
  });
});
