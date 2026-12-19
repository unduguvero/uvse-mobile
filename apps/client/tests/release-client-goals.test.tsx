import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import type { GoalContinuationReceipt, GoalExceptionView, ProgramView } from "@undugu/contracts";
import { ReleaseClientGoals } from "../../../packages/mobile-runtime/src/release-client-goals";

const mockSession = {
  audience: "client",
  state: {
    kind: "business",
    session: { audience: "client", purpose: "business", session_id: "client-session" },
  },
  services: {
    finance: { readPersonalGoalWithdrawal: jest.fn() },
    releaseClientGoals: {
      continueGoal: jest.fn(),
      openTranche: jest.fn(),
      proposeException: jest.fn(),
      readException: jest.fn(),
    },
  },
  proveBusinessTotp: jest.fn(),
};

jest.mock("../../../packages/mobile-runtime/src/session", () => ({
  useMobileSession: () => mockSession,
}));
jest.mock("../../../packages/mobile-runtime/src/idempotency", () => ({
  createMobileIdempotencyKey: () => "mobile-goal-request-key-0001",
}));
jest.mock("../../../packages/mobile-runtime/src/personal-goal-withdrawal", () => ({
  PersonalGoalWithdrawal: () => null,
}));

const cycleId = "00000000-0000-4000-8000-000000000101";
const goal: ProgramView = {
  program_id: "00000000-0000-4000-8000-000000000102",
  scope_organization_id: "00000000-0000-4000-8000-000000000103",
  program_type: "personal_goal",
  funding_mode: "fixed_total",
  title: "Travel fund",
  target_minor: "10000",
  collected_minor: "10000",
  due_at: "2027-06-30T20:59:59Z",
  state: "active",
  version: 2,
  cycle_id: cycleId,
  cycle_version: 4,
  cycle_state: "active",
  can_request_completion: true,
  can_request_end: true,
};

async function renderGoal(program = goal, onChanged = jest.fn()) {
  return {
    onChanged,
    ...await render(<ReleaseClientGoals program={program} onChanged={onChanged} />),
  };
}

