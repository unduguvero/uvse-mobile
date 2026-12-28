import React from "react";
import { fireEvent, render } from "@testing-library/react-native";
import type { WelfareClientFundDiscoveryItem, WelfareContributionReceipt } from "@undugu/contracts";
import { ReleaseWelfare } from "../../../packages/mobile-runtime/src/release-welfare";

const mockSession = {
  audience: "client",
  state: {
    kind: "business",
    session: {
      audience: "client", role: "member", membership_id: "00000000-0000-4000-8000-000000000701",
      session_id: "welfare-client-session",
    },
  },
  services: { welfareDiscovery: {
    listClientFunds: jest.fn(),
    readClientDisclosure: jest.fn(),
    contribute: jest.fn(),
  } },
  proveBusinessTotp: jest.fn(),
};
jest.mock("../../../packages/mobile-runtime/src/session", () => ({ useMobileSession: () => mockSession }));
jest.mock("../../../packages/mobile-runtime/src/idempotency", () => ({
  createMobileIdempotencyKey: () => "welfare-contribution-idempotency-key",
}));

const fund: WelfareClientFundDiscoveryItem = {
  fund_id: "00000000-0000-4000-8000-000000000702",
  purpose: "medical",
  currency: "KES",
  target_minor: "500000",
  recognized_funding_minor: "10000",
  target_met: false,
  restricted_balance_minor: "10000",
  closes_at: "2027-01-10T20:59:59Z",
  state: "open",
  allow_partial_before_target: false,
  residual_handling: "case_specific_hold",
  residual_disposition: null,
  approval_roles: ["cbo_admin", "branch_admin"],
  disclosure_sha256: "a".repeat(64),
  beneficiary_verified: true,
};
const disclosure = {
  purpose: fund.purpose,
  fund_id: fund.fund_id,
  currency: "KES" as const,
  target_minor: fund.target_minor,
  recognized_funding_minor: fund.recognized_funding_minor,
  target_met: fund.target_met,
  restricted_balance_minor: fund.restricted_balance_minor,
  closes_at: fund.closes_at,
  state: fund.state,
  allow_partial_before_target: fund.allow_partial_before_target,
  residual_handling: fund.residual_handling,
  residual_disposition: fund.residual_disposition,
  approval_roles: fund.approval_roles,
  disclosure_sha256: fund.disclosure_sha256,
};
const receipt: WelfareContributionReceipt = {
  contribution_id: "00000000-0000-4000-8000-000000000703",
  fund_id: fund.fund_id,
  amount_minor: "2500",
  currency: "KES",
  disclosure_sha256: fund.disclosure_sha256,
  journal_batch_id: "00000000-0000-4000-8000-000000000704",
  posted_at: "2026-12-23T11:00:00Z",
};

beforeEach(() => jest.clearAllMocks());

it("contributes from the inline fund disclosure and retries the same reviewed amount, digest and idempotency key", async () => {
  mockSession.services.welfareDiscovery.listClientFunds.mockResolvedValue({ items: [fund], has_more: false, next_before_fund_id: null });
  mockSession.services.welfareDiscovery.readClientDisclosure.mockResolvedValue(disclosure);
  mockSession.proveBusinessTotp.mockResolvedValue({ verified: true });
  mockSession.services.welfareDiscovery.contribute.mockRejectedValueOnce(new Error("Synthetic timeout"))
    .mockResolvedValueOnce(receipt);
  const onContributed = jest.fn();
  const screen = await render(<ReleaseWelfare format={(minor) => `KES ${(Number(minor) / 100).toFixed(2)}`}
    onContributed={onContributed} />);

  await fireEvent.press(screen.getByRole("button", { name: "View welfare funds" }));
  await fireEvent.press(await screen.findByRole("button", { name: "View fund details" }));
  expect(await screen.findByText("Medical welfare fund")).toBeTruthy();
  expect(screen.queryByTestId("bottom-sheet-large")).toBeNull();
  expect(screen.queryByRole("button", { name: "Close bottom sheet" })).toBeNull();

  await fireEvent.changeText(screen.getByLabelText("Contribution in KES"), "25.00");
  await fireEvent.press(screen.getByRole("button", { name: "Review welfare contribution" }));
  expect(screen.getByText("KES 25.00 will move from your wallet to the designated medical welfare fund.")).toBeTruthy();
  expect(screen.getByText("Each payout requires independent CBO and Branch approval. The fund keeps any remaining balance for a decision under its disclosed terms.")).toBeTruthy();
  expect(mockSession.services.welfareDiscovery.contribute).not.toHaveBeenCalled();
  expect(screen.queryByTestId("bottom-sheet-large")).toBeNull();

  await fireEvent.changeText(screen.getByLabelText("Wallet PIN"), "123456");
  await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "654321");
  await fireEvent.press(screen.getByRole("button", { name: "Confirm welfare contribution" }));
  expect(await screen.findByText("The contribution outcome could not be confirmed. Retry this same contribution with a current code.")).toBeTruthy();
  expect(onContributed).not.toHaveBeenCalled();
  expect(screen.queryByTestId("bottom-sheet-large")).toBeNull();

  await fireEvent.changeText(screen.getByLabelText("Wallet PIN"), "123456");
  await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "987654");
  await fireEvent.press(screen.getByRole("button", { name: "Retry this contribution" }));
  expect(await screen.findByText("Private receipt · 00000000-0000-4000-8000-000000000703")).toBeTruthy();
  expect(mockSession.proveBusinessTotp).toHaveBeenCalledWith("987654");
  expect(mockSession.services.welfareDiscovery.contribute.mock.calls.map((call) => call.slice(0, 3))).toEqual(
    [1, 2].map(() => [fund.fund_id, {
      amount_minor: 2500, disclosure_sha256: fund.disclosure_sha256, wallet_pin: "123456",
    }, "welfare-contribution-idempotency-key"]),
  );
  expect(onContributed).toHaveBeenCalledTimes(1);
  expect(screen.queryByTestId("bottom-sheet-large")).toBeNull();
});

it("does not review a zero contribution", async () => {
  mockSession.services.welfareDiscovery.listClientFunds.mockResolvedValue({ items: [fund], has_more: false, next_before_fund_id: null });
  mockSession.services.welfareDiscovery.readClientDisclosure.mockResolvedValue(disclosure);
  const screen = await render(<ReleaseWelfare format={(minor) => minor} onContributed={jest.fn()} />);
  await fireEvent.press(screen.getByRole("button", { name: "View welfare funds" }));
  await fireEvent.press(await screen.findByRole("button", { name: "View fund details" }));
  await screen.findByLabelText("Contribution in KES");
  await fireEvent.changeText(screen.getByLabelText("Contribution in KES"), "0");
  expect(screen.getByRole("button", { name: "Review welfare contribution" }).props.accessibilityState.disabled).toBe(true);
  expect(mockSession.services.welfareDiscovery.contribute).not.toHaveBeenCalled();
});
