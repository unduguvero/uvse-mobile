import { fireEvent, render, waitFor } from "@testing-library/react-native";
import type { FinanceStatementItem } from "@undugu/contracts";
import { MobileAppearanceProvider } from "../../../packages/mobile-runtime/src/appearance";
import { FormerMemberLatePayoutCard } from "../../../packages/mobile-runtime/src/former-member-late-payout";
import { ApiError } from "../../../packages/api/src/client";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const mockSession = { current: undefined as unknown };
jest.mock("../../../packages/mobile-runtime/src/session", () => ({
  useMobileSession: () => mockSession.current,
}));

const entryId = "00000000-0000-4000-8000-000000000001";
const caseId = "00000000-0000-4000-8000-000000000002";
const digest = "a".repeat(64);
const credit: FinanceStatementItem = {
  entry_id: entryId,
  posted_at: "2026-12-15T10:30:00Z",
  direction: "credit",
  amount_minor: "102000",
  operation: "finance.withdrawal.reversal",
};
const quote = {
  credit_entry_id: entryId,
  gross_minor: "102000",
  principal_minor: "100000",
  fee_minor: "2000",
  currency: "KES" as const,
  destination_last_four: "5678",
  terms_sha256: digest,
};
const request = {
  ...quote,
  case_id: caseId,
  replaces_case_id: null,
  requested_at: "2026-12-18T10:00:00Z",
  state: "pending_review" as const,
  decided_at: null,
};

function makeApi() {
  return {
    quote: jest.fn(async () => quote),
    request: jest.fn(async () => request),
    read: jest.fn(async () => request),
    listBranch: jest.fn(),
    reviewBranchCase: jest.fn(),
  };
}

function setSession(api: ReturnType<typeof makeApi>) {
  mockSession.current = { audience: "client", services: { formerMemberLatePayouts: api } };
}

function withGate(value: string | undefined, callback: () => Promise<void>) {
  const before = process.env.EXPO_PUBLIC_UVSE_FORMER_MEMBER_LATE_PAYOUT;
  if (value === undefined) delete process.env.EXPO_PUBLIC_UVSE_FORMER_MEMBER_LATE_PAYOUT;
  else process.env.EXPO_PUBLIC_UVSE_FORMER_MEMBER_LATE_PAYOUT = value;
  return callback().finally(() => {
    if (before === undefined) delete process.env.EXPO_PUBLIC_UVSE_FORMER_MEMBER_LATE_PAYOUT;
    else process.env.EXPO_PUBLIC_UVSE_FORMER_MEMBER_LATE_PAYOUT = before;
  });
}

it("keeps the payout workflow hidden unless its sandbox gate is explicitly enabled", async () => {
  await withGate(undefined, async () => {
    const api = makeApi();
    setSession(api);
    const screen = await render(
      <MobileAppearanceProvider>
        <FormerMemberLatePayoutCard item={credit} accessToken={"A".repeat(43)} proofExpiresAt={Date.now() + 300_000} onReauthenticate={jest.fn()} />
      </MobileAppearanceProvider>,
    );
    expect(screen.queryByText(/Late credit/)).toBeNull();
    expect(api.quote).not.toHaveBeenCalled();
  });
});

it("quotes the one receipt and requests exactly its principal, fee, destination, digest, PIN, and recent-proof window", async () => {
  await withGate("1", async () => {
    const api = makeApi();
    setSession(api);
    const onReauthenticate = jest.fn();
    const screen = await render(
      <MobileAppearanceProvider>
        <FormerMemberLatePayoutCard item={credit} accessToken={"A".repeat(43)} proofExpiresAt={Date.now() + 300_000} onReauthenticate={onReauthenticate} />
      </MobileAppearanceProvider>,
    );
    await fireEvent.press(screen.getByRole("button", { name: "Open late-credit payout options" }));
    await fireEvent.changeText(screen.getByLabelText("Previously verified destination number"), "+254712345678");
    await fireEvent.press(screen.getByRole("button", { name: "Get exact late-credit payout quote" }));
    await waitFor(() => expect(api.quote).toHaveBeenCalledWith("A".repeat(43), entryId, { previously_verified_phone: "+254712345678" }));
    expect(await screen.findByText("Payout principal: KES 1,000.00")).toBeTruthy();
    expect(screen.getByText("Disclosed fee: KES 20.00")).toBeTruthy();
    expect(screen.getByText(/No immediate payout/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Submit exact late-credit request" }).props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(screen.getByRole("checkbox", { name: "I confirm these exact terms for this former-member credit." }));
    await fireEvent.changeText(screen.getByLabelText("Wallet PIN"), "123456");
    await fireEvent.press(screen.getByRole("button", { name: "Submit exact late-credit request" }));
    await waitFor(() => expect(api.request).toHaveBeenCalledWith("A".repeat(43), entryId, {
      previously_verified_phone: "+254712345678",
      terms_sha256: digest,
      wallet_pin: "123456",
    }));
    expect(await screen.findByText("Pending independent Branch Admin review")).toBeTruthy();
    expect(screen.getByText(/No money has been sent/)).toBeTruthy();
    expect(screen.queryByText(/payout complete/i)).toBeNull();
    expect(onReauthenticate).not.toHaveBeenCalled();
  });
});

it("keeps an uncertain request body fixed and checks status before an exact retry", async () => {
  await withGate("1", async () => {
    const api = makeApi();
    api.request.mockRejectedValueOnce(new Error("connection lost"));
    api.read
      .mockRejectedValueOnce(new Error("automatic status unavailable"))
      .mockRejectedValueOnce(new ApiError("not found", 404, "finance_exit_payout_unavailable", null));
    setSession(api);
    const screen = await render(
      <MobileAppearanceProvider>
        <FormerMemberLatePayoutCard item={credit} accessToken={"A".repeat(43)} proofExpiresAt={Date.now() + 300_000} onReauthenticate={jest.fn()} />
      </MobileAppearanceProvider>,
    );
    await fireEvent.press(screen.getByRole("button", { name: "Open late-credit payout options" }));
    await fireEvent.changeText(screen.getByLabelText("Previously verified destination number"), "+254712345678");
    await fireEvent.press(screen.getByRole("button", { name: "Get exact late-credit payout quote" }));
    await screen.findByText("Payout principal: KES 1,000.00");
    await fireEvent.press(screen.getByRole("checkbox", { name: "I confirm these exact terms for this former-member credit." }));
    await fireEvent.changeText(screen.getByLabelText("Wallet PIN"), "123456");
    await fireEvent.press(screen.getByRole("button", { name: "Submit exact late-credit request" }));
    await screen.findByRole("button", { name: "Retry exact late-credit request" });
    expect(api.read).toHaveBeenCalledWith("A".repeat(43), entryId);

    await fireEvent.press(screen.getByRole("button", { name: "Check late-credit payout status" }));
    await screen.findByText("No request is recorded yet for this receipt.");
    await fireEvent.press(screen.getByRole("button", { name: "Retry exact late-credit request" }));
    await waitFor(() => expect(api.request).toHaveBeenCalledTimes(2));
    expect(api.request.mock.calls[1]).toEqual(api.request.mock.calls[0]);
    expect(await screen.findByText("Pending independent Branch Admin review")).toBeTruthy();
  });
});
