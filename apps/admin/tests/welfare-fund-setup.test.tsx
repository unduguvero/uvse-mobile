import React from "react";
import { fireEvent, render } from "@testing-library/react-native";
import type { WelfareFundProposalView, WelfareFundView } from "@undugu/contracts";
import { OpenWelfareProposal, WelfareFundSetup } from "../../../packages/mobile-runtime/src/welfare-fund-setup";

const mockSession = {
  services: { welfareDiscovery: {
    listAdminProposalBeneficiaries: jest.fn(),
    uploadAdminProposalEvidence: jest.fn(),
    proposeAdminFund: jest.fn(),
    openAdminFund: jest.fn(),
    readAdminProposalEvidence: jest.fn(),
  } },
  proveBusinessTotp: jest.fn(),
};
const mockPickPrivateDocument = jest.fn();
jest.mock("../../../packages/mobile-runtime/src/session", () => ({ useMobileSession: () => mockSession }));
jest.mock("../../../packages/mobile-runtime/src/private-document", () => ({
  pickPrivateDocument: () => mockPickPrivateDocument(),
}));
jest.mock("../../../packages/mobile-runtime/src/idempotency", () => ({
  createMobileIdempotencyKey: () => "welfare-proposal-idempotency-key",
}));

const groupId = "00000000-0000-4000-8000-000000000601";
const beneficiary = {
  beneficiary_id: "00000000-0000-4000-8000-000000000602",
  beneficiary_membership_id: "00000000-0000-4000-8000-000000000603",
  display_name: "Amina Njeri",
};
const evidence = {
  evidence_id: "00000000-0000-4000-8000-000000000604",
  evidence_sha256: "a".repeat(64),
};
const proposal: WelfareFundProposalView = {
  ...beneficiary,
  purpose: "medical",
  target_minor: "125050",
  closes_at: "2027-01-10T20:59:59.000Z",
  allow_partial_before_target: false,
  allow_residual_beneficiary_payout: false,
  ...evidence,
  proposal_id: "00000000-0000-4000-8000-000000000605",
  group_id: groupId,
  cbo_id: "00000000-0000-4000-8000-000000000606",
  branch_id: "00000000-0000-4000-8000-000000000607",
  terms_sha256: "b".repeat(64),
  proposed_at: "2026-12-23T10:00:00Z",
  state: "proposed",
  residual_handling: "case_specific_hold",
  residual_terms_sha256: null,
};
const fund: WelfareFundView = {
  proposal_id: proposal.proposal_id,
  group_id: groupId,
  terms_sha256: proposal.terms_sha256,
  state: "open",
  currency: "KES",
  target_minor: proposal.target_minor,
  recognized_funding_minor: "0",
  target_met: false,
  restricted_balance_minor: "0",
  closes_at: proposal.closes_at,
  closed_at: null,
};

beforeEach(() => {
  jest.clearAllMocks();
});

