import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import type { MatchingGrantView } from "@undugu/contracts";
import type { MatchingSponsorClaimPage } from "../../../packages/api/src/grow-matching-sponsor";
import { GrowMatchingSponsorGrant } from "../../../packages/mobile-runtime/src/grow-matching-sponsor-grant";

const mockSession = {
  services: { matchingSponsor: { readOffer: jest.fn(), approve: jest.fn(), settle: jest.fn() } },
  proveBusinessTotp: jest.fn(),
};
jest.mock("../../../packages/mobile-runtime/src/session", () => ({ useMobileSession: () => mockSession }));

const claim: MatchingSponsorClaimPage["items"][number] = {
  program_id: "00000000-0000-4000-8000-000000000501",
  claim_id: "00000000-0000-4000-8000-000000000502",
  claim_sha256: "a".repeat(64),
  version_id: "00000000-0000-4000-8000-000000000503",
  milestone_id: "00000000-0000-4000-8000-000000000504",
  verification_audit_id: "00000000-0000-4000-8000-000000000505",
  eligible_minor: "22000",
  maximum_match_minor: "5000",
  budget_state: "funded",
  available_budget_minor: "3200",
  grant_state: "ready",
  approved_amount_minor: null,
  approval_expires_at: null,
  settlement_ready: false,
  can_settle_with_selected_assignment: false,
  approval_sha256: null,
};
const approved: MatchingGrantView = {
  claim_id: claim.claim_id,
  approval_id: "00000000-0000-4000-8000-000000000506",
  approval_sha256: "b".repeat(64),
  amount_minor: "3000",
  currency: "KES",
  state: "approved",
  expires_at: "2026-12-31T10:00:00Z",
  journal_batch_id: null,
  posted_at: null,
};
const posted: MatchingGrantView = {
  ...approved,
  state: "posted",
  journal_batch_id: "00000000-0000-4000-8000-000000000507",
  posted_at: "2026-12-15T10:00:00Z",
};

it("enforces the sponsor budget and obtains a separate explicit payment confirmation after approval", async () => {
  const api = mockSession.services.matchingSponsor;
  api.readOffer.mockResolvedValue({ ...claim, renewable_approval_sha256: null });
  api.approve.mockResolvedValue(approved);
  api.settle.mockResolvedValue(posted);
  mockSession.proveBusinessTotp.mockResolvedValue({ verified: true });
  const onPaid = jest.fn();
  const screen = await render(<GrowMatchingSponsorGrant claim={claim} onPaid={onPaid} />);
  await fireEvent.press(screen.getByRole("button", { name: "Review grant approval" }));
  const amount = await screen.findByLabelText("Approved grant in KES");
  expect(amount.props.accessibilityLabel).toBe("Approved grant in KES");
  await fireEvent.changeText(amount, "40.00");
  expect(screen.getByRole("button", { name: "Confirm grant approval" }).props.accessibilityState.disabled).toBe(true);
  await fireEvent.changeText(amount, "30.00");
  await fireEvent.press(screen.getByRole("checkbox", { name: "Approve this exact grant from the restricted sponsor budget" }));
  expect(screen.getByRole("button", { name: "Confirm grant approval" }).props.accessibilityState.disabled).toBe(true);
  await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "654321");
  await fireEvent.press(screen.getByRole("button", { name: "Confirm grant approval" }));
  const pay = await screen.findByRole("button", { name: "Confirm grant payment" });
  expect(pay.props.accessibilityState.disabled).toBe(true);
  expect(api.approve).toHaveBeenCalledWith(claim.program_id, claim.claim_id, {
    claim_sha256: claim.claim_sha256,
    verification_audit_id: claim.verification_audit_id,
    amount_minor: 3000,
    renew_expired_approval_sha256: null,
  }, expect.any(AbortSignal));
  expect(api.settle).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole("checkbox", { name: "Pay this exact grant to the verified member" }));
  expect(pay.props.accessibilityState.disabled).toBe(true);
  await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "123456");
  await fireEvent.press(pay);
  await waitFor(() => expect(onPaid).toHaveBeenCalledWith(posted));
  expect(api.settle).toHaveBeenCalledWith(claim.program_id, claim.claim_id, approved.approval_sha256, expect.any(AbortSignal));
  expect(mockSession.proveBusinessTotp).toHaveBeenNthCalledWith(1, "654321");
  expect(mockSession.proveBusinessTotp).toHaveBeenNthCalledWith(2, "123456");
}, 20_000);
