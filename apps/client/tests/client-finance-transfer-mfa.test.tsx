import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { businessPair, createMemorySessionStorage } from "@undugu/auth";
import type {
  BusinessSessionResponse,
  FinanceOverviewResponse,
} from "@undugu/contracts";
import {
  MobileAppearanceProvider,
  MobileBusinessScreen,
  MobileSessionProvider,
  createMobileServices,
} from "@undugu/mobile-runtime";

jest.mock("expo-crypto", () => ({
  randomUUID: jest.fn(() => "10000000-0000-4000-8000-000000000001"),
}));
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  deleteItemAsync: jest.fn(async () => undefined),
  setItemAsync: jest.fn(async () => undefined),
}));

const userId = "00000000-0000-4000-8000-000000000002";
const membershipId = "00000000-0000-4000-8000-000000000004";
const groupWalletId = "00000000-0000-4000-8000-000000000095";
const destinationMemberId = "00000000-0000-4000-8000-000000000096";
const quoteId = "00000000-0000-4000-8000-000000000097";

const business: BusinessSessionResponse = {
  access_token: "B".repeat(43),
  token_type: "Bearer",
  refresh_token: `uvr1_${"R".repeat(43)}`,
  refresh_expires_at: "2099-01-02T00:00:00Z",
  refresh_absolute_expires_at: "2099-02-01T00:00:00Z",
  family_id: "00000000-0000-4000-8000-000000000007",
  session_id: "00000000-0000-4000-8000-000000000001",
  user_id: userId,
  audience: "client",
  purpose: "business",
  expires_at: "2099-01-01T00:00:00Z",
  role: "member",
  organization_id: "00000000-0000-4000-8000-000000000003",
  organization_name: "Ithaca Group",
  membership_id: membershipId,
  assignment_id: null,
  platform_grant_id: null,
  capabilities: ["organizations.read"],
  receipt_id: "00000000-0000-4000-8000-000000000006",
};

const businessSessionView = {
  session_id: business.session_id,
  user_id: business.user_id,
  audience: business.audience,
  purpose: business.purpose,
  expires_at: business.expires_at,
  role: business.role,
  organization_id: business.organization_id,
  organization_name: business.organization_name,
  membership_id: business.membership_id,
  assignment_id: business.assignment_id,
  platform_grant_id: business.platform_grant_id,
  capabilities: business.capabilities,
};

const financeOverview: FinanceOverviewResponse = {
  wallet: {
    wallet_id: "00000000-0000-4000-8000-000000000090",
    account_number: "A1B2-C3D4-E5F6-G7H8",
    owner_kind: "personal",
    organization_id: null,
    organization_name: null,
    currency: "KES",
    posted_minor: "20300",
    held_minor: "300",
    available_minor: "20000",
    version: 1,
  },
  metrics: { period_days: 30, inflow_minor: "2300", outflow_minor: "1200" },
  items: [],
  next_cursor: null,
};

