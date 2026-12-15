import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import type {
  BranchTransferDestinations,
  FinanceOverviewResponse,
} from "@undugu/contracts";
import { MobileAppearanceProvider } from "../../../packages/mobile-runtime/src/appearance";
import { MobileBusinessHome } from "../../../packages/mobile-runtime/src/business-home";
import { MobileBusinessScreen } from "../../../packages/mobile-runtime/src/business-screens";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const mockSession = { current: undefined as unknown };

jest.mock("expo-crypto", () => ({
  randomUUID: jest.fn(() => "10000000-0000-4000-8000-000000000001"),
}));
jest.mock("../../../packages/mobile-runtime/src/session", () => ({
  useMobileSession: () => mockSession.current,
}));

const organizationA = "00000000-0000-4000-8000-0000000000a1";
const organizationB = "00000000-0000-4000-8000-0000000000b1";
const sessionId = "00000000-0000-4000-8000-000000000001";
const walletId = "00000000-0000-4000-8000-0000000000c1";

const overview: FinanceOverviewResponse = {
  wallet: {
    wallet_id: "00000000-0000-4000-8000-0000000000d1",
    account_number: "BRAN-CH00-0000-0001",
    owner_kind: "branch",
    organization_id: organizationA,
    organization_name: "North Branch",
    currency: "KES",
    posted_minor: "50000",
    held_minor: "0",
    available_minor: "50000",
    version: 1,
  },
  metrics: { period_days: 30, inflow_minor: "0", outflow_minor: "0" },
  items: [],
  next_cursor: null,
};

const pendingFinanceRequest = {
  request_id: "00000000-0000-4000-8000-0000000000f1",
  operation: "withdrawal" as const,
  source_wallet_id: "00000000-0000-4000-8000-0000000000d1",
  destination_wallet_id: null,
  destination_account_number: "MPESA-TEST-0001",
  allocations: [],
  source_organization_id: organizationA,
  amount_minor: "125000",
  platform_fee_minor: "3500",
  total_debit_minor: "128500",
  state: "pending_approval" as const,
  required_approvals: 1,
  completed_approvals: 0,
  approval_policy_version: 1,
  justification: "School transport support",
  journal_batch_id: null,
  created_at: "2026-12-15T08:00:00Z",
  expires_at: "2099-01-01T08:00:00Z",
  settled_at: null,
};

const destinationsA: BranchTransferDestinations = {
  organizations: [
    {
      wallet_id: walletId,
      account_number: "NORT-HCBO-0000-0101",
      organization_id: organizationA,
      organization_kind: "cbo",
      organization_name: "North CBO",
    },
  ],
  members: [],
  next_member_cursor: null,
};

function sessionForOrganization(organizationId: string) {
  return {
    audience: "admin",
    state: {
      kind: "business",
      audience: "admin",
      session: {
        session_id: sessionId,
        user_id: "00000000-0000-4000-8000-000000000002",
        audience: "admin",
        purpose: "business",
        expires_at: "2099-01-01T00:00:00Z",
        role: "branch_admin",
        organization_id: organizationId,
        organization_name: organizationId === organizationA ? "North Branch" : "South Branch",
        membership_id: null,
        assignment_id: `assignment-${organizationId}`,
        platform_grant_id: null,
        capabilities: ["organizations.read"],
      },
    },
    readFinance: async () => overview,
    readCommunity: async () => undefined,
    services: {
      finance: {
        readAdminBranchTransferDestinations: async () => destinationsA,
      },
    },
  };
}

