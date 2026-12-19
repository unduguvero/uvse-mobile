import { fireEvent, render, waitFor } from "@testing-library/react-native";
import type {
  ExitReceipt,
  FinanceExitInventoryView,
  FinanceRequestView,
  OwnerExitStatus,
  TransferView,
} from "@undugu/contracts";
import { MobileAppearanceProvider } from "../../../packages/mobile-runtime/src/appearance";
import { ReleaseClientCases } from "../../../packages/mobile-runtime/src/release-client-cases";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const mockSession = { current: undefined as unknown };

jest.mock("../../../packages/mobile-runtime/src/session", () => ({
  useMobileSession: () => mockSession.current,
}));

const membershipId = "00000000-0000-4000-8000-000000000001";
const transferId = "00000000-0000-4000-8000-000000000002";
const destinationWalletId = "00000000-0000-4000-8000-000000000003";
const digest = "a".repeat(64);
const destinationCbo = {
  cbo_id: "00000000-0000-4000-8000-000000000040",
  cbo_name: "East CBO",
  branch_name: "East Branch",
};
const membershipContext = {
  membership_id: membershipId,
  membership_version: 7,
  source_cbo_id: "00000000-0000-4000-8000-000000000032",
  destinations: [] as typeof destinationCbo[],
  next_destination_after: null,
};

const transfer: TransferView = {
  transfer_id: transferId,
  member_id: "00000000-0000-4000-8000-000000000004",
  source_membership_id: membershipId,
  source_cbo_id: "00000000-0000-4000-8000-000000000005",
  source_group_id: null,
  source_branch_id: "00000000-0000-4000-8000-000000000006",
  destination_cbo_id: "00000000-0000-4000-8000-000000000007",
  destination_branch_id: "00000000-0000-4000-8000-000000000008",
  terms_sha256: digest,
  approved_sides: [],
  state: "pending",
  requested_at: "2026-12-14T10:00:00Z",
  decided_at: null,
  destination_membership_id: null,
};

const financeRequest: FinanceRequestView = {
  request_id: "00000000-0000-4000-8000-000000000010",
  operation: "internal_transfer",
  source_wallet_id: "00000000-0000-4000-8000-000000000011",
  destination_wallet_id: destinationWalletId,
  destination_account_number: "ACC-0000000099",
  allocations: [{ destination_wallet_id: destinationWalletId, account_number: "ACC-0000000099", amount_minor: "2500" }],
  source_organization_id: null,
  amount_minor: "2500",
  platform_fee_minor: "0",
  total_debit_minor: "2500",
  state: "posted",
  required_approvals: 0,
  completed_approvals: 0,
  approval_policy_version: 1,
  justification: "Member transfer",
  journal_batch_id: "00000000-0000-4000-8000-000000000012",
  created_at: "2026-12-14T09:59:00Z",
  expires_at: "2026-12-14T10:30:00Z",
  settled_at: "2026-12-14T10:00:00Z",
};

const inventory = {
  currency: "KES",
  personal_wallet: { state: "active", posted_minor: "5000", held_minor: "0", available_minor: "5000" },
  active_wallet_holds: [],
  personal_savings: { state: "not_opened", principal_minor: "0" },
  share_capital_history: [],
  fixed_deposits: [],
  member_contribution_assignments: [],
  merry_go_round_cycles: [],
  merry_go_round_recovery_attempts: [],
  group_penalties: [],
  personal_wallet_requests: [],
  personal_deposit_intents: [],
  own_beneficiary_payouts: [],
  coverage: {
    inventory_only: true,
    covered_sources: ["personal_wallet", "personal_savings"],
    not_assessed_sources: ["member_benefits"],
    truncated_sources: ["share_capital_history"],
    notice: "Review each source separately.",
  },
} as FinanceExitInventoryView;

