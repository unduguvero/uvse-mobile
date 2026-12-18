import { fireEvent, render, waitFor } from "@testing-library/react-native";
import type { OpenApiOperations } from "@undugu/contracts";
import { MobileAppearanceProvider } from "../../../packages/mobile-runtime/src/appearance";
import { ReleaseAdminCases } from "../../../packages/mobile-runtime/src/release-admin-cases";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const mockSession = { current: undefined as unknown };
jest.mock("../../../packages/mobile-runtime/src/session", () => ({
  useMobileSession: () => mockSession.current,
}));

const branchId = "00000000-0000-4000-8000-000000000001";
const caseId = "00000000-0000-4000-8000-000000000002";
const entryId = "00000000-0000-4000-8000-000000000003";
const digest = "a".repeat(64);
type FormerMemberLatePayoutView = OpenApiOperations["/api/v1/admin/finance/branches/{branch_id}/former-member-late-payouts"]["get"]["responses"]["200"]["items"][number];
const payout: FormerMemberLatePayoutView = {
  case_id: caseId,
  credit_entry_id: entryId,
  gross_minor: "102000",
  principal_minor: "100000",
  fee_minor: "2000",
  currency: "KES",
  destination_last_four: "5678",
  terms_sha256: digest,
  replaces_case_id: null,
  requested_at: "2026-12-18T10:00:00Z",
  state: "pending_review",
  decided_at: null,
};

function withGate(value: string | undefined, callback: () => Promise<void>) {
  const before = process.env.EXPO_PUBLIC_UVSE_FORMER_MEMBER_LATE_PAYOUT;
  if (value === undefined) delete process.env.EXPO_PUBLIC_UVSE_FORMER_MEMBER_LATE_PAYOUT;
  else process.env.EXPO_PUBLIC_UVSE_FORMER_MEMBER_LATE_PAYOUT = value;
  return callback().finally(() => {
    if (before === undefined) delete process.env.EXPO_PUBLIC_UVSE_FORMER_MEMBER_LATE_PAYOUT;
    else process.env.EXPO_PUBLIC_UVSE_FORMER_MEMBER_LATE_PAYOUT = before;
  });
}

function setSession(role: string, capabilities: string[]) {
  const listBranch = jest.fn(async () => ({ items: [payout], next_after: null }));
  const reviewBranchCase = jest.fn(async () => ({ ...payout, state: "approved_awaiting_settlement" as const }));
  const proveBusinessTotp = jest.fn(async () => ({ verified: true }));
  mockSession.current = {
    audience: "admin",
    state: {
      kind: "business",
      session: {
        role,
        organization_id: branchId,
        organization_name: "Kawangware Branch",
        session_id: "00000000-0000-4000-8000-000000000004",
        user_id: "00000000-0000-4000-8000-000000000005",
        assignment_id: "00000000-0000-4000-8000-000000000006",
        capabilities,
      },
    },
    services: {
      formerMemberLatePayouts: { listBranch, reviewBranchCase },
      releaseAdminCases: {
        listBranchExitCases: jest.fn(async () => ({ items: [], next_after: null })),
        readBranchExitCase: jest.fn(),
        reviewMemberExit: jest.fn(),
      },
    },
    proveBusinessTotp,
  };
  return { listBranch, reviewBranchCase, proveBusinessTotp };
}

it("keeps the review tab hidden when its sandbox feature gate is off", async () => {
  await withGate(undefined, async () => {
    setSession("branch_admin", ["finance.contribution.manage"]);
    const screen = await render(<MobileAppearanceProvider><ReleaseAdminCases /></MobileAppearanceProvider>);
    expect(screen.queryByText("Former-member payouts")).toBeNull();
  });
});

it("exposes exact-term decisions only to a selected Branch Admin and leaves approved cases awaiting settlement", async () => {
  await withGate("1", async () => {
    const api = setSession("branch_admin", ["finance.contribution.manage"]);
    const screen = await render(<MobileAppearanceProvider><ReleaseAdminCases /></MobileAppearanceProvider>);
    await fireEvent.press(screen.getByRole("button", { name: "Former-member payouts" }));
    expect(api.listBranch).not.toHaveBeenCalled();
    await fireEvent.changeText(screen.getByLabelText("Authenticator code to load payout queue"), "123456");
    await fireEvent.press(screen.getByRole("button", { name: "Load scoped payout queue" }));
    await waitFor(() => expect(api.listBranch).toHaveBeenCalledWith(branchId, undefined, 30));
    await fireEvent.press(screen.getByRole("button", { name: "Approve exact terms" }));
    expect(await screen.findByText("Confirm independent Branch decision")).toBeTruthy();
    expect(screen.getByText("Gross credit: KES 1,020.00")).toBeTruthy();
    expect(screen.getByText("Principal: KES 1,000.00")).toBeTruthy();
    expect(screen.getByText("Disclosed fee: KES 20.00")).toBeTruthy();
    await fireEvent.press(screen.getByRole("checkbox", { name: "I independently reviewed and approved these exact case terms for this Branch." }));
    await fireEvent.changeText(screen.getByLabelText("Fresh authenticator code"), "654321");
    await fireEvent.press(screen.getByRole("button", { name: "Confirm payout approval" }));
    await waitFor(() => expect(api.reviewBranchCase).toHaveBeenCalledWith(branchId, caseId, {
      decision: "approved",
      terms_sha256: digest,
    }));
    expect(api.proveBusinessTotp).toHaveBeenCalledTimes(2);
    expect(await screen.findByText("Recorded: Approved, awaiting settlement")).toBeTruthy();
    expect(await screen.findByText(/No payment was sent/)).toBeTruthy();
  });
});

it("does not expose the Branch payout queue to a CBO Admin", async () => {
  await withGate("1", async () => {
    setSession("cbo_admin", ["finance.contribution.manage"]);
    const screen = await render(<MobileAppearanceProvider><ReleaseAdminCases /></MobileAppearanceProvider>);
    expect(screen.queryByText("Former-member payouts")).toBeNull();
  });
});
