import { fireEvent, render, waitFor } from "@testing-library/react-native";
import type {
  AdminCommunityResponse,
  CollectiveGoalPlanDetails,
  ContributionAdminHistoryPage,
  InstallmentDetails,
  InstallmentQueue,
  InstallmentReceipt,
  ProgramView,
  SettlementReceipt,
} from "@undugu/contracts";
import { MobileAppearanceProvider } from "../../../packages/mobile-runtime/src/appearance";
import { ReleaseAdminCollectiveInstallments } from "../../../packages/mobile-runtime/src/release-admin-collective-installments";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const mockSession = { current: undefined as unknown };

jest.mock("../../../packages/mobile-runtime/src/session", () => ({
  useMobileSession: () => mockSession.current,
}));

jest.mock("../../../packages/mobile-runtime/src/private-finance-evidence", () => {
  const React = jest.requireActual<typeof import("react")>("react");
  const { Pressable, Text } = jest.requireActual<typeof import("react-native")>("react-native");
  return {
    PrivateFinanceEvidence: ({
      label,
      load,
      onViewed,
    }: {
      label: string;
      load: (signal: AbortSignal) => Promise<{ data: ArrayBuffer; mediaType: "image/jpeg" | "image/png" }>;
      onViewed?: () => void;
    }) => React.createElement(Pressable, {
      accessibilityRole: "button",
      accessibilityLabel: `View ${label}`,
      onPress: () => {
        const controller = new AbortController();
        void load(controller.signal).then(() => onViewed?.());
      },
    }, React.createElement(Text, null, `View ${label}`)),
  };
});

const organizationId = "00000000-0000-4000-8000-000000000201";
const goalId = "00000000-0000-4000-8000-000000000202";
const planId = "00000000-0000-4000-8000-000000000203";
const installmentId = "00000000-0000-4000-8000-000000000204";
const planEvidenceId = "00000000-0000-4000-8000-000000000205";
const installmentEvidenceId = "00000000-0000-4000-8000-000000000206";
const cycleId = "00000000-0000-4000-8000-000000000207";
const journalId = "00000000-0000-4000-8000-000000000208";
const digest = "a".repeat(64);
const evidenceDigest = "b".repeat(64);

const community: AdminCommunityResponse = {
  role: "group_leader",
  scope: {
    id: organizationId,
    kind: "group",
    name: "Mwangaza Group",
    parent_id: "00000000-0000-4000-8000-000000000209",
    state: "active",
    version: 1,
    contact_name: null,
    contact_email: null,
    contact_phone: null,
    contact_public: false,
  },
  organizations: [],
  next_cursor: null,
};

const goal: ProgramView = {
  program_id: goalId,
  scope_organization_id: organizationId,
  program_type: "organization_goal",
  funding_mode: "fixed_total",
  title: "Group water tank",
  target_minor: "300000",
  collected_minor: "125000",
  due_at: "2027-01-31T00:00:00Z",
  state: "active",
  version: 4,
  cycle_id: cycleId,
  cycle_version: 1,
  cycle_state: "active",
  cycle_number: 2,
};

const plan: CollectiveGoalPlanDetails = {
  goal_id: goalId,
  plan_id: planId,
  revision: 3,
  terms_digest: digest,
  organization_id: organizationId,
  organization_kind: "group",
  goal_version: 4,
  goal_target_minor: "300000",
  budget_minor: "100000",
  currency: "KES",
  beneficiary_identity_id: "00000000-0000-4000-8000-000000000210",
  beneficiary_membership_id: null,
  beneficiary_organization_id: null,
  purpose: "Water tank materials",
  objective: "Install a shared water tank.",
  starts_on: "2026-12-01",
  ends_on: "2027-01-31",
  evidence_refs: [{ reference_id: planEvidenceId, sha256: evidenceDigest }],
  approved_offices: ["chairperson", "secretary", "treasurer"],
  governance_state: "business_approved",
};

function installment(overrides: Partial<InstallmentDetails> = {}): InstallmentDetails {
  return {
    installment_id: installmentId,
    goal_id: goalId,
    plan_id: planId,
    plan_revision: 3,
    reservation_version: 1,
    amount_minor: "12500",
    state: "pending_financial_review",
    terms_digest: digest,
    requester_id: "00000000-0000-4000-8000-000000000211",
    installment_reference_id: "00000000-0000-4000-8000-000000000212",
    evidence_reference_id: installmentEvidenceId,
    evidence_sha256: evidenceDigest,
    purpose: "Pump and tank fittings",
    beneficiary_identity_id: plan.beneficiary_identity_id,
    beneficiary_organization_id: null,
    settled_at: null,
    journal_batch_id: null,
    ...overrides,
  };
}

const cycleHistory: ContributionAdminHistoryPage = {
  program_id: goalId,
  items: [{
    cycle: {
      cycle_id: cycleId,
      cycle_number: 2,
      cycle_state: "active",
      target_minor: "300000",
      collected_minor: "125000",
      due_at: "2027-01-31T00:00:00Z",
    },
    participants: [],
    participants_has_more: false,
  }],
  has_more: false,
  next_before_cycle_number: null,
};

