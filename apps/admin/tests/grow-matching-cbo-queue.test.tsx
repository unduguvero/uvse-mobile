import React from "react";
import { fireEvent, render } from "@testing-library/react-native";
import { GrowMatchingCboReview } from "../../../packages/mobile-runtime/src/grow-matching-cbo-review";

const mockSession = {
  audience: "admin",
  state: {
    kind: "business",
    session: {
      audience: "admin", role: "branch_admin", organization_id: "selected-organization",
      session_id: "scoped-session", capabilities: ["finance.contribution.manage"],
    },
  },
  services: { growMatching: { readCboReviewQueue: jest.fn(), readCboClaimEvidence: jest.fn() } },
  proveBusinessTotp: jest.fn(),
};

jest.mock("../../../packages/mobile-runtime/src/session", () => ({ useMobileSession: () => mockSession }));

it("offers the queue only within the selected CBO workspace and requires authenticator confirmation", async () => {
  mockSession.proveBusinessTotp.mockResolvedValue({ verified: true });
  mockSession.services.growMatching.readCboReviewQueue.mockResolvedValue({ items: [], next_after: null });
  const screen = await render(<GrowMatchingCboReview />);
  expect(screen.queryByText("Open CBO claim queue")).toBeNull();
  expect(mockSession.services.growMatching.readCboReviewQueue).not.toHaveBeenCalled();

  mockSession.state.session.role = "cbo_admin";
  await screen.rerender(<GrowMatchingCboReview />);
  await fireEvent.press(screen.getByRole("button", { name: "Open CBO claim queue" }));
  expect(mockSession.services.growMatching.readCboReviewQueue).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "654321");
  await fireEvent.press(screen.getByRole("button", { name: "Verify and load matching claims" }));
  expect(await screen.findByText("No eligible matching claims on this page")).toBeTruthy();
  expect(mockSession.services.growMatching.readCboReviewQueue).toHaveBeenCalledWith(undefined, expect.any(AbortSignal));
}, 20_000);

it("shows the bound programme and milestone terms before evidence and labels the verified amount", async () => {
  mockSession.state.session.role = "cbo_admin";
  mockSession.proveBusinessTotp.mockResolvedValue({ verified: true });
  mockSession.services.growMatching.readCboReviewQueue.mockResolvedValue({
    items: [{
      program_id: "00000000-0000-4000-8000-000000000601",
      member_id: "00000000-0000-4000-8000-000000000602",
      claim: {
        claim_id: "00000000-0000-4000-8000-000000000603",
        milestone_id: "00000000-0000-4000-8000-000000000604",
        expense_minor: "1000",
        evidence_id: "00000000-0000-4000-8000-000000000605",
        evidence_sha256: "a".repeat(64),
        claim_sha256: "b".repeat(64),
        state: "submitted",
        eligible_minor: null,
        maximum_match_minor: null,
        submitted_at: "2026-12-15T10:00:00Z",
      },
      verification_context: {
        program_title: "Enterprise pilot",
        program_version: 1,
        eligibility: "Active members of the sponsoring Branch",
        milestone_code: "supplies",
        milestone_opens_at: "2026-12-15T08:00:00Z",
        milestone_closes_at: "2026-12-16T08:00:00Z",
        match_cap_bps: 5000,
        maximum_award_minor: "400",
      },
    }],
    next_after: null,
  });
  mockSession.services.growMatching.readCboClaimEvidence.mockResolvedValue({
    data: new Uint8Array([1, 2, 3]).buffer,
    mediaType: "image/png",
  });

  const screen = await render(<GrowMatchingCboReview />);
  await fireEvent.press(screen.getByRole("button", { name: "Open CBO claim queue" }));
  await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "654321");
  await fireEvent.press(screen.getByRole("button", { name: "Verify and load matching claims" }));
  await fireEvent.press(await screen.findByRole("button", { name: "Review matching claim" }));

  expect(screen.getByText("Enterprise pilot · Version 1")).toBeTruthy();
  expect(screen.getByText("Eligibility · Active members of the sponsoring Branch")).toBeTruthy();
  expect(screen.getByText("Milestone · supplies")).toBeTruthy();
  expect(screen.getByText(/^Matching window · /)).toBeTruthy();
  expect(screen.getByText("Match cap · 50% of verified eligible expenses")).toBeTruthy();
  expect(screen.getByText("Maximum award · KES 4.00")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Confirm CBO review" })).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: "View matching expense evidence" }));
  await fireEvent.changeText(screen.getByLabelText("Authenticator code for evidence"), "123456");
  await fireEvent.press(screen.getByRole("button", { name: "Open private image" }));

  const image = await screen.findByLabelText("matching expense evidence");
  fireEvent(image, "load");
  const amount = await screen.findByLabelText("Verified expense in KES");
  expect(amount.props.accessibilityLabel).toBe("Verified expense in KES");
});