function sessionFor({
  requests = [],
  transfers = [transfer],
  destinations = [] as typeof destinationCbo[],
  disputes = [] as Array<Record<string, string>>,
}: {
  requests?: FinanceRequestView[];
  transfers?: TransferView[];
  destinations?: typeof destinationCbo[];
  disputes?: Array<Record<string, string>>;
} = {}) {
  let reviewState = "awaiting_recipient";
  const disputeSummary = disputes[0] ?? {
    dispute_id: "00000000-0000-4000-8000-000000000020",
    transfer_id: financeRequest.request_id,
    opened_at: "2026-12-14T10:00:00Z",
    amount_minor: "2500",
    currency: "KES",
    participant_role: "recipient",
  };
  const reviewView = {
    dispute_id: disputeSummary.dispute_id,
    transfer_id: disputeSummary.transfer_id,
    original_batch_id: financeRequest.journal_batch_id,
    opened_at: disputeSummary.opened_at,
    reason: "incorrect_amount" as const,
    source_wallet_id: "00000000-0000-4000-8000-000000000041",
    destination_wallet_id: destinationWalletId,
    amount_minor: disputeSummary.amount_minor,
    currency: "KES" as const,
    state: reviewState,
    provenance_sha256: digest,
    review_scope_id: "00000000-0000-4000-8000-000000000042",
    review_scope_kind: "branch" as const,
    terms_sha256: digest,
    expires_at: "2026-12-16T10:00:00Z",
  };
  const api = {
    readMembershipContext: jest.fn(async (name?: string, _after?: string) => ({
      ...membershipContext,
      destinations: name === "East CBO" ? destinations : [],
    })),
    requestMembershipTransfer: jest.fn(async () => transfer),
    listMembershipTransfers: jest.fn(async () => ({ items: transfers, next_after: null })),
    cancelMembershipTransfer: jest.fn(async () => ({ ...transfer, state: "cancelled" as const })),
    readExitInventory: jest.fn(async () => inventory),
    requestMemberExit: jest.fn(async () => ({
      case_id: "00000000-0000-4000-8000-000000000050",
      membership_id: membershipId,
      branch_id: "00000000-0000-4000-8000-000000000051",
      requested_at: "2026-12-14T10:00:00Z",
    })),
    listOwnExitCases: jest.fn(async (): Promise<{ items: ExitReceipt[]; next_after: string | null }> => ({ items: [], next_after: null })),
    readOwnExitCase: jest.fn(),
    withdrawMemberExit: jest.fn(),
    completeMemberExit: jest.fn(),
    openTransferDispute: jest.fn(async () => ({
      dispute_id: "00000000-0000-4000-8000-000000000020",
      transfer_id: financeRequest.request_id,
      original_batch_id: financeRequest.journal_batch_id,
      destination_wallet_id: destinationWalletId,
      amount_minor: "2500",
      reason: "incorrect_recipient" as const,
      opened_at: "2026-12-14T10:00:00Z",
    })),
    listTransferDisputes: jest.fn(async () => ({ items: disputes as never[], next_cursor: null })),
    readTransferDispute: jest.fn(async () => ({
      dispute_id: disputeSummary.dispute_id,
      transfer_id: disputeSummary.transfer_id,
      original_batch_id: financeRequest.journal_batch_id,
      destination_wallet_id: destinationWalletId,
      amount_minor: disputeSummary.amount_minor,
      reason: "incorrect_amount" as const,
      state: "submitted" as const,
      opened_at: disputeSummary.opened_at,
    })),
    readTransferDisputeReview: jest.fn(async () => ({ ...reviewView, state: reviewState })),
    readTransferDisputeCompensation: jest.fn(async () => { throw new Error("No compensation receipt"); }),
    decideTransferDisputeConsent: jest.fn(async (_id: string, body: { decision: string }) => {
      reviewState = body.decision === "authorized" ? "authorized" : "recipient_declined";
      return { ...reviewView, state: reviewState };
    }),
    revokeTransferDisputeConsent: jest.fn(async () => {
      reviewState = "revoked";
      return { ...reviewView, state: reviewState };
    }),
  };
  const sessionId = "00000000-0000-4000-8000-000000000030";
  const userId = "00000000-0000-4000-8000-000000000031";
  const accessToken = "test-client-access-token";
  const credential = { accessToken, revision: Symbol("client-test"), assertCurrent: jest.fn() };
  const proveBusinessTotp = jest.fn(async (): Promise<{ verified: boolean } | undefined> => ({ verified: true }));
  const sessionManager = { get: jest.fn(async () => ({
    audience: "client", purpose: "business", session_id: sessionId, user_id: userId,
    access_token: accessToken,
  })) };
  const clearLocal = jest.fn(async () => undefined);
  mockSession.current = {
    audience: "client",
    state: {
      kind: "business",
      audience: "client",
      session: {
        session_id: sessionId,
        user_id: userId,
        audience: "client",
        purpose: "business",
        expires_at: "2099-01-01T00:00:00Z",
        role: "member",
        organization_id: "00000000-0000-4000-8000-000000000032",
        organization_name: "North CBO",
        membership_id: membershipId,
        assignment_id: null,
        platform_grant_id: null,
        capabilities: [],
      },
    },
    proveBusinessTotp,
    clearLocal,
    services: {
      credentialLifecycle: { getRequestCredential: jest.fn(async () => credential) },
      sessionManager,
      releaseClientCases: api,
      finance: {
        readClientFinanceRequests: jest.fn(async () => ({ items: requests, next_cursor: null })),
      },
    },
  };
  return Object.assign(api, { sessionManager, clearLocal, credential, proveBusinessTotp });
}