it("proves fresh authenticator MFA before submitting an executive transfer request", async () => {
  const events: string[] = [];
  const requests: string[] = [];
  const services = createMobileServices("client", {
    baseUrl: "https://api.example",
    storage: createMemorySessionStorage(
      businessPair(business, { audience: "client", user_id: userId }, Date.now()),
    ),
    fetchImpl: async (input, init) => {
      const url = new URL(String(input));
      requests.push(url.pathname);
      if (url.pathname === "/api/v1/auth/session")
        return Response.json(businessSessionView);
      if (url.pathname === "/api/v1/client/finance")
        return Response.json(financeOverview);
      if (url.pathname === "/api/v1/client/finance/transfer-destinations")
        return Response.json({
          items: [{
            wallet_id: groupWalletId,
            account_number: "QA01-GROU-PWAL-LET1",
            organization_id: business.organization_id,
            organization_kind: "group",
            organization_name: "Ithaca Group",
            can_initiate: true,
          }],
        });
      if (url.pathname === "/api/v1/client/finance/recipients")
        return Response.json({
          items: [{
            member_id: destinationMemberId,
            display_name: "Athena Member",
            group_id: business.organization_id,
          }],
          next_cursor: null,
        });
      if (url.pathname === "/api/v1/client/finance/requests" && init?.method !== "POST")
        return Response.json({ items: [], next_cursor: null });
      if (url.pathname === "/api/v1/client/finance/quotes" && init?.method === "POST") {
        expect(JSON.parse(String(init.body))).toMatchObject({
          operation: "internal_transfer",
          source_wallet_id: groupWalletId,
          destination_member_id: destinationMemberId,
          amount_minor: "10000",
        });
        return Response.json({
          quote_id: quoteId,
          operation: "internal_transfer",
          currency: "KES",
          source_wallet_id: groupWalletId,
          destination_wallet_id: destinationMemberId,
          destination_account_number: "ATHN-MEMB-0000-0096",
          recipient_preview: null,
          amount_minor: "10000",
          platform_fee_minor: "0",
          provider_charge_minor: "0",
          total_debit_minor: "10000",
          fee_policy_version: 1,
          approval_policy_version: 1,
          required_source_approvals: 1,
          snapshot_digest: "d".repeat(64),
          state: "issued",
          created_at: "2026-11-22T00:00:00Z",
          expires_at: "2026-11-22T00:05:00Z",
        }, { status: 201 });
      }
      if (url.pathname === "/api/v1/security/client/totp/prove" && init?.method === "POST") {
        expect(JSON.parse(String(init.body))).toEqual({ code: "123456" });
        events.push("totp-proof");
        return Response.json({ verified: true });
      }
      if (url.pathname === "/api/v1/client/finance/requests" && init?.method === "POST") {
        expect(JSON.parse(String(init.body))).toEqual({
          quote_id: quoteId,
          wallet_pin: "123456",
          justification: null,
        });
        events.push("finance-request");
        return Response.json({
          request_id: "00000000-0000-4000-8000-000000000098",
          operation: "internal_transfer",
          source_wallet_id: groupWalletId,
          destination_wallet_id: destinationMemberId,
          source_organization_id: business.organization_id,
          amount_minor: "10000",
          platform_fee_minor: "0",
          total_debit_minor: "10000",
          state: "pending_approval",
          required_approvals: 1,
          completed_approvals: 0,
          approval_policy_version: 1,
          justification: null,
          journal_batch_id: null,
          created_at: "2026-11-22T00:00:00Z",
          expires_at: "2026-11-22T01:00:00Z",
          settled_at: null,
        }, { status: 201 });
      }
      if (url.pathname === "/api/v1/client/finance" && init?.method === "GET")
        return Response.json(financeOverview);
      throw new Error(`Unexpected finance screen request: ${url.pathname}`);
    },
  });
  const screen = await render(
    <MobileAppearanceProvider>
      <MobileSessionProvider audience="client" services={services}>
        <MobileBusinessScreen
          audience="client"
          screen="finance"
          onNavigate={jest.fn()}
        />
      </MobileSessionProvider>
    </MobileAppearanceProvider>,
  );

  await waitFor(() => expect(screen.getByText("Available balance")).toBeTruthy());
  await fireEvent.press(screen.getByRole("button", { name: /Send\./ }));
  await fireEvent.press(screen.getByRole("tab", { name: "Organization wallets" }));
  await fireEvent.press(
    screen.getByRole("button", { name: /Ithaca Group · Account QA01-GROU-PWAL-LET1/ }),
  );
  await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
  await fireEvent.press(screen.getByRole("button", { name: /Athena Member/ }));
  await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
  await fireEvent.changeText(screen.getByLabelText("Amount (KES)"), "100.00");
  await fireEvent.press(screen.getByRole("button", { name: "Review transfer" }));

  await waitFor(() => expect(screen.getByLabelText("Wallet PIN")).toBeTruthy());
  expect(screen.getByLabelText("Authenticator code")).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText("Wallet PIN"), "123456");
  expect(screen.getByRole("button", { name: "Request approval" })).toBeDisabled();
  await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "123456");
  await fireEvent.press(screen.getByRole("button", { name: "Request approval" }));

  await waitFor(() =>
    expect(screen.getByText("Request sent. The source organization approver must review it.")).toBeTruthy(),
  );
  expect(screen.queryByTestId("bottom-sheet-full")).toBeNull();
  expect(events).toEqual(["totp-proof", "finance-request"]);
  expect(requests).toContain("/api/v1/security/client/totp/prove");
  expect(requests).toContain("/api/v1/client/finance/requests");
  expect(requests.indexOf("/api/v1/security/client/totp/prove")).toBeLessThan(
    requests.lastIndexOf("/api/v1/client/finance/requests"),
  );
  await act(async () => {
    await services.sessionManager.clear();
  });
});
