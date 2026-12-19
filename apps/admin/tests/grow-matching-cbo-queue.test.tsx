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
