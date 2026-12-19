import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import type { GuaranteeAgreementDelivery, GuaranteeView } from "@undugu/contracts";
import { MgrGuaranteeAgreement } from "../../../packages/mobile-runtime/src/mgr-guarantee-agreement";

const mockSession = {
  services: { mgrGuarantee: { openAgreement: jest.fn(), recordAssent: jest.fn() } },
  proveBusinessTotp: jest.fn(),
};
jest.mock("../../../packages/mobile-runtime/src/session", () => ({
  useMobileSession: () => mockSession,
}));

const document: GuaranteeAgreementDelivery = {
  commitment_id: "00000000-0000-4000-8000-000000000101",
  terms_sha256: "1".repeat(64),
  agreement_sha256: "a".repeat(64),
  agreement_text: "Synthetic written agreement for KES 10.00",
  delivered_at: "2026-12-15T10:00:00Z",
};
const guarantee: GuaranteeView = {
  commitment_id: document.commitment_id,
  terms_sha256: document.terms_sha256,
  agreement_sha256: document.agreement_sha256,
  agreement_text: null,
  agreement_evidence_id: "00000000-0000-4000-8000-000000000102",
  obligation_id: "00000000-0000-4000-8000-000000000103",
  group_id: "00000000-0000-4000-8000-000000000104",
  cbo_id: "00000000-0000-4000-8000-000000000105",
  revision: 1,
  principal_minor: "1000",
  outstanding_minor: "1000",
  installments: [{ due_date: "2027-01-02", amount_minor: "1000" }],
  proposed_at: "2026-12-15T10:00:00Z",
  state: "awaiting_member",
  approved_offices: ["chairperson", "secretary", "treasurer"],
};

describe("Client MGR written guarantee agreement", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSession.proveBusinessTotp.mockResolvedValue({ verified: true });
  });

  it("requires the delivered exact document and express acceptance before sending the member decision", async () => {
    mockSession.services.mgrGuarantee.openAgreement.mockResolvedValue(document);
    const recorded = { ...guarantee, state: "ready_for_admin" as const };
    mockSession.services.mgrGuarantee.recordAssent.mockResolvedValue(recorded);
    const onRecorded = jest.fn();
    const screen = await render(<MgrGuaranteeAgreement guarantee={guarantee} onRecorded={onRecorded} />);
    expect(screen.queryByLabelText("Wallet PIN")).toBeNull();
    await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "654321");
    await fireEvent.press(screen.getByRole("button", { name: "Open written agreement" }));
    expect(await screen.findByText(document.agreement_text)).toBeTruthy();
    expect(mockSession.proveBusinessTotp).toHaveBeenCalledWith("654321");
    await fireEvent.changeText(screen.getByLabelText("Wallet PIN"), "123456");
    const submit = screen.getByRole("button", { name: "Confirm agreement acceptance" });
    expect(submit.props.accessibilityState.disabled).toBe(true);
    expect(mockSession.services.mgrGuarantee.recordAssent).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole("checkbox", { name: "I accept this written repayment agreement" }));
    await fireEvent.press(submit);
    await waitFor(() => expect(onRecorded).toHaveBeenCalledWith(recorded));
    expect(mockSession.services.mgrGuarantee.recordAssent).toHaveBeenCalledWith(document.commitment_id, {
      decision: "accepted",
      wallet_pin: "123456",
      terms_sha256: document.terms_sha256,
      agreement_sha256: document.agreement_sha256,
    }, expect.any(AbortSignal));
  });

  it("keeps assent unavailable if the delivered document belongs to changed terms", async () => {
    mockSession.services.mgrGuarantee.openAgreement.mockResolvedValue({ ...document, terms_sha256: "2".repeat(64) });
    const screen = await render(<MgrGuaranteeAgreement guarantee={guarantee} onRecorded={jest.fn()} />);
    await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "654321");
    await fireEvent.press(screen.getByRole("button", { name: "Open written agreement" }));
    expect(await screen.findByText("The commitment changed. Refresh the guarantee to review the current agreement.")).toBeTruthy();
    expect(screen.queryByText(document.agreement_text)).toBeNull();
    expect(screen.queryByLabelText("Wallet PIN")).toBeNull();
    expect(mockSession.services.mgrGuarantee.recordAssent).not.toHaveBeenCalled();
  });
});
