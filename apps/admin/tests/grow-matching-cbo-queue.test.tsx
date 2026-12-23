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
  services: { growMatching: { readCboReviewQueue: jest.fn() } },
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

it("shows the claim's exact programme version, eligibility and milestone before evidence review", async () => {
  mockSession.state.session.role = "cbo_admin";
  mockSession.proveBusinessTotp.mockResolvedValue({ verified: true });
  mockSession.services.growMatching.readCboReviewQueue.mockResolvedValue({
    items: [{
      program_id: "programme",
      member_id: "member",
      claim: { claim_id: "synthetic-claim", expense_minor: "1000" },
      verification_context: {
        program_title: "Enterprise pilot",
        program_version: 1,
        eligibility: "Active members of the sponsoring Branch",
        milestone_code: "supplies",
        milestone_opens_at: "2026-12-23T08:00:00Z",
        milestone_closes_at: "2026-12-24T08:00:00Z",
        match_cap_bps: 5000,
        maximum_award_minor: "400",
      },
    }],
    next_after: null,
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
  expect(screen.getByRole("button", { name: "View matching expense evidence" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Confirm CBO review" })).toBeNull();
}, 20_000);