describe("Client funded-goal continuation", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSession.audience = "client";
    mockSession.state = {
      kind: "business",
      session: { audience: "client", purpose: "business", session_id: "client-session" },
    };
    mockSession.services.finance.readPersonalGoalWithdrawal.mockResolvedValue({
      cycle_id: cycleId,
      balance_minor: "10000",
      calendar_year: 2026,
      remaining_ordinary_withdrawals: 2,
    });
    mockSession.proveBusinessTotp.mockResolvedValue({ verified: true });
  });

  it("uses the current server cycle version and returns the API continuation receipt", async () => {
    const receipt: GoalContinuationReceipt = {
      continuation_id: "00000000-0000-4000-8000-000000000111",
      cycle_id: cycleId,
      action: "extend",
      cycle_version: 5,
      previous_due_at: goal.due_at,
      due_at: "2027-12-31T20:59:59Z",
      retained_minor: "10000",
      target_minor: "10000",
    };
    mockSession.services.releaseClientGoals.continueGoal.mockResolvedValue(receipt);
    const onChanged = jest.fn();
    const screen = await renderGoal(goal, onChanged);

    await fireEvent.press(screen.getByText("Extend deadline"));
    await fireEvent.changeText(screen.getByLabelText("New deadline (YYYY-MM-DD)"), "2027-12-31");
    await fireEvent.press(screen.getByText("Review goal action"));
    await fireEvent.changeText(screen.getByLabelText("Wallet PIN"), "123456");
    await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "654321");
    await fireEvent.press(screen.getByText("Confirm goal action"));

    await waitFor(() => expect(mockSession.services.releaseClientGoals.continueGoal).toHaveBeenCalledTimes(1));
    expect(mockSession.services.releaseClientGoals.continueGoal).toHaveBeenCalledWith(cycleId, {
      action: "extend",
      expected_version: 4,
      due_at: "2027-12-31T20:59:59.000Z",
      wallet_pin: "123456",
    }, "mobile-goal-request-key-0001");
    expect(onChanged).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Goal terms updated")).toBeTruthy();
    expect(screen.getByText("Continuation reference · 00000000-0000-4000-8000-000000000111")).toBeTruthy();
  });

  it("retries an uncertain tranche with the same key, version, target, and Wallet PIN", async () => {
    const tranche = {
      tranche_id: "00000000-0000-4000-8000-000000000121",
      source_cycle_id: cycleId,
      program_id: "00000000-0000-4000-8000-000000000122",
      cycle_id: "00000000-0000-4000-8000-000000000123",
      participation_id: "00000000-0000-4000-8000-000000000124",
      program_version: 1,
      target_minor: "750000",
      due_at: "2027-12-31T20:59:59.000Z",
    };
    mockSession.services.releaseClientGoals.openTranche.mockRejectedValueOnce(new TypeError("network disconnected"))
      .mockResolvedValueOnce(tranche);
    const screen = await renderGoal();

    await fireEvent.press(screen.getByText("Set up new goal"));
    await fireEvent.changeText(screen.getByLabelText("New goal target (KES)"), "7500.00");
    await fireEvent.changeText(screen.getByLabelText("New deadline (YYYY-MM-DD)"), "2027-12-31");
    await fireEvent.press(screen.getByText("Review goal action"));
    await fireEvent.changeText(screen.getByLabelText("Wallet PIN"), "123456");
    await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "654321");
    await fireEvent.press(screen.getByText("Confirm goal action"));

    await waitFor(() => expect(screen.getByText("Retry same reviewed action")).toBeTruthy());
    await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "123789");
    await fireEvent.press(screen.getByText("Retry same reviewed action"));

    await waitFor(() => expect(mockSession.services.releaseClientGoals.openTranche).toHaveBeenCalledTimes(2));
    const firstIntent = mockSession.services.releaseClientGoals.openTranche.mock.calls[0];
    const retryIntent = mockSession.services.releaseClientGoals.openTranche.mock.calls[1];
    expect(retryIntent).toEqual(firstIntent);
    expect(firstIntent).toEqual([cycleId, {
      expected_source_version: 4,
      target_minor: "750000",
      due_at: "2027-12-31T20:59:59.000Z",
      wallet_pin: "123456",
    }, "mobile-goal-request-key-0001"]);
    expect(mockSession.proveBusinessTotp).toHaveBeenNthCalledWith(1, "654321");
    expect(mockSession.proveBusinessTotp).toHaveBeenNthCalledWith(2, "123789");
    expect(screen.getByText("New goal opened")).toBeTruthy();
  });

  it("shows the server quota and submits an exception that is refreshed through owner status", async () => {
    const partialGoal: ProgramView = {
      ...goal,
      target_minor: "20000",
      collected_minor: "10000",
      can_request_completion: false,
    };
    mockSession.services.finance.readPersonalGoalWithdrawal.mockResolvedValue({
      cycle_id: cycleId,
      balance_minor: "10000",
      calendar_year: 2026,
      remaining_ordinary_withdrawals: 0,
    });
    const exception: GoalExceptionView = {
      case_id: "00000000-0000-4000-8000-000000000131",
      program_id: partialGoal.program_id,
      cycle_id: cycleId,
      cycle_version: 4,
      branch_id: "00000000-0000-4000-8000-000000000132",
      kind: "withdrawal",
      amount_minor: "3000",
      original_balance_minor: "10000",
      calendar_year: 2026,
      timezone_name: "Africa/Nairobi",
      terms_digest: "a".repeat(64),
      state: "pending",
      requested_at: "2026-12-15T09:00:00Z",
      decided_at: null,
      withdrawal_id: null,
    };
    mockSession.services.releaseClientGoals.proposeException.mockResolvedValue(exception);
    mockSession.services.releaseClientGoals.readException.mockResolvedValue({
      ...exception,
      reason: "Urgent travel expense before month end",
    });
    const screen = await renderGoal(partialGoal);

    await waitFor(() => expect(screen.getByText("Ordinary withdrawals remaining in 2026 · 0")).toBeTruthy());
    await screen.findByText("Request partial withdrawal");
    await fireEvent.press(screen.getByText("Request partial withdrawal"));
    await fireEvent.changeText(screen.getByLabelText("Requested amount (KES)"), "30.00");
    await fireEvent.changeText(screen.getByLabelText("Why is an exception needed?"), "Urgent travel expense before month end");
    await fireEvent.press(screen.getByText("Review goal action"));
    await fireEvent.changeText(screen.getByLabelText("Wallet PIN"), "123456");
    await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "654321");
    await fireEvent.press(screen.getByText("Confirm goal action"));

    await waitFor(() => expect(mockSession.services.releaseClientGoals.readException).toHaveBeenCalledWith(exception.case_id));
    expect(mockSession.services.releaseClientGoals.proposeException).toHaveBeenCalledWith(cycleId, {
      amount_minor: "3000",
      wallet_pin: "123456",
      kind: "withdrawal",
      expected_cycle_version: 4,
      reason: "Urgent travel expense before month end",
    }, "mobile-goal-request-key-0001");
    expect(screen.getByText("Exception request submitted")).toBeTruthy();
  });

  it("does not expose Client goal actions in the Admin audience", async () => {
    Object.assign(mockSession, {
      audience: "admin",
      state: {
        kind: "business",
        session: { audience: "admin", purpose: "business", session_id: "admin-session" },
      },
    });
    const screen = await renderGoal();

    expect(screen.queryByText("Continue this funded goal")).toBeNull();
    expect(screen.queryByText("Set up new goal")).toBeNull();
  });
});
