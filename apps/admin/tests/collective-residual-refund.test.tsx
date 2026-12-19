import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import type { CollectiveResidualView } from "../../../packages/api/src/release-collective-governance";
import { CollectiveResidualRefund } from "../../../packages/mobile-runtime/src/collective-residual-refund";
import { CollectiveRefundQueue } from "../../../packages/mobile-runtime/src/collective-refund-queue";
import { formatGrowKes } from "../../../packages/mobile-runtime/src/grow-money";

const mockSession = {
  services: { collectiveGovernance: { readResidualQueue: jest.fn(), readResidual: jest.fn(), settleResidual: jest.fn() } },
  proveBusinessTotp: jest.fn(),
};
jest.mock("../../../packages/mobile-runtime/src/session", () => ({ useMobileSession: () => mockSession }));

const goal = {
  program_type: "organization_goal" as const,
  program_id: "00000000-0000-4000-8000-000000000701",
  residual_closeout_id: "00000000-0000-4000-8000-000000000702",
};
const ready: CollectiveResidualView = {
  goal_id: goal.program_id,
  closeout_id: goal.residual_closeout_id,
  cycle_id: "00000000-0000-4000-8000-000000000703",
  cycle_version: 4,
  terms_digest: "e".repeat(64),
  amount_minor: "10001",
  payer_count: 3,
  refund_count: 0,
  approved_offices: ["chairperson", "secretary", "treasurer"],
  available_offices: [],
  can_propose: false,
  can_settle: true,
  state: "ready_for_settlement",
  posted_at: null,
};

beforeEach(() => {
  jest.clearAllMocks();
  mockSession.proveBusinessTotp.mockResolvedValue({ verified: true });
});

it("needs a fresh proof and confirms the exact proportional return before posting", async () => {
  const api = mockSession.services.collectiveGovernance;
  api.readResidual.mockResolvedValue(ready);
  api.settleResidual.mockResolvedValue({ ...ready, state: "posted", can_settle: false, refund_count: 3, posted_at: "2026-12-15T14:00:00Z" });
  const screen = await render(<CollectiveResidualRefund goal={goal} audience="admin" format={formatGrowKes} />);
  await fireEvent.press(screen.getByRole("button", { name: "Review remaining goal funds" }));
  await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "111222");
  await fireEvent.press(screen.getByRole("button", { name: "Verify and load refund case" }));
  await fireEvent.press(await screen.findByRole("button", { name: "Review proportional refunds" }));
  expect(api.settleResidual).not.toHaveBeenCalled();
  expect(screen.getByText(`Return ${formatGrowKes(ready.amount_minor)} in proportion to eligible contributions from 3 original payers, with each share rounded to whole cents.`)).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "333444");
  await fireEvent.press(screen.getByRole("button", { name: "Confirm decision" }));
  await waitFor(() => expect(api.settleResidual).toHaveBeenCalledWith(
    goal.program_id, goal.residual_closeout_id, ready, expect.any(String),
  ));
  expect(await screen.findByText("Refunds posted")).toBeTruthy();
  expect(mockSession.proveBusinessTotp).toHaveBeenNthCalledWith(2, "333444");
});

it("withholds settlement when the selected assignment lacks exact authority", async () => {
  const api = mockSession.services.collectiveGovernance;
  api.readResidual.mockResolvedValue({ ...ready, can_settle: false });
  const screen = await render(<CollectiveResidualRefund goal={goal} audience="admin" format={formatGrowKes} />);
  await fireEvent.press(screen.getByRole("button", { name: "Review remaining goal funds" }));
  await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "111222");
  await fireEvent.press(screen.getByRole("button", { name: "Verify and load refund case" }));
  expect(await screen.findByText("Awaiting independent financial approval")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Review proportional refunds" })).toBeNull();
  expect(api.settleResidual).not.toHaveBeenCalled();
});

it("opens older exact Admin refund cases using the protected queue cursor", async () => {
  const api = mockSession.services.collectiveGovernance;
  const recentCloseout = "00000000-0000-4000-8000-000000000704";
  api.readResidualQueue.mockResolvedValueOnce({
    items: [{ ...ready, closeout_id: recentCloseout }], next_after: recentCloseout,
  }).mockResolvedValueOnce({ items: [ready], next_after: null });
  api.readResidual.mockResolvedValue(ready);
  const screen = await render(<CollectiveRefundQueue audience="admin" format={formatGrowKes} />);
  await fireEvent.press(screen.getByRole("button", { name: "Review collective goal refunds" }));
  expect(api.readResidualQueue).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "111222");
  await fireEvent.press(screen.getByRole("button", { name: "Verify and load eligible refunds" }));
  await fireEvent.press(await screen.findByRole("button", { name: "More refund cases" }));
  await fireEvent.press(await screen.findByRole("button", { name: `Review refund ${ready.closeout_id.slice(-8)}` }));
  await waitFor(() => expect(api.readResidual).toHaveBeenCalledWith("admin", ready.goal_id, ready.closeout_id, expect.any(AbortSignal)));
  expect(api.readResidualQueue).toHaveBeenNthCalledWith(2, "admin", recentCloseout, expect.any(AbortSignal));
  expect(await screen.findByRole("button", { name: "Review proportional refunds" })).toBeTruthy();
  expect(api.settleResidual).not.toHaveBeenCalled();
});