function setup({
  audience = "admin",
  role = "group_leader",
  capabilities = ["finance.contribution.manage"],
  authorizedCommunity = community,
}: {
  audience?: "admin" | "client";
  role?: string;
  capabilities?: string[];
  authorizedCommunity?: AdminCommunityResponse;
} = {}) {
  let currentItem = installment();
  const readAdminCommunity = jest.fn(async () => authorizedCommunity);
  const readAdminGrowPrograms = jest.fn(async () => ({ items: [goal] }));
  const readAdminPlan = jest.fn(async () => plan);
  const readPlanEvidence = jest.fn(async () => ({ data: new Uint8Array([1, 2, 3]).buffer, mediaType: "image/png" as const }));
  const listAdminInstallments = jest.fn(async () => queue(currentItem));
  const readAdminInstallmentEvidence = jest.fn(async () => ({ data: new Uint8Array([1, 2, 3]).buffer, mediaType: "image/png" as const }));
  const decideAdminInstallment = jest.fn(async (): Promise<InstallmentReceipt> => {
    currentItem = installment({ state: "financially_approved", reservation_version: 2 });
    return {
      installment_id: installmentId,
      goal_id: goalId,
      plan_id: planId,
      plan_revision: 3,
      reservation_version: 2,
      amount_minor: "12500",
      state: "financially_approved",
      terms_digest: digest,
    };
  });
  const settleAdminInstallment = jest.fn(async (): Promise<SettlementReceipt> => {
    const receipt: SettlementReceipt = {
      installment_id: installmentId,
      goal_id: goalId,
      plan_id: planId,
      cycle_id: cycleId,
      journal_batch_id: journalId,
      amount_minor: "12500",
      currency: "KES",
      state: "posted",
      terms_digest: digest,
      posted_at: "2026-12-15T10:00:00Z",
    };
    currentItem = installment({
      state: "financially_approved",
      reservation_version: 2,
      settled_at: receipt.posted_at,
      journal_batch_id: receipt.journal_batch_id,
    });
    return receipt;
  });
  const readAdminGrowContributionHistory = jest.fn(async () => cycleHistory);
  const proveBusinessTotp = jest.fn(async () => true);
  const services = {
    community: { readAdminCommunity },
    finance: { readAdminGrowPrograms, readAdminGrowContributionHistory },
    collectiveGovernance: { readAdminPlan, readPlanEvidence },
    releaseAdminCollectiveInstallments: {
      listAdminInstallments,
      readAdminInstallmentEvidence,
      decideAdminInstallment,
      settleAdminInstallment,
    },
  };
  mockSession.current = {
    audience,
    state: {
      kind: "business",
      audience,
      session: {
        session_id: "00000000-0000-4000-8000-000000000213",
        user_id: "00000000-0000-4000-8000-000000000214",
        audience,
        purpose: "business",
        expires_at: "2099-01-01T00:00:00Z",
        role,
        organization_id: organizationId,
        organization_name: community.scope?.name ?? null,
        membership_id: null,
        assignment_id: "00000000-0000-4000-8000-000000000215",
        platform_grant_id: null,
        capabilities,
      },
    },
    services,
    proveBusinessTotp,
  };
  return {
    services,
    readAdminCommunity,
    readAdminGrowPrograms,
    readAdminPlan,
    readPlanEvidence,
    listAdminInstallments,
    readAdminInstallmentEvidence,
    decideAdminInstallment,
    settleAdminInstallment,
    readAdminGrowContributionHistory,
    proveBusinessTotp,
  };
}

function queue(item: InstallmentDetails): InstallmentQueue {
  const reserved = item.state === "pending_financial_review" || item.state === "financially_approved" ? item.amount_minor : "0";
  const settled = item.settled_at ? item.amount_minor : "0";
  return {
    items: [item],
    next_after: null,
    budget_plan_id: planId,
    budget_plan_revision: 3,
    budget_minor: "100000",
    reserved_minor: reserved,
    available_minor: String(100000 - Number(reserved)),
    settled_minor: settled,
  };
}

async function openScreen(openQueue = true) {
  const screen = await render(
    <MobileAppearanceProvider>
      <ReleaseAdminCollectiveInstallments format={(minor) => `KES ${(Number(minor) / 100).toFixed(2)}`} />
    </MobileAppearanceProvider>,
  );
  if (openQueue) await fireEvent.press(screen.getByRole("button", { name: "Open installment review queue" }));
  return screen;
}

type TestScreen = Awaited<ReturnType<typeof render>>;

async function openInstallmentReview(screen: TestScreen) {
  await waitFor(() => expect(screen.getByRole("button", { name: "Review installments" })).toBeTruthy());
  await fireEvent.press(screen.getByRole("button", { name: "Review installments" }));
  await waitFor(() => expect(screen.getByRole("button", { name: "Review installment details" })).toBeTruthy());
  await fireEvent.press(screen.getByRole("button", { name: "Review installment details" }));
}

