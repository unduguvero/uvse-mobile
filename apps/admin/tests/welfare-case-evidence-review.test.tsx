import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import type { WelfareUseView } from "@undugu/contracts";
import { View } from "react-native";
import { WelfareCaseEvidenceReview } from "../../../packages/mobile-runtime/src/welfare-case-evidence-review";

const mockSession = {
  services: { welfareDiscovery: { readAdminCaseEvidence: jest.fn(), decideAdminCase: jest.fn() } },
  proveBusinessTotp: jest.fn(),
};
jest.mock("../../../packages/mobile-runtime/src/session", () => ({ useMobileSession: () => mockSession }));

const details: WelfareUseView = {
  kind: "payout",
  amount_minor: "1001",
  evidence_id: "00000000-0000-4000-8000-000000000501",
  evidence_sha256: "a".repeat(64),
  case_id: "00000000-0000-4000-8000-000000000502",
  proposal_id: "00000000-0000-4000-8000-000000000503",
  beneficiary_id: "00000000-0000-4000-8000-000000000504",
  case_sha256: "b".repeat(64),
  state: "pending",
  cbo_decision: null,
  branch_decision: null,
  requested_at: "2026-12-15T10:00:00Z",
  settled_at: null,
  journal_batch_id: null,
};
const groupId = "00000000-0000-4000-8000-000000000505";

it("requires the scoped private image to render and records approval against the exact case digest", async () => {
  const api = mockSession.services.welfareDiscovery;
  mockSession.proveBusinessTotp.mockResolvedValue({ verified: true });
  api.readAdminCaseEvidence.mockResolvedValue({
    data: new Uint8Array([1, 2, 3]).buffer, mediaType: "image/png",
  });
  const recorded = { ...details, cbo_decision: "approved" as const };
  api.decideAdminCase.mockResolvedValue(recorded);
  const onRecorded = jest.fn();
  const screen = await render(
    <View><WelfareCaseEvidenceReview groupId={groupId} details={details} side="cbo" onRecorded={onRecorded} /></View>,
  );
  const approve = () => screen.getByRole("button", { name: "Review approval" });
  expect(approve().props.accessibilityState.disabled).toBe(true);
  await fireEvent.press(screen.getByRole("button", { name: "View welfare case evidence" }));
  await fireEvent.changeText(screen.getByLabelText("Authenticator code for evidence"), "654321");
  await fireEvent.press(screen.getByRole("button", { name: "Open private image" }));
  const image = await screen.findByLabelText("welfare case evidence");
  expect(approve().props.accessibilityState.disabled).toBe(true);
  await fireEvent(image, "load");
  await fireEvent.press(approve());
  await fireEvent.press(screen.getByRole("button", { name: "Confirm welfare approval" }));
  await waitFor(() => expect(onRecorded).toHaveBeenCalledWith(recorded));
  expect(api.readAdminCaseEvidence).toHaveBeenCalledWith(groupId, details.proposal_id, details.case_id, expect.any(AbortSignal));
  expect(api.decideAdminCase).toHaveBeenCalledWith(groupId, details.proposal_id, details.case_id, {
    case_sha256: details.case_sha256, decision: "approved",
  }, expect.any(AbortSignal));
}, 20_000);
