import { fireEvent, render, waitFor } from "@testing-library/react-native";
import type {
  FinanceExitInventoryView,
  FinanceRequestView,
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
}: {
  requests?: FinanceRequestView[];
  transfers?: TransferView[];
} = {}) {
  const api = {
    listMembershipTransfers: jest.fn(async () => ({ items: transfers, next_after: null })),
    cancelMembershipTransfer: jest.fn(async () => ({ ...transfer, state: "cancelled" as const })),
    readExitInventory: jest.fn(async () => inventory),
    listOwnExitCases: jest.fn(async () => ({ items: [], next_after: null })),
    readOwnExitCase: jest.fn(),
    withdrawMemberExit: jest.fn(),
    openTransferDispute: jest.fn(async () => ({
      dispute_id: "00000000-0000-4000-8000-000000000020",
      transfer_id: financeRequest.request_id,
      original_batch_id: financeRequest.journal_batch_id,
      destination_wallet_id: destinationWalletId,
      amount_minor: "2500",
      reason: "incorrect_recipient" as const,
      opened_at: "2026-12-14T10:00:00Z",
    })),
    readTransferDispute: jest.fn(),
    readTransferDisputeReview: jest.fn(),
    readTransferDisputeCompensation: jest.fn(),
  };
  mockSession.current = {
    audience: "client",
    state: {
      kind: "business",
      audience: "client",
      session: {
        session_id: "00000000-0000-4000-8000-000000000030",
        user_id: "00000000-0000-4000-8000-000000000031",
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
    proveBusinessTotp: jest.fn(async () => undefined),
    services: {
      releaseClientCases: api,
      finance: {
        readClientFinanceRequests: jest.fn(async () => ({ items: requests, next_cursor: null })),
      },
    },
  };
  return api;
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
    expect(screen.getByText(/New transfer destinations and your current membership revision/)).toBeTruthy();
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
    expect(screen.getByText(/A new exit request needs a fresh membership revision/)).toBeTruthy();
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