it("verifies beneficiary access for the selected Group and submits the exact reviewed terms after private evidence upload", async () => {
  const pixels = new Uint8Array([9, 8, 7, 6]);
  const date = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const [year, month, day] = date.split("-").map(Number) as [number, number, number];
  const closesAt = new Date(Date.UTC(year, month - 1, day, 20, 59, 59)).toISOString();
  mockSession.proveBusinessTotp.mockResolvedValue({ verified: true });
  mockSession.services.welfareDiscovery.listAdminProposalBeneficiaries.mockResolvedValue({ items: [beneficiary], next_cursor: null });
  mockSession.services.welfareDiscovery.uploadAdminProposalEvidence.mockResolvedValue(evidence);
  mockSession.services.welfareDiscovery.proposeAdminFund.mockRejectedValueOnce(new Error("Synthetic timeout"))
    .mockResolvedValueOnce(proposal);
  mockPickPrivateDocument.mockResolvedValue({ contentType: "image/png", body: pixels.buffer });
  const onChanged = jest.fn();
  const screen = await render(<WelfareFundSetup groupId={groupId} onChanged={onChanged} />);

  await fireEvent.press(screen.getByRole("button", { name: "Propose welfare fund" }));
  expect(mockSession.services.welfareDiscovery.listAdminProposalBeneficiaries).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByLabelText("Authenticator code for beneficiaries"), "123456");
  await fireEvent.press(screen.getByRole("button", { name: "Verify and load beneficiaries" }));
  expect(await screen.findByRole("button", { name: "Amina Njeri" })).toBeTruthy();
  expect(mockSession.proveBusinessTotp).toHaveBeenCalledWith("123456");
  expect(mockSession.services.welfareDiscovery.listAdminProposalBeneficiaries).toHaveBeenCalledWith(
    groupId, undefined, expect.any(AbortSignal),
  );
  await fireEvent.press(screen.getByRole("button", { name: "Amina Njeri" }));

  await fireEvent.changeText(screen.getByLabelText("Target in KES"), "1250.50");
  await fireEvent.changeText(screen.getByLabelText("Deadline (YYYY-MM-DD)"), date);
  await fireEvent.press(screen.getByRole("button", { name: "Choose proposal evidence image" }));
  await fireEvent.press(screen.getByRole("button", { name: "Review welfare proposal" }));
  expect(screen.getByText("Target · KES 1,250.50")).toBeTruthy();
  expect(screen.getByText(`Deadline · ${date} at the end of the Nairobi calendar day`)).toBeTruthy();
  expect(mockSession.services.welfareDiscovery.uploadAdminProposalEvidence).not.toHaveBeenCalled();

  await fireEvent.changeText(screen.getByLabelText("Authenticator code for proposal"), "654321");
  await fireEvent.press(screen.getByRole("button", { name: "Submit welfare proposal" }));
  expect(await screen.findByText("The proposal could not be confirmed. Retry the exact reviewed proposal, or check it in Group welfare funds.")).toBeTruthy();
  expect(pixels).toEqual(new Uint8Array([0, 0, 0, 0]));
  await fireEvent.changeText(screen.getByLabelText("Authenticator code for proposal"), "765432");
  await fireEvent.press(screen.getByRole("button", { name: "Retry this proposal" }));
  expect(await screen.findByRole("button", { name: "Review opening" })).toBeTruthy();

  const terms = {
    beneficiary_id: beneficiary.beneficiary_id,
    beneficiary_membership_id: beneficiary.beneficiary_membership_id,
    purpose: "medical",
    target_minor: "125050",
    closes_at: closesAt,
    allow_partial_before_target: false,
    allow_residual_beneficiary_payout: false,
  };
  expect(mockSession.services.welfareDiscovery.uploadAdminProposalEvidence).toHaveBeenCalledTimes(1);
  expect(mockSession.services.welfareDiscovery.uploadAdminProposalEvidence).toHaveBeenCalledWith(
    groupId, terms, { contentType: "image/png", body: expect.any(ArrayBuffer) }, "welfare-proposal-idempotency-key", expect.any(AbortSignal),
  );
  expect(mockSession.services.welfareDiscovery.proposeAdminFund.mock.calls.map((call) => call.slice(0, 3))).toEqual(
    [1, 2].map(() => [groupId, { ...terms, ...evidence }, "welfare-proposal-idempotency-key"]),
  );
  expect(onChanged).toHaveBeenCalledTimes(1);
});

it("erases selected private evidence when the beneficiary changes", async () => {
  const pixels = new Uint8Array([4, 3, 2, 1]);
  mockSession.proveBusinessTotp.mockResolvedValue({ verified: true });
  mockSession.services.welfareDiscovery.listAdminProposalBeneficiaries.mockResolvedValue({
    items: [beneficiary, { ...beneficiary, beneficiary_id: "00000000-0000-4000-8000-000000000608", beneficiary_membership_id: "00000000-0000-4000-8000-000000000609", display_name: "Baraka Otieno" }],
    next_cursor: null,
  });
  mockPickPrivateDocument.mockResolvedValue({ contentType: "image/png", body: pixels.buffer });
  const screen = await render(<WelfareFundSetup groupId={groupId} onChanged={jest.fn()} />);
  await fireEvent.press(screen.getByRole("button", { name: "Propose welfare fund" }));
  await fireEvent.changeText(screen.getByLabelText("Authenticator code for beneficiaries"), "123456");
  await fireEvent.press(screen.getByRole("button", { name: "Verify and load beneficiaries" }));
  await fireEvent.press(await screen.findByRole("button", { name: "Amina Njeri" }));
  await fireEvent.changeText(screen.getByLabelText("Target in KES"), "10.00");
  await fireEvent.changeText(screen.getByLabelText("Deadline (YYYY-MM-DD)"), new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10));
  await fireEvent.press(screen.getByRole("button", { name: "Choose proposal evidence image" }));
  expect(screen.getByRole("button", { name: "Replace proposal evidence image" })).toBeTruthy();
  await fireEvent.press(screen.getByRole("button", { name: "Change beneficiary" }));
  expect(pixels).toEqual(new Uint8Array([0, 0, 0, 0]));
  expect(screen.queryByRole("button", { name: "Review welfare proposal" })).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: "Baraka Otieno" }));
  expect(screen.getByRole("button", { name: "Choose proposal evidence image" })).toBeTruthy();
  expect(mockSession.services.welfareDiscovery.uploadAdminProposalEvidence).not.toHaveBeenCalled();
});