async function viewAllEvidence(screen: TestScreen) {
  await fireEvent.press(screen.getByRole("button", { name: "View Business plan supporting image 1" }));
  await fireEvent.press(screen.getByRole("button", { name: "View Installment image" }));
}

describe("Admin collective goal installment review", () => {
  it("loads only the authorized Group goal and holds the decision until both private images are opened", async () => {
    const api = setup();
    const screen = await openScreen(false);
    expect(api.readAdminCommunity).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole("button", { name: "Open installment review queue" }));
    await waitFor(() => expect(api.readAdminCommunity).toHaveBeenCalledWith(undefined, 100, undefined, "group"));

    expect(screen.getByText("Mwangaza Group · Group Leader review scope")).toBeTruthy();
    await openInstallmentReview(screen);
    await waitFor(() => expect(api.listAdminInstallments).toHaveBeenCalledWith(goalId, planId, 3, undefined, 20, expect.any(AbortSignal)));
    expect(screen.queryByRole("button", { name: "Approve exact installment" })).toBeNull();
    expect(screen.getByText(/Open and inspect every plan image and the requested installment image/)).toBeTruthy();

    await viewAllEvidence(screen);
    await waitFor(() => expect(screen.getByRole("button", { name: "Approve exact installment" })).toBeTruthy());
    expect(api.readPlanEvidence).toHaveBeenCalledWith("admin", goalId, planId, planEvidenceId, expect.any(AbortSignal));
    expect(api.readAdminInstallmentEvidence).toHaveBeenCalledWith(
      goalId, planId, installmentId, installmentEvidenceId, expect.any(AbortSignal),
    );
    expect(screen.queryByText("00000000-0000-4000-8000-000000000211")).toBeNull();
  });

  it("records a fresh-TOTP approval and settles only against the discovered current cycle", async () => {
    const api = setup();
    const screen = await openScreen();
    await openInstallmentReview(screen);
    await viewAllEvidence(screen);

    await fireEvent.press(screen.getByRole("button", { name: "Approve exact installment" }));
    await fireEvent.press(screen.getByRole("checkbox", { name: /Confirm this exact approval after reviewing all evidence/ }));
    await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "123456");
    await fireEvent.press(screen.getByRole("button", { name: "Confirm exact action" }));

    await waitFor(() => expect(api.decideAdminInstallment).toHaveBeenCalledWith(
      goalId,
      planId,
      installmentId,
      { expected_version: 1, terms_digest: digest, decision: "approve" },
      expect.any(String),
      3,
    ));
    expect(api.proveBusinessTotp).toHaveBeenCalledWith("123456");
    await waitFor(() => expect(api.readAdminGrowContributionHistory).toHaveBeenCalledWith(goalId, undefined, 50));
    await waitFor(() => expect(screen.getByRole("button", { name: "Review current-cycle settlement" })).toBeTruthy());
    expect(screen.getByText("Current cycle · 2 · active")).toBeTruthy();

    await fireEvent.press(screen.getByRole("button", { name: "Review current-cycle settlement" }));
    expect(screen.getByText(/Confirm payment of this approved installment from the current contribution cycle/)).toBeTruthy();
    await fireEvent.press(screen.getByRole("checkbox", { name: /Confirm payment of this approved installment/ }));
    await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "654321");
    await fireEvent.press(screen.getByRole("button", { name: "Confirm exact action" }));

    await waitFor(() => expect(api.settleAdminInstallment).toHaveBeenCalledWith(
      goalId,
      planId,
      installmentId,
      { expected_version: 2, terms_digest: digest, cycle_id: cycleId },
      expect.any(String),
      3,
      "12500",
    ));
    expect(api.proveBusinessTotp).toHaveBeenLastCalledWith("654321");
    await waitFor(() => expect(screen.getByText("Settled")).toBeTruthy());
  });

  it("hides the integration from Client audience or Admins without the finance capability", async () => {
    setup({ audience: "client" });
    const clientScreen = await openScreen(false);
    expect(clientScreen.queryByText("Collective goal installments")).toBeNull();

    setup({ capabilities: [] });
    const unauthorizedScreen = await openScreen(false);
    expect(unauthorizedScreen.queryByText("Collective goal installments")).toBeNull();
  });

  it("rejects a community response that does not match the selected Admin organization", async () => {
    const mismatchedCommunity: AdminCommunityResponse = {
      ...community,
      scope: { ...community.scope!, id: "00000000-0000-4000-8000-000000000216" },
    };
    const api = setup({ authorizedCommunity: mismatchedCommunity });
    const screen = await openScreen();

    await waitFor(() => expect(screen.getByText(/current Admin organization and its authorized Grow catalogue could not be confirmed/)).toBeTruthy());
    expect(api.readAdminGrowPrograms).not.toHaveBeenCalled();
    expect(api.listAdminInstallments).not.toHaveBeenCalled();
  });
});
