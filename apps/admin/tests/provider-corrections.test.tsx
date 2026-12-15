import { fireEvent, render, waitFor } from "@testing-library/react-native";
import type { ProviderCorrection } from "../../../packages/api/src/provider-corrections";
import { ProviderCorrections } from "../../../packages/mobile-runtime/src/provider-corrections";

const mockList = jest.fn();
const mockDecide = jest.fn();
const mockProof = jest.fn();
const mockSession = {
  services: { providerCorrections: { list: mockList, decide: mockDecide } },
  proveBusinessTotp: mockProof,
};
jest.mock("../../../packages/mobile-runtime/src/session", () => ({
  useMobileSession: () => mockSession,
}));

const id = (value: number) => `00000000-0000-4000-8000-${String(value).padStart(12, "0")}`;
const proposed: ProviderCorrection = {
  correction_id: id(11),
  kind: "terminal_failure_hold_release",
  state: "proposed",
  version: 2,
  request_id: id(12),
  evidence_id: id(13),
  terms_sha256: "a".repeat(64),
  evidence_sha256: "b".repeat(64),
  amount_minor: "1234",
  platform_fee_minor: "0",
  wallet_account_id: id(17),
  currency: "KES",
  journal_lines: [],
  hold_id: id(14),
  proposed_by_id: id(15),
  decided_by_id: null,
  journal_batch_id: null,
  created_at: "2026-12-15T08:00:00Z",
};

beforeEach(() => {
  jest.clearAllMocks();
  mockProof.mockResolvedValue({ verified: true });
  mockList.mockImplementation(async (state: string) => ({
    items: state === "proposed" ? [proposed] : [],
    next_before: null,
    evidence_unavailable: [],
  }));
  mockDecide.mockResolvedValue({ ...proposed, state: "applied", version: 3, decided_by_id: id(16) });
});

async function openProposal(userId: string) {
  const screen = await render(<ProviderCorrections userId={userId} />);
  await fireEvent.press(screen.getByRole("button", { name: "Review provider corrections" }));
  expect(mockList).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByLabelText("Authenticator code for provider corrections"), "111222");
  await fireEvent.press(screen.getByRole("button", { name: "Verify and load corrections" }));
  await fireEvent.press(await screen.findByRole("button", { name: "Awaiting independent review" }));
  await fireEvent.press(await screen.findByRole("button", { name: `Review correction ${proposed.correction_id.slice(-8)}` }));
  return screen;
}

it("shows the held amount and evidence but withholds approval from the proposer", async () => {
  const screen = await openProposal(id(15));
  expect(screen.getByText(`Original hold ${proposed.hold_id}`)).toBeTruthy();
  expect(screen.getByText(`Original wallet account ${proposed.wallet_account_id}`)).toBeTruthy();
  expect(screen.getByText(`Evidence SHA-256 ${proposed.evidence_sha256}`)).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Approve exact correction" })).toBeNull();
  expect(mockDecide).not.toHaveBeenCalled();
});

it("requires another authenticator proof and approves the exact selected terms", async () => {
  const screen = await openProposal(id(16));
  await fireEvent.press(screen.getByRole("button", { name: "Approve exact correction" }));
  expect(mockDecide).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "333444");
  await fireEvent.press(screen.getByRole("button", { name: "Confirm decision" }));
  await waitFor(() => expect(mockDecide).toHaveBeenCalledWith(proposed, "approve", expect.any(String)));
  expect(mockProof).toHaveBeenNthCalledWith(2, "333444");
});
