import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import type { ProviderPayoutCost } from "../../../packages/api/src/runtime-schemas";
import { ProviderPayoutCosts } from "../../../packages/mobile-runtime/src/provider-payout-costs";

const mockSession = {
  services: { finance: { readProviderPayoutCosts: jest.fn(), postProviderPayoutCost: jest.fn() } },
  proveBusinessTotp: jest.fn(),
};
jest.mock("../../../packages/mobile-runtime/src/session", () => ({ useMobileSession: () => mockSession }));

const batchId = "00000000-0000-4000-8000-000000000801";
const cost: ProviderPayoutCost = {
  statement_line_id: "00000000-0000-4000-8000-000000000802",
  line_number: 3,
  receipt_suffix: "T8Z5",
  evidence_sha256: "e".repeat(64),
  amount_minor: "125",
  currency: "KES",
  state: "pending_review",
  can_post: true,
  journal_batch_id: null,
};

beforeEach(() => {
  jest.clearAllMocks();
  mockSession.proveBusinessTotp.mockResolvedValue({ verified: true });
});

it("opens the Platform review with TOTP and posts only the confirmed exact charge", async () => {
  const api = mockSession.services.finance;
  api.readProviderPayoutCosts.mockResolvedValue([cost]);
  api.postProviderPayoutCost.mockResolvedValue({
    ...cost, state: "posted", can_post: false, journal_batch_id: "00000000-0000-4000-8000-000000000803",
  });
  const screen = await render(<ProviderPayoutCosts batchId={batchId} close={jest.fn()} />);
  expect(api.readProviderPayoutCosts).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "111222");
  await fireEvent.press(screen.getByRole("button", { name: "Verify and load statement costs" }));
  await fireEvent.press(await screen.findByRole("button", { name: "Review provider expense" }));
  expect(screen.getByText(/exact KES 1\.25 provider charge on line 3/)).toBeTruthy();
  expect(api.postProviderPayoutCost).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "333444");
  await fireEvent.press(screen.getByRole("button", { name: "Confirm decision" }));
  await waitFor(() => expect(api.postProviderPayoutCost).toHaveBeenCalledWith(batchId, cost, expect.any(String)));
  expect(await screen.findByText(/Expense posted/)).toBeTruthy();
  expect(mockSession.proveBusinessTotp).toHaveBeenNthCalledWith(2, "333444");
});

it("shows reconciled evidence without posting authority", async () => {
  mockSession.services.finance.readProviderPayoutCosts.mockResolvedValue([{ ...cost, can_post: false }]);
  const screen = await render(<ProviderPayoutCosts batchId={batchId} close={jest.fn()} />);
  await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "111222");
  await fireEvent.press(screen.getByRole("button", { name: "Verify and load statement costs" }));
  expect(await screen.findByText(/Awaiting independent review/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Review provider expense" })).toBeNull();
});
