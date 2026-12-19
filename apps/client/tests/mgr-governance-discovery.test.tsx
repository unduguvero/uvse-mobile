import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import type { BusinessSessionView, CboGuaranteeQueueItem, GroupPenaltyWaiverListItem } from "@undugu/contracts";
import { MgrCboGuaranteeWork } from "../../../packages/mobile-runtime/src/mgr-cbo-guarantee-work";
import { MgrPenaltyWaivers } from "../../../packages/mobile-runtime/src/mgr-penalty-waivers";

const groupId = "00000000-0000-4000-8000-000000000601";
const mockSession = {
  audience: "client",
  state: { kind: "business", session: { audience: "client", membership_id: groupId } as BusinessSessionView },
  services: {
    mgrGuarantee: { readWorkQueue: jest.fn(), readCommitment: jest.fn(), recordExecutiveVote: jest.fn() },
    mgrGovernance: { readPenaltyWaivers: jest.fn(), readPenaltyWaiver: jest.fn(), approvePenaltyWaiver: jest.fn() },
  },
  proveBusinessTotp: jest.fn(),
};
jest.mock("../../../packages/mobile-runtime/src/session", () => ({
  useMobileSession: () => mockSession,
}));

const item: CboGuaranteeQueueItem = {
  commitment_id: "00000000-0000-4000-8000-000000000602",
  obligation_id: "00000000-0000-4000-8000-000000000603",
  principal_minor: "15000",
  terms_sha256: "a".repeat(64),
  state: "pending_votes",
  office: "chairperson",
};
const waiver: GroupPenaltyWaiverListItem = {
  case_id: "00000000-0000-4000-8000-000000000604",
  group_id: groupId,
  assessment_id: "00000000-0000-4000-8000-000000000605",
  amount_minor: "3000",
  terms_digest: "b".repeat(64),
  approved_offices: ["treasurer"],
  available_offices: ["chairperson"],
  state: "pending",
  proposed_at: "2026-12-15T11:00:00Z",
  waived_at: null,
};

beforeEach(() => {
  jest.clearAllMocks();
  mockSession.proveBusinessTotp.mockResolvedValue({ verified: true });
});

it("keeps guarantee decisions unavailable when the written terms have changed", async () => {
  const api = mockSession.services.mgrGuarantee;
  api.readWorkQueue.mockResolvedValue({ items: [item], next_after: null });
  api.readCommitment.mockResolvedValue({ ...item, terms_sha256: "c".repeat(64), agreement_text: "Synthetic agreement." });
  const screen = await render(<MgrCboGuaranteeWork office="chairperson" />);
  await fireEvent.press(screen.getByRole("button", { name: "Open guarantee queue" }));
  await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "654321");
  await fireEvent.press(screen.getByRole("button", { name: "Verify and load guarantees" }));
  await fireEvent.press(await screen.findByRole("button", { name: "Review guarantee" }));
  expect(await screen.findByText("The written agreement or current decision authority could not be confirmed.")).toBeTruthy();
  expect(screen.queryByText("Synthetic agreement.")).toBeNull();
  expect(screen.queryByRole("button", { name: "Review executive approval" })).toBeNull();
  expect(api.recordExecutiveVote).not.toHaveBeenCalled();
});

it("reads the exact waiver reason and casts only the server-authorized substitute seat with TOTP", async () => {
  const api = mockSession.services.mgrGovernance;
  const reason = "Synthetic case reason";
  api.readPenaltyWaivers.mockResolvedValue({ items: [waiver], next_before: null });
  api.readPenaltyWaiver.mockResolvedValue({ ...waiver, reason });
  api.approvePenaltyWaiver.mockResolvedValue({ ...waiver, approved_offices: ["treasurer", "chairperson"] });
  const screen = await render(<MgrPenaltyWaivers groupId={groupId} executiveOffice={null} />);
  await fireEvent.press(screen.getByRole("button", { name: "Open waiver cases" }));
  const start = await screen.findByRole("button", { name: `Review waiver ${waiver.case_id.slice(-8)}` });
  expect(screen.queryByText(reason)).toBeNull();
  await fireEvent.press(start);
  expect(await screen.findByText(reason)).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Review Secretary waiver approval" })).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: "Review Chairperson waiver approval" }));
  expect(api.approvePenaltyWaiver).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "654321");
  await fireEvent.press(screen.getByRole("button", { name: "Confirm decision" }));
  await waitFor(() => expect(api.approvePenaltyWaiver).toHaveBeenCalledWith(groupId, waiver.case_id, {
    office: "chairperson", terms_digest: waiver.terms_digest, approve: true,
  }, expect.any(String)));
  expect(mockSession.proveBusinessTotp).toHaveBeenCalledWith("654321");
});