describe("Release Client case workflows", () => {
  it("shows owned membership receipts and requires authenticator proof to cancel a pending move", async () => {
    const api = sessionFor();
    const screen = await render(
      <MobileAppearanceProvider>
        <ReleaseClientCases />
      </MobileAppearanceProvider>,
    );
    await fireEvent.press(screen.getByRole("button", { name: "View your cases" }));

    await waitFor(() => expect(api.listMembershipTransfers).toHaveBeenCalledTimes(1));
    expect(screen.getAllByText(/Current membership revision 7/).length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Request voluntary exit" })).toBeTruthy();
    expect(screen.getByText("Awaiting Branch and CBO review")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Cancel pending request" }));
    expect(screen.getByLabelText("Authenticator code")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Confirm cancellation" }).props.accessibilityState.disabled).toBe(true);
    expect(api.cancelMembershipTransfer).not.toHaveBeenCalled();
  });

  it("shows inventory-only coverage and flags unassessed or truncated exit sources", async () => {
    sessionFor({ transfers: [] });
    const screen = await render(
      <MobileAppearanceProvider>
        <ReleaseClientCases />
      </MobileAppearanceProvider>,
    );
    await fireEvent.press(screen.getByRole("button", { name: "View your cases" }));

    await waitFor(() => expect(screen.getByText("Inventory snapshot")).toBeTruthy());
    expect(screen.getByText("Review each source separately.")).toBeTruthy();
    expect(screen.getByText("Not assessed: member_benefits")).toBeTruthy();
    expect(screen.getByText("Some inventory rows were truncated: share_capital_history")).toBeTruthy();
    expect(screen.getAllByText(/Current membership revision 7/).length).toBeGreaterThan(0);
  });

  it("searches active CBO destinations by name and submits a move against the fresh membership revision", async () => {
    const api = sessionFor({ destinations: [destinationCbo], transfers: [] });
    const screen = await render(<MobileAppearanceProvider><ReleaseClientCases /></MobileAppearanceProvider>);
    await fireEvent.press(screen.getByRole("button", { name: "View your cases" }));
    await fireEvent.changeText(screen.getByLabelText("Destination CBO name"), "East CBO");
    await fireEvent.press(screen.getByRole("button", { name: "Find active destination CBOs" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Review move to East CBO · East Branch" })).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: "Review move to East CBO · East Branch" }));
    expect(screen.getByText(/Membership revision 7/)).toBeTruthy();
    expect(screen.getByLabelText(/I confirm existing membership ownership/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Submit move request" }).props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(screen.getByLabelText(/I confirm existing membership ownership/));
    await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "123456");
    await fireEvent.press(screen.getByRole("button", { name: "Submit move request" }));
    await waitFor(() => expect(api.requestMembershipTransfer).toHaveBeenCalledWith({
      destination_cbo_id: destinationCbo.cbo_id,
      expected_source_version: 7,
      confirm_existing_ownership: true,
    }, expect.any(String)));
    expect(api.readMembershipContext).toHaveBeenCalledWith("East CBO");
  });

  it("submits a voluntary exit only after fresh revision, explicit confirmation and TOTP", async () => {
    const api = sessionFor({ transfers: [] });
    const screen = await render(<MobileAppearanceProvider><ReleaseClientCases /></MobileAppearanceProvider>);
    await fireEvent.press(screen.getByRole("button", { name: "View your cases" }));
    await fireEvent.press(screen.getByRole("button", { name: "Request voluntary exit" }));
    const confirmation = screen.getByLabelText(/I confirm that I am requesting voluntary exit/);
    await fireEvent.press(confirmation);
    await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "123456");
    await fireEvent.press(screen.getByRole("button", { name: "Submit exit request" }));
    await waitFor(() => expect(api.requestMemberExit).toHaveBeenCalledWith({
      expected_membership_version: 7,
      confirm_voluntary_exit: true,
    }, expect.any(String), api.credential));
    expect(api.readMembershipContext).toHaveBeenCalledWith(undefined, undefined, 20, api.credential);
  });

  it("does not create a voluntary exit when TOTP proof is stale", async () => {
    const api = sessionFor({ transfers: [] });
    api.proveBusinessTotp.mockResolvedValueOnce(undefined);
    const screen = await render(<MobileAppearanceProvider><ReleaseClientCases /></MobileAppearanceProvider>);
    await fireEvent.press(screen.getByRole("button", { name: "View your cases" }));
    await fireEvent.press(screen.getByRole("button", { name: "Request voluntary exit" }));
    await fireEvent.press(screen.getByLabelText(/I confirm that I am requesting voluntary exit/));
    await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "123456");
    await fireEvent.press(screen.getByRole("button", { name: "Submit exit request" }));
    await waitFor(() => expect(api.proveBusinessTotp).toHaveBeenCalled());
    expect(api.requestMemberExit).not.toHaveBeenCalled();
    expect(screen.getByText("Authenticator verification could not be completed.")).toBeTruthy();
  });

  it("does not offer completion when the clear review belongs to another exit case", async () => {
    const api = sessionFor({ transfers: [] });
    const exitCase: ExitReceipt = {
      case_id: "00000000-0000-4000-8000-000000000064",
      membership_id: membershipId,
      branch_id: "00000000-0000-4000-8000-000000000065",
      requested_at: "2026-12-18T10:00:00Z",
    };
    const status: OwnerExitStatus = {
      ...exitCase,
      checklist_sha256: digest,
      completion: null,
      current_blockers: [],
      current_status: "no_known_blockers",
      latest_review: {
        case_id: "00000000-0000-4000-8000-000000000066",
        review_number: 1,
        outcome: "reviewed_clear",
        checklist_sha256: digest,
        reviewed_at: "2026-12-18T11:00:00Z",
      },
      latest_review_blockers: [],
      next_review_number: 2,
    };
    api.listOwnExitCases.mockResolvedValue({ items: [exitCase], next_after: null });
    api.readOwnExitCase.mockResolvedValue(status);
    const screen = await render(<MobileAppearanceProvider><ReleaseClientCases /></MobileAppearanceProvider>);
    await fireEvent.press(screen.getByRole("button", { name: "View your cases" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Read current exit preflight" })).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: "Read current exit preflight" }));
    await waitFor(() => expect(screen.getByText("Current status · No known blockers")).toBeTruthy());
    expect(screen.queryByRole("button", { name: "Review and confirm permanent exit" })).toBeNull();
  });

  it("cancels a voluntary exit when the Client session changes during TOTP verification", async () => {
    const api = sessionFor({ transfers: [] });
    let finishProof!: (value: { verified: boolean }) => void;
    api.proveBusinessTotp.mockImplementationOnce(() => new Promise((resolve) => { finishProof = resolve; }));
    const screen = await render(<MobileAppearanceProvider><ReleaseClientCases /></MobileAppearanceProvider>);
    await fireEvent.press(screen.getByRole("button", { name: "View your cases" }));
    await fireEvent.press(screen.getByRole("button", { name: "Request voluntary exit" }));
    await fireEvent.press(screen.getByLabelText(/I confirm that I am requesting voluntary exit/));
    await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "123456");
    await fireEvent.press(screen.getByRole("button", { name: "Submit exit request" }));
    await waitFor(() => expect(api.proveBusinessTotp).toHaveBeenCalled());
    const previous = mockSession.current as { state: { session: Record<string, unknown> } };
    mockSession.current = {
      ...(mockSession.current as object),
      state: { ...previous.state, session: { ...previous.state.session, session_id: "00000000-0000-4000-8000-000000000098" } },
    };
    screen.rerender(<MobileAppearanceProvider><ReleaseClientCases /></MobileAppearanceProvider>);
    finishProof({ verified: true });
    await waitFor(() => expect(api.requestMemberExit).not.toHaveBeenCalled());
  });

  it("does not complete permanent exit when a stale TOTP proof returns undefined", async () => {
    const api = sessionFor({ transfers: [] });
    const exitCase: ExitReceipt = {
      case_id: "00000000-0000-4000-8000-000000000060",
      membership_id: membershipId,
      branch_id: "00000000-0000-4000-8000-000000000061",
      requested_at: "2026-12-18T10:00:00Z",
    };
    const status: OwnerExitStatus = {
      ...exitCase,
      checklist_sha256: digest,
      completion: null,
      current_blockers: [],
      current_status: "no_known_blockers",
      latest_review: {
        case_id: exitCase.case_id,
        review_number: 1,
        outcome: "reviewed_clear",
        checklist_sha256: digest,
        reviewed_at: "2026-12-18T11:00:00Z",
      },
      latest_review_blockers: [],
      next_review_number: 2,
    };
    api.listOwnExitCases.mockResolvedValue({ items: [exitCase], next_after: null });
    api.readOwnExitCase.mockResolvedValue(status);
    api.completeMemberExit = jest.fn();
    api.proveBusinessTotp.mockResolvedValueOnce(undefined);
    const screen = await render(<MobileAppearanceProvider><ReleaseClientCases /></MobileAppearanceProvider>);
    await fireEvent.press(screen.getByRole("button", { name: "View your cases" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Read current exit preflight" })).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: "Read current exit preflight" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Review and confirm permanent exit" })).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: "Review and confirm permanent exit" }));
    await waitFor(() => expect(screen.getByLabelText(/I accept permanent closure/)).toBeTruthy());
    await fireEvent.press(screen.getByLabelText(/I accept permanent closure/));
    await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "123456");
    await fireEvent.press(screen.getByRole("button", { name: "Confirm and close membership" }));
    await waitFor(() => expect(api.proveBusinessTotp).toHaveBeenCalled());
    expect(api.completeMemberExit).not.toHaveBeenCalled();
    expect(screen.getByText("Authenticator verification could not be completed.")).toBeTruthy();
    expect(api.clearLocal).not.toHaveBeenCalled();
  });

  it("cancels permanent exit when the Client session is replaced during TOTP verification", async () => {
    const api = sessionFor({ transfers: [] });
    const exitCase: ExitReceipt = {
      case_id: "00000000-0000-4000-8000-000000000062",
      membership_id: membershipId,
      branch_id: "00000000-0000-4000-8000-000000000063",
      requested_at: "2026-12-18T10:00:00Z",
    };
    const status: OwnerExitStatus = {
      ...exitCase,
      checklist_sha256: digest,
      completion: null,
      current_blockers: [],
      current_status: "no_known_blockers",
      latest_review: {
        case_id: exitCase.case_id,
        review_number: 1,
        outcome: "reviewed_clear",
        checklist_sha256: digest,
        reviewed_at: "2026-12-18T11:00:00Z",
      },
      latest_review_blockers: [],
      next_review_number: 2,
    };
    api.listOwnExitCases.mockResolvedValue({ items: [exitCase], next_after: null });
    api.readOwnExitCase.mockResolvedValue(status);
    api.completeMemberExit = jest.fn();
    let finishProof!: (value: { verified: boolean }) => void;
    api.proveBusinessTotp.mockImplementationOnce(() => new Promise((resolve) => { finishProof = resolve; }));
    const screen = await render(<MobileAppearanceProvider><ReleaseClientCases /></MobileAppearanceProvider>);
    await fireEvent.press(screen.getByRole("button", { name: "View your cases" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Read current exit preflight" })).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: "Read current exit preflight" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Review and confirm permanent exit" })).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: "Review and confirm permanent exit" }));
    await waitFor(() => expect(screen.getByLabelText(/I accept permanent closure/)).toBeTruthy());
    await fireEvent.press(screen.getByLabelText(/I accept permanent closure/));
    await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "123456");
    await fireEvent.press(screen.getByRole("button", { name: "Confirm and close membership" }));
    await waitFor(() => expect(api.proveBusinessTotp).toHaveBeenCalled());
    const previous = mockSession.current as { state: { session: Record<string, unknown> } };
    mockSession.current = {
      ...(mockSession.current as object),
      state: { ...previous.state, session: { ...previous.state.session, session_id: "00000000-0000-4000-8000-000000000099" } },
    };
    screen.rerender(<MobileAppearanceProvider><ReleaseClientCases /></MobileAppearanceProvider>);
    finishProof({ verified: true });
    await waitFor(() => expect(api.completeMemberExit).not.toHaveBeenCalled());
    expect(api.clearLocal).not.toHaveBeenCalled();
  });

  it("reopens the server-discovered recipient case and authorizes only its exact offer with PIN and fresh TOTP", async () => {
    const summary = {
      dispute_id: "00000000-0000-4000-8000-000000000020",
      transfer_id: financeRequest.request_id,
      opened_at: "2026-12-14T10:00:00Z",
      amount_minor: "2500",
      currency: "KES",
      participant_role: "recipient",
    };
    const api = sessionFor({ disputes: [summary], transfers: [] });
    const screen = await render(<MobileAppearanceProvider><ReleaseClientCases /></MobileAppearanceProvider>);
    await fireEvent.press(screen.getByRole("button", { name: "View your cases" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Open dispute 00000000…0020" })).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: "Open dispute 00000000…0020" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Authorize exact offer" })).toBeTruthy());
    expect(screen.getByText(`Full terms fingerprint · ${digest}`)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Authorize exact offer" }));
    await fireEvent.press(screen.getByLabelText(/I authorize this exact compensation/));
    await fireEvent.changeText(screen.getByLabelText("Wallet PIN"), "654321");
    await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "123456");
    await fireEvent.press(screen.getByRole("button", { name: "Confirm authorization" }));
    await waitFor(() => expect(api.decideTransferDisputeConsent).toHaveBeenCalledWith(summary.dispute_id, {
      terms_sha256: digest,
      amount_minor: "2500",
      expires_at: "2026-12-16T10:00:00Z",
      wallet_pin: "654321",
      decision: "authorized",
    }));
  });

  it("discovers a dispute leg from the member's posted request and blocks submission without TOTP", async () => {
    const api = sessionFor({ requests: [financeRequest], transfers: [] });
    const screen = await render(
      <MobileAppearanceProvider>
        <ReleaseClientCases />
      </MobileAppearanceProvider>,
    );
    await fireEvent.press(screen.getByRole("button", { name: "View your cases" }));

    await waitFor(() => expect(screen.getByText(/Recipient •••• 0099/)).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: "Report: Wrong recipient" }));
    expect(screen.getByText("Reason · Wrong recipient")).toBeTruthy();
    expect(screen.getByLabelText("Authenticator code")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Submit for review" }).props.accessibilityState.disabled).toBe(true);
    expect(api.openTransferDispute).not.toHaveBeenCalled();
  });
});