it("rejects impossible dates before review", async () => {
  mockSession.proveBusinessTotp.mockResolvedValue({ verified: true });
  mockSession.services.welfareDiscovery.listAdminProposalBeneficiaries.mockResolvedValue({ items: [beneficiary], next_cursor: null });
  mockPickPrivateDocument.mockResolvedValue({ contentType: "image/png", body: new Uint8Array([1, 2, 3]).buffer });
  const screen = await render(<WelfareFundSetup groupId={groupId} onChanged={jest.fn()} />);
  await fireEvent.press(screen.getByRole("button", { name: "Propose welfare fund" }));
  await fireEvent.changeText(screen.getByLabelText("Authenticator code for beneficiaries"), "123456");
  await fireEvent.press(screen.getByRole("button", { name: "Verify and load beneficiaries" }));
  await fireEvent.press(await screen.findByRole("button", { name: "Amina Njeri" }));
  await fireEvent.changeText(screen.getByLabelText("Target in KES"), "10");
  await fireEvent.changeText(screen.getByLabelText("Deadline (YYYY-MM-DD)"), "2027-02-30");
  await fireEvent.press(screen.getByRole("button", { name: "Choose proposal evidence image" }));
  expect(screen.getByRole("button", { name: "Review welfare proposal" }).props.accessibilityState.disabled).toBe(true);
  expect(mockSession.services.welfareDiscovery.uploadAdminProposalEvidence).not.toHaveBeenCalled();
});

it("requires a separate reviewed opening action and submits only the proposal identity and digest", async () => {
  mockSession.proveBusinessTotp.mockResolvedValue({ verified: true });
  mockSession.services.welfareDiscovery.openAdminFund.mockResolvedValue(fund);
  mockSession.services.welfareDiscovery.readAdminProposalEvidence.mockResolvedValue({
    data: new Uint8Array([137, 80, 78, 71]).buffer, mediaType: "image/png",
  });
  const onOpened = jest.fn();
  const screen = await render(<OpenWelfareProposal groupId={groupId} proposal={proposal} beneficiaryName={beneficiary.display_name} onOpened={onOpened} />);
  expect(screen.getByText("Beneficiary · Amina Njeri")).toBeTruthy();
  expect(mockSession.services.welfareDiscovery.openAdminFund).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole("button", { name: "View private proposal evidence" }));
  await fireEvent.changeText(screen.getByLabelText("Authenticator code for evidence"), "123456");
  await fireEvent.press(screen.getByRole("button", { name: "Open private image" }));
  expect(await screen.findByLabelText("private proposal evidence")).toBeTruthy();
  expect(mockSession.services.welfareDiscovery.readAdminProposalEvidence).toHaveBeenCalledWith(
    groupId, proposal.proposal_id, expect.any(AbortSignal),
  );
  await fireEvent.press(screen.getByRole("button", { name: "Review opening" }));
  expect(mockSession.services.welfareDiscovery.openAdminFund).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByLabelText("Authenticator code to open fund"), "876543");
  expect(screen.getByRole("button", { name: "Confirm opening" }).props.accessibilityState.disabled).toBe(false);
  await fireEvent.press(screen.getByRole("button", { name: "Confirm opening" }));
  expect(mockSession.services.welfareDiscovery.openAdminFund).toHaveBeenCalledTimes(1);
  expect(mockSession.services.welfareDiscovery.openAdminFund).toHaveBeenCalledWith(
    groupId, proposal, expect.any(AbortSignal),
  );
  expect(onOpened).toHaveBeenCalledWith(fund);
});
