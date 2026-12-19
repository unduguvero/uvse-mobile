import React from "react";
import { fireEvent, render } from "@testing-library/react-native";
import type { WelfareSettlementReceipt, WelfareUseView } from "@undugu/contracts";
import { WelfareBranchSettlement } from "../../../packages/mobile-runtime/src/welfare-branch-settlement";

const mockSession = {
  audience: "admin",
  state: {
    kind: "business",
    session: {
      audience: "admin", role: "branch_admin", organization_id: "selected-branch",
      session_id: "branch-session", capabilities: ["finance.contribution.manage"],
    },
  },
  services: { welfareDiscovery: {
    listBranchSettlementQueue: jest.fn(), readAdminUseCase: jest.fn(), settleBranchCase: jest.fn(),
  } },
  proveBusinessTotp: jest.fn(),
};
jest.mock("../../../packages/mobile-runtime/src/session", () => ({ useMobileSession: () => mockSession }));
jest.mock("../../../packages/mobile-runtime/src/idempotency", () => ({
  createMobileIdempotencyKey: () => "welfare-synthetic-settlement-key",
}));

const details: WelfareUseView = {
  kind: "payout",
  amount_minor: "10501",
  evidence_id: "00000000-0000-4000-8000-000000000501",
  evidence_sha256: "a".repeat(64),
  case_id: "00000000-0000-4000-8000-000000000502",
  proposal_id: "00000000-0000-4000-8000-000000000503",
  beneficiary_id: "00000000-0000-4000-8000-000000000504",
  case_sha256: "b".repeat(64),
  state: "approved",
  cbo_decision: "approved",
  branch_decision: "approved",
  requested_at: "2026-12-15T10:00:00Z",
  settled_at: null,
  journal_batch_id: null,
};
const groupId = "00000000-0000-4000-8000-000000000505";
const receipt: WelfareSettlementReceipt = {
  case_id: details.case_id,
  proposal_id: details.proposal_id,
  case_sha256: details.case_sha256,
  kind: details.kind,
  amount_minor: details.amount_minor,
  currency: "KES",
  state: "posted",
  journal_batch_id: "00000000-0000-4000-8000-000000000506",
  posted_at: "2026-12-15T15:00:00Z",
};

it("opens the exact approved case and reuses its request key after an uncertain settlement response", async () => {
  const api = mockSession.services.welfareDiscovery;
  mockSession.proveBusinessTotp.mockResolvedValue({ verified: true });
  api.listBranchSettlementQueue.mockResolvedValue({
    items: [{
      group_id: groupId, case_id: details.case_id, proposal_id: details.proposal_id, kind: details.kind,
      amount_minor: details.amount_minor, case_sha256: details.case_sha256, requested_at: details.requested_at,
    }],
    has_more: false, next_before_case_id: null,
  });
  api.readAdminUseCase.mockResolvedValue(details);
  api.settleBranchCase.mockRejectedValueOnce(new Error("Synthetic timeout")).mockResolvedValueOnce(receipt);
  const screen = await render(<WelfareBranchSettlement />);
  await fireEvent.press(screen.getByRole("button", { name: "Open welfare settlement queue" }));
  await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "654321");
  await fireEvent.press(screen.getByRole("button", { name: "Verify and load settlements" }));
  await fireEvent.press(await screen.findByRole("button", { name: "Review approved settlement" }));
  const approve = await screen.findByRole("button", { name: "Confirm payment" });
  expect(approve.props.accessibilityState.disabled).toBe(true);
  await fireEvent.press(screen.getByRole("checkbox", { name: "Release this exact payment to the verified beneficiary" }));
  await fireEvent.press(approve);
  const retry = await screen.findByRole("button", { name: "Retry this settlement" });
  expect(screen.queryByText("Welfare payment posted · KES 105.01")).toBeNull();
  await fireEvent.press(retry);
  expect(await screen.findByText("Welfare payment posted · KES 105.01")).toBeTruthy();
  expect(api.settleBranchCase.mock.calls.map((call) => call.slice(0, 3))).toEqual(
    [1, 2].map(() => [groupId, details, "welfare-synthetic-settlement-key"]),
  );
}, 20_000);
