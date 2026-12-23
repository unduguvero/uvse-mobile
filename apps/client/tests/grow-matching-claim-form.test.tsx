import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import type { MatchingClaimView, MatchingMilestoneView } from "@undugu/contracts";
import { GrowMatchingClaimForm } from "../../../packages/mobile-runtime/src/grow-matching-claim-form";

const mockSession = {
  services: { growMatching: { uploadClientClaimEvidence: jest.fn(), submitClientClaim: jest.fn() } },
  proveBusinessTotp: jest.fn(),
};
const mockPickPrivateDocument = jest.fn();
jest.mock("../../../packages/mobile-runtime/src/session", () => ({ useMobileSession: () => mockSession }));
jest.mock("../../../packages/mobile-runtime/src/private-document", () => ({
  pickPrivateDocument: () => mockPickPrivateDocument(),
}));
jest.mock("../../../packages/mobile-runtime/src/idempotency", () => ({
  createMobileIdempotencyKey: () => "grow-claim-synthetic-key-001",
}));

const milestone: MatchingMilestoneView = {
  code: "equipment",
  opens_at: "2026-12-01T00:00:00Z",
  closes_at: "2026-12-31T00:00:00Z",
  cap_bps: 5000,
  maximum_award_minor: 50000,
  milestone_id: "00000000-0000-4000-8000-000000000201",
  program_id: "00000000-0000-4000-8000-000000000202",
  version_id: "00000000-0000-4000-8000-000000000203",
  terms_sha256: "a".repeat(64),
};
const evidence = {
  evidence_id: "00000000-0000-4000-8000-000000000204",
  evidence_sha256: "b".repeat(64),
};
const receipt: MatchingClaimView = {
  ...evidence,
  claim_id: "00000000-0000-4000-8000-000000000205",
  milestone_id: milestone.milestone_id,
  expense_minor: "1001",
  claim_sha256: "c".repeat(64),
  state: "submitted",
  eligible_minor: null,
  maximum_match_minor: null,
  submitted_at: "2026-12-15T15:00:00Z",
};

it("binds the upload and retries an uncertain claim with the same terms, amount and key", async () => {
  const pixels = new Uint8Array([1, 2, 3, 4]);
  mockPickPrivateDocument.mockResolvedValue({ contentType: "image/png", body: pixels.buffer });
  mockSession.proveBusinessTotp.mockResolvedValue({ verified: true });
  const { uploadClientClaimEvidence, submitClientClaim } = mockSession.services.growMatching;
  uploadClientClaimEvidence.mockResolvedValue(evidence);
  submitClientClaim.mockRejectedValueOnce(new Error("Synthetic outage")).mockResolvedValueOnce(receipt);
  const onSubmitted = jest.fn();
  const screen = await render(<GrowMatchingClaimForm milestone={milestone} onSubmitted={onSubmitted} />);
  await fireEvent.changeText(screen.getByLabelText("Total expense in KES"), "10.01");
  expect(screen.getByLabelText("Total expense in KES").props.accessibilityLabel).toBe("Total expense in KES");
  await fireEvent.press(screen.getByRole("button", { name: "Choose evidence image" }));
  await fireEvent.press(screen.getByRole("button", { name: "Review expense claim" }));
  expect(uploadClientClaimEvidence).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "654321");
  await fireEvent.press(screen.getByRole("button", { name: "Submit expense claim" }));
  await screen.findByText("Submission could not be confirmed. Retry the same claim or check your claim history.");
  expect(pixels).toEqual(new Uint8Array([0, 0, 0, 0]));
  expect(onSubmitted).not.toHaveBeenCalled();

  await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "876543");
  await fireEvent.press(screen.getByRole("button", { name: "Retry this claim" }));
  await waitFor(() => expect(onSubmitted).toHaveBeenCalledWith(receipt));
  expect(uploadClientClaimEvidence).toHaveBeenCalledTimes(1);
  expect(submitClientClaim.mock.calls.map((call) => call.slice(0, 4))).toEqual(
    [1, 2].map(() => [
      milestone.program_id,
      milestone.milestone_id,
      { terms_sha256: milestone.terms_sha256, expense_minor: 1001, ...evidence },
      "grow-claim-synthetic-key-001",
    ]),
  );
});