describe("business finance scope changes", () => {
  it("keeps an approval inbox load error visible until a successful refresh", async () => {
    const session = sessionForOrganization(organizationA);
    const readAdminFinanceRequests = jest.fn()
      .mockRejectedValueOnce(new Error("Inbox response could not be read"))
      .mockResolvedValue({ items: [], next_cursor: null });
    mockSession.current = {
      ...session,
      state: { ...session.state, session: { ...session.state.session, role: "group_leader" } },
      readFinance: async () => ({
        ...overview,
        wallet: { ...overview.wallet, owner_kind: "group" },
      }),
      services: {
        finance: {
          readAdminFinanceRequests,
          readAdminFinanceReconciliation: async () => ({ items: [] }),
        },
      },
    };
    const view = await render(
      <MobileAppearanceProvider>
        <MobileBusinessScreen audience="admin" screen="finance" onNavigate={() => undefined} />
      </MobileAppearanceProvider>,
    );

    await waitFor(() => expect(readAdminFinanceRequests).toHaveBeenCalledWith(organizationA));
    await fireEvent.press(view.getByRole("button", {
      name: "Approvals. Review transfer and withdrawal requests in your assigned scope.",
    }));
    expect(await view.findByText("Finance approvals could not be loaded.")).toBeTruthy();
    expect(view.queryByText("No pending finance requests")).toBeNull();

    await fireEvent.press(view.getByRole("button", { name: "Refresh approvals" }));
    expect(await view.findByText("No pending finance requests")).toBeTruthy();
    expect(view.queryByText("Finance approvals could not be loaded.")).toBeNull();
  });

  it("shows scoped finance approval details before a decision", async () => {
    const session = sessionForOrganization(organizationA);
    mockSession.current = {
      ...session,
      state: {
        ...session.state,
        session: { ...session.state.session, role: "group_leader" },
      },
      readFinance: async () => ({
        ...overview,
        wallet: { ...overview.wallet, owner_kind: "group" },
      }),
      services: {
        finance: {
          readAdminFinanceRequests: async () => ({
            items: [pendingFinanceRequest],
            next_cursor: null,
          }),
          readAdminFinanceReconciliation: async () => ({ items: [] }),
        },
      },
    };
    const view = await render(
      <MobileAppearanceProvider>
        <MobileBusinessScreen
          audience="admin"
          screen="finance"
          initialFinanceAction="approvals"
          onNavigate={() => undefined}
        />
      </MobileAppearanceProvider>,
    );

    expect(await view.findByText("Requests needing review")).toBeTruthy();
    expect(await view.findByText("KES 1,250.00")).toBeTruthy();
    expect(view.getByText("Total source debit")).toBeTruthy();
    expect(view.getByText("KES 1,285.00")).toBeTruthy();
    expect(view.getByText("School transport support")).toBeTruthy();

    await fireEvent.press(view.getByRole("button", {
      name: "Review withdrawal for KES 1,250.00",
    }));
    expect(view.getByRole("button", { name: "Approve this finance request" })).toBeTruthy();
    expect(view.getByRole("button", { name: "Reject this finance request" })).toBeTruthy();
    expect(view.getByText("Request reference")).toBeTruthy();
  });

  it("hides a selected Branch destination when the next scope load fails", async () => {
    let activeOrganization = organizationA;
    const readAdminBranchTransferDestinations = jest.fn(async () => {
      if (activeOrganization === organizationB)
        throw new Error("The current Branch scope is unavailable.");
      return destinationsA;
    });

    mockSession.current = {
      ...sessionForOrganization(organizationA),
      services: {
        finance: { readAdminBranchTransferDestinations },
      },
    };
    const view = await render(
      <MobileAppearanceProvider>
        <MobileBusinessScreen
          audience="admin"
          screen="finance"
          onNavigate={() => undefined}
        />
      </MobileAppearanceProvider>,
    );

    await fireEvent.press(
      await waitFor(() => view.getByRole("button", {
        name: "Transfer. Transfer funds within your assigned Branch scope.",
      })),
    );
    const destination = await waitFor(() => view.getByRole("button", {
      name: /North CBO · CBO · Account NORT-HCBO-0000-0101/,
    }));
    await fireEvent.press(destination);
    await fireEvent.press(view.getByRole("button", { name: "Continue" }));
    expect(view.getByText("Destination: North CBO · Account NORT-HCBO-0000-0101")).toBeTruthy();

    activeOrganization = organizationB;
    mockSession.current = {
      ...sessionForOrganization(organizationB),
      services: {
        finance: { readAdminBranchTransferDestinations },
      },
    };
    await act(async () => {
      view.rerender(
        <MobileAppearanceProvider>
          <MobileBusinessScreen
            audience="admin"
            screen="finance"
            onNavigate={() => undefined}
          />
        </MobileAppearanceProvider>,
      );
    });

    await waitFor(() => expect(readAdminBranchTransferDestinations).toHaveBeenCalledTimes(2));
    await waitFor(() => {
      expect(view.queryByText(/North CBO/)).toBeNull();
      expect(view.queryByText(/NORT-HCBO-0000-0101/)).toBeNull();
    });
  });

  it("shows a role-scoped pending approval count on the Admin home", async () => {
    const readAdminFinanceRequests = jest.fn(async () => ({
      items: [pendingFinanceRequest],
      next_cursor: null,
    }));
    const workspace = {
      session: {
        ...sessionForOrganization(organizationA).state.session,
        role: "group_leader",
        capabilities: ["organizations.read", "finance.read"],
      },
      profile: {
        first_name: "Amina",
        middle_name: null,
        last_name: "Njeri",
        username: null,
      },
      kyc: { status: "not_started" },
      organizations: [{ id: organizationA, kind: "group", name: "North Group" }],
    };
    const onNavigate = jest.fn();
    mockSession.current = {
      audience: "admin",
      state: sessionForOrganization(organizationA).state,
      services: { finance: { readAdminFinanceRequests } },
      readWorkspace: async () => workspace,
      readFinance: async () => ({
        ...overview,
        wallet: { ...overview.wallet, owner_kind: "group" },
      }),
    };
    const view = await render(
      <MobileAppearanceProvider>
        <MobileBusinessHome onNavigate={onNavigate} />
      </MobileAppearanceProvider>,
    );

    expect(await view.findByText("1 request needs your review.")).toBeTruthy();
    expect(readAdminFinanceRequests).toHaveBeenCalledWith(organizationA);
    await fireEvent.press(view.getByRole("button", {
      name: "Review 1 pending finance request",
    }));
    expect(onNavigate).toHaveBeenCalledWith("finance", { financeAction: "approvals" });
  });
});
