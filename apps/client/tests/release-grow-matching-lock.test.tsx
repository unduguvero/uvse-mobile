import React from "react";
import { fireEvent, render } from "@testing-library/react-native";
import { ClientGrowMatching } from "../../../packages/mobile-runtime/src/release-grow-matching";

const programId = "00000000-0000-4000-8000-000000000901";
const versionId = "00000000-0000-4000-8000-000000000902";
const milestoneId = "00000000-0000-4000-8000-000000000903";

const mockSession = {
  audience: "client",
  state: {
    kind: "business",
    session: {
      audience: "client",
      role: "member",
      membership_id: "00000000-0000-4000-8000-000000000904",
      session_id: "grow-inline-session",
    },
  },
  services: {
    growPrograms: {
      readCatalogue: jest.fn(),
      readEnrollments: jest.fn(),
    },
    growMatching: {
      readClientMilestones: jest.fn(),
      readClientClaims: jest.fn(),
    },
  },
  proveBusinessTotp: jest.fn(),
};

jest.mock("../../../packages/mobile-runtime/src/session", () => ({ useMobileSession: () => mockSession }));

it("keeps the claim form in the locked screen tree and preserves programme back navigation", async () => {
  const now = Date.now();
  const day = 24 * 60 * 60 * 1000;
  mockSession.services.growPrograms.readCatalogue.mockResolvedValue({
    items: [{ program_id: programId, title: "Grow enterprise pilot" }],
  });
  mockSession.services.growPrograms.readEnrollments.mockResolvedValue({
    items: [{ program_id: programId, title: "Grow enterprise pilot", state: "enrolled" }],
  });
  mockSession.services.growMatching.readClientMilestones.mockResolvedValue([{
    code: "supplies",
    opens_at: new Date(now - day).toISOString(),
    closes_at: new Date(now + day).toISOString(),
    cap_bps: 5000,
    maximum_award_minor: 50000,
    milestone_id: milestoneId,
    program_id: programId,
    version_id: versionId,
    terms_sha256: "a".repeat(64),
  }]);

  const screen = await render(<ClientGrowMatching />);
  await fireEvent.press(screen.getByRole("button", { name: "View matching milestones" }));
  await fireEvent.press(await screen.findByRole("button", { name: "View programme milestones" }));
  await fireEvent.press(await screen.findByRole("button", { name: "Start expense claim" }));

  expect(screen.getByLabelText("Total expense in KES")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Choose evidence image" })).toBeTruthy();
  expect(screen.getByText("Your matching claims")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "View matching milestones" })).toBeNull();
  expect(screen.queryByTestId("bottom-sheet-large")).toBeNull();
  expect(screen.queryByRole("button", { name: "Close bottom sheet" })).toBeNull();

  await fireEvent.press(screen.getByRole("button", { name: "Back to programmes" }));
  expect(await screen.findByRole("button", { name: "View programme milestones" })).toBeTruthy();
  expect(screen.queryByTestId("bottom-sheet-large")).toBeNull();
});
