import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { AppState } from "react-native";
import type { FinanceStatementItem } from "@undugu/contracts";
import {
  formerMemberReceiptsEnabled,
  FormerMemberReceiptsScreen,
} from "@undugu/mobile-runtime";
import { ApiError } from "../../../packages/api/src/client";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const mockSession = { current: undefined as unknown };
jest.mock("../../../packages/mobile-runtime/src/session", () => ({
  useMobileSession: () => mockSession.current,
}));

const receipt: FinanceStatementItem = {
  entry_id: "00000000-0000-4000-8000-000000000020",
  posted_at: "2026-12-15T10:30:00Z",
  direction: "credit",
  amount_minor: "12345",
  operation: "internal_transfer.settled",
};
const transferReceipt: FinanceStatementItem = {
  entry_id: "00000000-0000-4000-8000-000000000021",
  posted_at: "2026-12-15T10:31:00Z",
  direction: "debit",
  amount_minor: "2500",
  operation: "finance.transfer",
};
const challengeToken = "C".repeat(43);
const accessToken = "A".repeat(43);
const claimResult = {
  dispute_id: "00000000-0000-4000-8000-000000000050",
  amount_minor: "2500",
  currency: "KES" as const,
  opened_at: "2026-12-15T10:30:00Z",
  state: "submitted" as const,
};

function buildSession(sessionLifetimeMs = 60_000) {
  const api = {
    beginLogin: jest.fn(async () => ({
      challenge_id: "00000000-0000-4000-8000-000000000001",
      challenge_token: challengeToken,
      purpose: "login_totp" as const,
      required_factor: "totp" as const,
      expires_at: new Date(Date.now() + 60_000).toISOString(),
    })),
    completeLogin: jest.fn(async () => ({
      session_id: "00000000-0000-4000-8000-000000000002",
      purpose: "former_member" as const,
      access_token: accessToken,
      expires_at: new Date(Date.now() + sessionLifetimeMs).toISOString(),
    })),
    readReceipts: jest.fn(async () => ({ items: [receipt, transferReceipt], next_cursor: null })),
    readDispute: jest.fn(async (_token: string, disputeId: string) => ({
      dispute_id: disputeId,
      amount_minor: "2500",
      currency: "KES" as const,
      opened_at: "2026-12-15T10:30:00Z",
      state: "pending" as const,
    })),
    openReceiptDispute: jest.fn(async () => claimResult),
    logout: jest.fn(async () => undefined),
  };
  const sessionManager = { set: jest.fn(), clear: jest.fn() };
  const authentication = { login: jest.fn(), refresh: jest.fn() };
  mockSession.current = {
    audience: "client",
    services: { formerMemberReceipts: api, sessionManager, authentication },
  };
  return { api, sessionManager, authentication };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((yes) => {
    resolve = yes;
  });
  return { promise, resolve };
}

describe("Client former-member receipt access", () => {
  it("keeps the sandbox entry disabled unless its build flag is exactly enabled", () => {
    const previous = process.env.EXPO_PUBLIC_UVSE_FORMER_MEMBER_RECEIPTS;
    try {
      delete process.env.EXPO_PUBLIC_UVSE_FORMER_MEMBER_RECEIPTS;
      expect(formerMemberReceiptsEnabled()).toBe(false);
      process.env.EXPO_PUBLIC_UVSE_FORMER_MEMBER_RECEIPTS = "true";
      expect(formerMemberReceiptsEnabled()).toBe(false);
      process.env.EXPO_PUBLIC_UVSE_FORMER_MEMBER_RECEIPTS = "1";
      expect(formerMemberReceiptsEnabled()).toBe(true);
    } finally {
      if (previous === undefined)
        delete process.env.EXPO_PUBLIC_UVSE_FORMER_MEMBER_RECEIPTS;
      else process.env.EXPO_PUBLIC_UVSE_FORMER_MEMBER_RECEIPTS = previous;
    }
  });

  it("uses the restricted Client flow and clears the private receipt on sign-out", async () => {
    const { api, sessionManager, authentication } = buildSession();
    const view = await render(<FormerMemberReceiptsScreen focused onBack={jest.fn()} />);

    await fireEvent.changeText(view.getByLabelText("Email address"), "former@example.test");
    await fireEvent.changeText(view.getByLabelText("Password"), "synthetic-password");
    await fireEvent.press(view.getByRole("button", { name: "Continue securely" }));
    await waitFor(() => expect(view.getByLabelText("Authenticator code")).toBeTruthy());

    await fireEvent.changeText(view.getByLabelText("Authenticator code"), "123456");
    await fireEvent.press(view.getByRole("button", { name: "Verify and view receipts" }));
    await waitFor(() => expect(view.getByText(`Reference: ${receipt.entry_id}`)).toBeTruthy());

    expect(api.beginLogin).toHaveBeenCalledWith({
      email: "former@example.test",
      password: "synthetic-password",
    });
    expect(api.completeLogin).toHaveBeenCalledWith(challengeToken, "123456");
    expect(api.readReceipts).toHaveBeenCalledWith(
      accessToken,
      undefined,
      25,
    );
    expect(view.getByText("KES 123.45")).toBeTruthy();
    expect(sessionManager.set).not.toHaveBeenCalled();
    expect(sessionManager.clear).not.toHaveBeenCalled();
    expect(authentication.login).not.toHaveBeenCalled();
    expect(authentication.refresh).not.toHaveBeenCalled();

    const disputeId = "00000000-0000-4000-8000-000000000030";
    await fireEvent.changeText(view.getByLabelText("Dispute reference"), disputeId);
    await fireEvent.press(view.getByRole("button", { name: "Check dispute status" }));
    await waitFor(() => expect(view.getByText("Status: In review")).toBeTruthy());
    expect(api.readDispute).toHaveBeenCalledWith(accessToken, disputeId);
    expect(view.getByText(/Opened:/)).toBeTruthy();
    expect(view.getByText("Amount: KES 25.00")).toBeTruthy();
    expect(view.queryByText(/reason|source_wallet|destination_wallet/i)).toBeNull();

    await fireEvent.press(view.getByRole("button", { name: "Sign out" }));
    await waitFor(() => expect(api.logout).toHaveBeenCalledWith(accessToken));
    expect(view.queryByText(`Reference: ${receipt.entry_id}`)).toBeNull();
    expect(view.queryByText("Status: In review")).toBeNull();
    expect(view.queryByLabelText("Dispute reference")).toBeNull();
  });

  it("submits an explicit reason for the selected sent receipt and shows only a private reference", async () => {
    const { api, authentication, sessionManager } = buildSession();
    const view = await render(<FormerMemberReceiptsScreen focused onBack={jest.fn()} />);
    await fireEvent.changeText(view.getByLabelText("Email address"), "former@example.test");
    await fireEvent.changeText(view.getByLabelText("Password"), "synthetic-password");
    await fireEvent.press(view.getByRole("button", { name: "Continue securely" }));
    await waitFor(() => expect(view.getByLabelText("Authenticator code")).toBeTruthy());
    await fireEvent.changeText(view.getByLabelText("Authenticator code"), "123456");
    await fireEvent.press(view.getByRole("button", { name: "Verify and view receipts" }));
    await waitFor(() => expect(view.getByText(`Reference: ${transferReceipt.entry_id}`)).toBeTruthy());

    await fireEvent.press(
      view.getByRole("button", { name: "Report a problem with this transfer" }),
    );
    expect(view.getByRole("button", { name: "Reason: Wrong recipient" })).toBeTruthy();
    expect(view.getByRole("button", { name: "Reason: Wrong amount" })).toBeTruthy();
    expect(view.getByRole("button", { name: "Reason: Duplicate transfer" })).toBeTruthy();
    expect(view.getByRole("button", { name: "Reason: Other issue" })).toBeTruthy();
    await fireEvent.press(view.getByRole("button", { name: "Reason: Wrong amount" }));
    await fireEvent.press(view.getByRole("button", { name: "Submit transfer report" }));

    await waitFor(() => expect(view.getByText("Status: Submitted for review")).toBeTruthy());
    expect(api.openReceiptDispute).toHaveBeenCalledTimes(1);
    expect(api.openReceiptDispute).toHaveBeenCalledWith(
      accessToken,
      transferReceipt.entry_id,
      "incorrect_amount",
    );
    expect(view.getByText(`Private reference: ${claimResult.dispute_id}`)).toBeTruthy();
    expect(view.queryByText(/source_wallet|destination_wallet|recipient name|reason:/i)).toBeNull();
    expect(api.readDispute).not.toHaveBeenCalled();
    expect(sessionManager.set).not.toHaveBeenCalled();
    expect(authentication.login).not.toHaveBeenCalled();
    expect(authentication.refresh).not.toHaveBeenCalled();
  });

  it("retries an interrupted report with the exact original reason", async () => {
    const { api } = buildSession();
    api.openReceiptDispute.mockRejectedValueOnce(new Error("network disconnected"));
    const view = await render(<FormerMemberReceiptsScreen focused onBack={jest.fn()} />);
    await fireEvent.changeText(view.getByLabelText("Email address"), "former@example.test");
    await fireEvent.changeText(view.getByLabelText("Password"), "synthetic-password");
    await fireEvent.press(view.getByRole("button", { name: "Continue securely" }));
    await waitFor(() => expect(view.getByLabelText("Authenticator code")).toBeTruthy());
    await fireEvent.changeText(view.getByLabelText("Authenticator code"), "123456");
    await fireEvent.press(view.getByRole("button", { name: "Verify and view receipts" }));
    await waitFor(() => expect(view.getByText(`Reference: ${transferReceipt.entry_id}`)).toBeTruthy());
    await fireEvent.press(
      view.getByRole("button", { name: "Report a problem with this transfer" }),
    );
    await fireEvent.press(view.getByRole("button", { name: "Reason: Duplicate transfer" }));
    await fireEvent.press(view.getByRole("button", { name: "Submit transfer report" }));

    await waitFor(() => expect(view.getByText("A report could not be submitted. You can retry with the same reason.")).toBeTruthy());
    const lockedReason = view.getByRole("button", { name: "Reason: Duplicate transfer" });
    expect(lockedReason.props.accessibilityState.disabled).toBe(true);
    expect(view.getByRole("button", { name: "Reason: Wrong recipient" }).props.accessibilityState.disabled).toBe(true);
    expect(view.getByRole("button", { name: "Close transfer report form" }).props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(view.getByRole("button", { name: "Retry transfer report" }));

    await waitFor(() => expect(view.getByText("Status: Submitted for review")).toBeTruthy());
    expect(api.openReceiptDispute).toHaveBeenNthCalledWith(
      1,
      accessToken,
      transferReceipt.entry_id,
      "duplicate_transfer",
    );
    expect(api.openReceiptDispute).toHaveBeenNthCalledWith(
      2,
      accessToken,
      transferReceipt.entry_id,
      "duplicate_transfer",
    );
  });

  it("lets the former member dismiss a report conflict without retrying", async () => {
    const { api } = buildSession();
    api.openReceiptDispute.mockRejectedValueOnce(
      new ApiError("Conflict", 409, "finance_transfer_dispute_already_open", null),
    );
    const view = await render(<FormerMemberReceiptsScreen focused onBack={jest.fn()} />);
    await fireEvent.changeText(view.getByLabelText("Email address"), "former@example.test");
    await fireEvent.changeText(view.getByLabelText("Password"), "synthetic-password");
    await fireEvent.press(view.getByRole("button", { name: "Continue securely" }));
    await waitFor(() => expect(view.getByLabelText("Authenticator code")).toBeTruthy());
    await fireEvent.changeText(view.getByLabelText("Authenticator code"), "123456");
    await fireEvent.press(view.getByRole("button", { name: "Verify and view receipts" }));
    await waitFor(() => expect(view.getByText(`Reference: ${transferReceipt.entry_id}`)).toBeTruthy());
    await fireEvent.press(
      view.getByRole("button", { name: "Report a problem with this transfer" }),
    );
    await fireEvent.press(view.getByRole("button", { name: "Reason: Wrong recipient" }));
    await fireEvent.press(view.getByRole("button", { name: "Submit transfer report" }));

    await waitFor(() => expect(view.getByText(/A report already exists for this transfer/)).toBeTruthy());
    expect(view.queryByRole("button", { name: "Retry transfer report" })).toBeNull();
    expect(view.queryByRole("button", { name: "Reason: Wrong recipient" })).toBeNull();
    await fireEvent.press(view.getByRole("button", { name: "Close transfer report form" }));
    expect(view.queryByText(/A report already exists for this transfer/)).toBeNull();
    expect(view.getByLabelText("Dispute reference")).toBeTruthy();
    expect(api.openReceiptDispute).toHaveBeenCalledTimes(1);
  });

  it("does not reveal a report result after the receipt route loses focus", async () => {
    const { api } = buildSession();
    const pending = deferred<Awaited<ReturnType<typeof api.openReceiptDispute>>>();
    api.openReceiptDispute.mockImplementationOnce(() => pending.promise);
    const view = await render(<FormerMemberReceiptsScreen focused onBack={jest.fn()} />);
    await fireEvent.changeText(view.getByLabelText("Email address"), "former@example.test");
    await fireEvent.changeText(view.getByLabelText("Password"), "synthetic-password");
    await fireEvent.press(view.getByRole("button", { name: "Continue securely" }));
    await waitFor(() => expect(view.getByLabelText("Authenticator code")).toBeTruthy());
    await fireEvent.changeText(view.getByLabelText("Authenticator code"), "123456");
    await fireEvent.press(view.getByRole("button", { name: "Verify and view receipts" }));
    await waitFor(() => expect(view.getByText(`Reference: ${transferReceipt.entry_id}`)).toBeTruthy());
    await fireEvent.press(
      view.getByRole("button", { name: "Report a problem with this transfer" }),
    );
    await fireEvent.press(view.getByRole("button", { name: "Reason: Other issue" }));
    await fireEvent.press(view.getByRole("button", { name: "Submit transfer report" }));
    await waitFor(() =>
      expect(api.openReceiptDispute).toHaveBeenCalledWith(
        accessToken,
        transferReceipt.entry_id,
        "other",
      ),
    );

    await view.rerender(<FormerMemberReceiptsScreen focused={false} onBack={jest.fn()} />);
    pending.resolve(claimResult);
    await act(async () => {
      await pending.promise;
    });

    expect(view.queryByText("Status: Submitted for review")).toBeNull();
    expect(view.queryByText(`Private reference: ${claimResult.dispute_id}`)).toBeNull();
    expect(api.logout).toHaveBeenCalledWith(accessToken);
  });

  it("clears a pending report on app lock and expires its private session", async () => {
    const { api } = buildSession();
    const pending = deferred<Awaited<ReturnType<typeof api.openReceiptDispute>>>();
    api.openReceiptDispute.mockImplementationOnce(() => pending.promise);
    const listener = jest.fn();
    const appStateSpy = jest.spyOn(AppState, "addEventListener").mockImplementation(
      (_event, handler) => {
        listener.mockImplementation(handler);
        return { remove: jest.fn() };
      },
    );
    try {
      const view = await render(<FormerMemberReceiptsScreen focused onBack={jest.fn()} />);
      await fireEvent.changeText(view.getByLabelText("Email address"), "former@example.test");
      await fireEvent.changeText(view.getByLabelText("Password"), "synthetic-password");
      await fireEvent.press(view.getByRole("button", { name: "Continue securely" }));
      await waitFor(() => expect(view.getByLabelText("Authenticator code")).toBeTruthy());
      await fireEvent.changeText(view.getByLabelText("Authenticator code"), "123456");
      await fireEvent.press(view.getByRole("button", { name: "Verify and view receipts" }));
      await waitFor(() => expect(view.getByText(`Reference: ${transferReceipt.entry_id}`)).toBeTruthy());
      await fireEvent.press(
        view.getByRole("button", { name: "Report a problem with this transfer" }),
      );
      await fireEvent.press(view.getByRole("button", { name: "Reason: Wrong recipient" }));
      await fireEvent.press(view.getByRole("button", { name: "Submit transfer report" }));
      await waitFor(() => expect(api.openReceiptDispute).toHaveBeenCalled());

      await act(async () => listener("background"));
      pending.resolve(claimResult);
      await act(async () => {
        await pending.promise;
      });

      expect(view.queryByText("Status: Submitted for review")).toBeNull();
      expect(view.queryByText(`Private reference: ${claimResult.dispute_id}`)).toBeNull();
      expect(view.queryByLabelText("Email address")).toBeTruthy();
      expect(api.logout).toHaveBeenCalledWith(accessToken);
    } finally {
      appStateSpy.mockRestore();
    }
  });

  it("drops a pending report response when the former-member session expires", async () => {
    jest.useFakeTimers();
    try {
      const { api } = buildSession(2_000);
      const pending = deferred<Awaited<ReturnType<typeof api.openReceiptDispute>>>();
      api.openReceiptDispute.mockImplementationOnce(() => pending.promise);
      const view = await render(<FormerMemberReceiptsScreen focused onBack={jest.fn()} />);
      await fireEvent.changeText(view.getByLabelText("Email address"), "former@example.test");
      await fireEvent.changeText(view.getByLabelText("Password"), "synthetic-password");
      await fireEvent.press(view.getByRole("button", { name: "Continue securely" }));
      await waitFor(() => expect(view.getByLabelText("Authenticator code")).toBeTruthy());
      await fireEvent.changeText(view.getByLabelText("Authenticator code"), "123456");
      await fireEvent.press(view.getByRole("button", { name: "Verify and view receipts" }));
      await waitFor(() => expect(view.getByText(`Reference: ${transferReceipt.entry_id}`)).toBeTruthy());
      await fireEvent.press(
        view.getByRole("button", { name: "Report a problem with this transfer" }),
      );
      await fireEvent.press(view.getByRole("button", { name: "Reason: Wrong amount" }));
      await fireEvent.press(view.getByRole("button", { name: "Submit transfer report" }));
      await waitFor(() => expect(api.openReceiptDispute).toHaveBeenCalled());

      await act(async () => {
        await jest.advanceTimersByTimeAsync(2_001);
      });
      expect(view.getByLabelText("Email address")).toBeTruthy();
      pending.resolve(claimResult);
      await act(async () => {
        await pending.promise;
      });

      expect(view.queryByText("Status: Submitted for review")).toBeNull();
      expect(view.queryByText(`Private reference: ${claimResult.dispute_id}`)).toBeNull();
      expect(api.logout).toHaveBeenCalledWith(accessToken);
    } finally {
      jest.useRealTimers();
    }
  });

  it("logs out and removes receipt details when the route loses focus", async () => {
    const { api } = buildSession();
    const view = await render(<FormerMemberReceiptsScreen focused onBack={jest.fn()} />);
    await fireEvent.changeText(view.getByLabelText("Email address"), "former@example.test");
    await fireEvent.changeText(view.getByLabelText("Password"), "synthetic-password");
    await fireEvent.press(view.getByRole("button", { name: "Continue securely" }));
    await waitFor(() => expect(view.getByLabelText("Authenticator code")).toBeTruthy());
    await fireEvent.changeText(view.getByLabelText("Authenticator code"), "123456");
    await fireEvent.press(view.getByRole("button", { name: "Verify and view receipts" }));
    await waitFor(() => expect(view.getByText(`Reference: ${receipt.entry_id}`)).toBeTruthy());
    const disputeId = "00000000-0000-4000-8000-000000000030";
    await fireEvent.changeText(view.getByLabelText("Dispute reference"), disputeId);
    await fireEvent.press(view.getByRole("button", { name: "Check dispute status" }));
    await waitFor(() => expect(view.getByText("Status: In review")).toBeTruthy());

    await view.rerender(<FormerMemberReceiptsScreen focused={false} onBack={jest.fn()} />);
    await waitFor(() => expect(view.queryByText(`Reference: ${receipt.entry_id}`)).toBeNull());
    expect(view.queryByText("Status: In review")).toBeNull();
    expect(view.queryByLabelText("Dispute reference")).toBeNull();
    expect(api.logout).toHaveBeenCalledWith(accessToken);
  });

  it("uses one generic unavailable state for a missing or out-of-scope dispute reference", async () => {
    const { api } = buildSession();
    api.readDispute.mockRejectedValueOnce(
      new ApiError("Not found", 404, "not_found", null),
    );
    const view = await render(<FormerMemberReceiptsScreen focused onBack={jest.fn()} />);
    await fireEvent.changeText(view.getByLabelText("Email address"), "former@example.test");
    await fireEvent.changeText(view.getByLabelText("Password"), "synthetic-password");
    await fireEvent.press(view.getByRole("button", { name: "Continue securely" }));
    await waitFor(() => expect(view.getByLabelText("Authenticator code")).toBeTruthy());
    await fireEvent.changeText(view.getByLabelText("Authenticator code"), "123456");
    await fireEvent.press(view.getByRole("button", { name: "Verify and view receipts" }));
    await waitFor(() => expect(view.getByText(`Reference: ${receipt.entry_id}`)).toBeTruthy());
    await fireEvent.changeText(
      view.getByLabelText("Dispute reference"),
      "00000000-0000-4000-8000-000000000031",
    );
    await fireEvent.press(view.getByRole("button", { name: "Check dispute status" }));

    await waitFor(() =>
      expect(
        view.getByText("This dispute is unavailable for this account or reference."),
      ).toBeTruthy(),
    );
    expect(view.queryByText("Not found")).toBeNull();
    expect(view.queryByText("Dispute does not exist")).toBeNull();
  });

  it("does not show a dispute result that arrives after the route loses focus", async () => {
    const { api } = buildSession();
    const pending = deferred<Awaited<ReturnType<typeof api.readDispute>>>();
    api.readDispute.mockImplementationOnce(() => pending.promise);
    const view = await render(<FormerMemberReceiptsScreen focused onBack={jest.fn()} />);
    await fireEvent.changeText(view.getByLabelText("Email address"), "former@example.test");
    await fireEvent.changeText(view.getByLabelText("Password"), "synthetic-password");
    await fireEvent.press(view.getByRole("button", { name: "Continue securely" }));
    await waitFor(() => expect(view.getByLabelText("Authenticator code")).toBeTruthy());
    await fireEvent.changeText(view.getByLabelText("Authenticator code"), "123456");
    await fireEvent.press(view.getByRole("button", { name: "Verify and view receipts" }));
    await waitFor(() => expect(view.getByText(`Reference: ${receipt.entry_id}`)).toBeTruthy());

    const disputeId = "00000000-0000-4000-8000-000000000032";
    await fireEvent.changeText(view.getByLabelText("Dispute reference"), disputeId);
    await fireEvent.press(view.getByRole("button", { name: "Check dispute status" }));
    await waitFor(() => expect(api.readDispute).toHaveBeenCalledWith(accessToken, disputeId));

    await view.rerender(<FormerMemberReceiptsScreen focused={false} onBack={jest.fn()} />);
    pending.resolve({
      dispute_id: disputeId,
      amount_minor: "2500",
      currency: "KES",
      opened_at: "2026-12-15T10:30:00Z",
      state: "pending",
    });
    await act(async () => {
      await pending.promise;
    });

    expect(view.queryByText("Status: In review")).toBeNull();
    expect(view.queryByText("Amount: KES 25.00")).toBeNull();
    expect(view.queryByLabelText("Dispute reference")).toBeNull();
  });

  it("cancels a pending dispute lookup when the reference is edited", async () => {
    const { api } = buildSession();
    const pending = deferred<Awaited<ReturnType<typeof api.readDispute>>>();
    api.readDispute.mockImplementationOnce(() => pending.promise);
    const view = await render(<FormerMemberReceiptsScreen focused onBack={jest.fn()} />);
    await fireEvent.changeText(view.getByLabelText("Email address"), "former@example.test");
    await fireEvent.changeText(view.getByLabelText("Password"), "synthetic-password");
    await fireEvent.press(view.getByRole("button", { name: "Continue securely" }));
    await waitFor(() => expect(view.getByLabelText("Authenticator code")).toBeTruthy());
    await fireEvent.changeText(view.getByLabelText("Authenticator code"), "123456");
    await fireEvent.press(view.getByRole("button", { name: "Verify and view receipts" }));
    await waitFor(() => expect(view.getByText(`Reference: ${receipt.entry_id}`)).toBeTruthy());

    const firstReference = "00000000-0000-4000-8000-000000000033";
    const editedReference = "00000000-0000-4000-8000-000000000034";
    await fireEvent.changeText(view.getByLabelText("Dispute reference"), firstReference);
    await fireEvent.press(view.getByRole("button", { name: "Check dispute status" }));
    await waitFor(() =>
      expect(api.readDispute).toHaveBeenCalledWith(accessToken, firstReference),
    );

    // Editing a reference cancels its pending request and releases the busy state.
    await fireEvent.changeText(view.getByLabelText("Dispute reference"), editedReference);
    const updatedLookupButton = view.getByRole("button", { name: "Check dispute status" });
    expect(updatedLookupButton.props.accessibilityState.disabled).toBe(false);
    await fireEvent.press(updatedLookupButton);
    await waitFor(() =>
      expect(api.readDispute).toHaveBeenCalledWith(accessToken, editedReference),
    );
    await waitFor(() => expect(view.getByText("Status: In review")).toBeTruthy());

    pending.resolve({
      dispute_id: firstReference,
      amount_minor: "9900",
      currency: "KES",
      opened_at: "2026-12-15T10:30:00Z",
      state: "pending",
    });
    await act(async () => {
      await pending.promise;
    });

    expect(view.getByText("Status: In review")).toBeTruthy();
    expect(view.getByText("Amount: KES 25.00")).toBeTruthy();
    expect(view.queryByText("Amount: KES 99.00")).toBeNull();
  });

  it("revokes a successful TOTP result that arrives after route blur", async () => {
    const { api } = buildSession();
    const pending = deferred<Awaited<ReturnType<typeof api.completeLogin>>>();
    api.completeLogin.mockImplementationOnce(() => pending.promise);
    const view = await render(<FormerMemberReceiptsScreen focused onBack={jest.fn()} />);
    await fireEvent.changeText(view.getByLabelText("Email address"), "former@example.test");
    await fireEvent.changeText(view.getByLabelText("Password"), "synthetic-password");
    await fireEvent.press(view.getByRole("button", { name: "Continue securely" }));
    await waitFor(() => expect(view.getByLabelText("Authenticator code")).toBeTruthy());
    await fireEvent.changeText(view.getByLabelText("Authenticator code"), "123456");
    await fireEvent.press(view.getByRole("button", { name: "Verify and view receipts" }));
    await waitFor(() => expect(api.completeLogin).toHaveBeenCalled());

    await view.rerender(<FormerMemberReceiptsScreen focused={false} onBack={jest.fn()} />);
    pending.resolve({
      session_id: "00000000-0000-4000-8000-000000000002",
      purpose: "former_member",
      access_token: accessToken,
      expires_at: new Date(Date.now() + 60_000).toISOString(),
    });

    await waitFor(() => expect(api.logout).toHaveBeenCalledWith(accessToken));
    expect(api.readReceipts).not.toHaveBeenCalled();
    expect(view.queryByText(`Reference: ${receipt.entry_id}`)).toBeNull();
  });

  it("rejects a non-former-member session and revokes its short-lived token", async () => {
    const { api } = buildSession();
    api.completeLogin.mockImplementationOnce(async () => ({
      session_id: "00000000-0000-4000-8000-000000000002",
      purpose: "business",
      access_token: accessToken,
      expires_at: new Date(Date.now() + 60_000).toISOString(),
    }) as unknown as Awaited<ReturnType<typeof api.completeLogin>>);
    const view = await render(<FormerMemberReceiptsScreen focused onBack={jest.fn()} />);
    await fireEvent.changeText(view.getByLabelText("Email address"), "former@example.test");
    await fireEvent.changeText(view.getByLabelText("Password"), "synthetic-password");
    await fireEvent.press(view.getByRole("button", { name: "Continue securely" }));
    await waitFor(() => expect(view.getByLabelText("Authenticator code")).toBeTruthy());
    await fireEvent.changeText(view.getByLabelText("Authenticator code"), "123456");
    await fireEvent.press(view.getByRole("button", { name: "Verify and view receipts" }));

    await waitFor(() => expect(api.logout).toHaveBeenCalledWith(accessToken));
    expect(api.readReceipts).not.toHaveBeenCalled();
    expect(view.queryByText(`Reference: ${receipt.entry_id}`)).toBeNull();
  });

  it("invalidates a pending TOTP completion when its challenge expires", async () => {
    jest.useFakeTimers();
    try {
      const { api } = buildSession();
      const pending = deferred<Awaited<ReturnType<typeof api.completeLogin>>>();
      api.completeLogin.mockImplementationOnce(() => pending.promise);
      const view = await render(<FormerMemberReceiptsScreen focused onBack={jest.fn()} />);
      await fireEvent.changeText(view.getByLabelText("Email address"), "former@example.test");
      await fireEvent.changeText(view.getByLabelText("Password"), "synthetic-password");
      await fireEvent.press(view.getByRole("button", { name: "Continue securely" }));
      await waitFor(() => expect(view.getByLabelText("Authenticator code")).toBeTruthy());
      await fireEvent.changeText(view.getByLabelText("Authenticator code"), "123456");
      await fireEvent.press(view.getByRole("button", { name: "Verify and view receipts" }));
      await waitFor(() => expect(api.completeLogin).toHaveBeenCalled());

      await act(async () => {
        await jest.advanceTimersByTimeAsync(60_001);
      });
      expect(view.getByLabelText("Email address")).toBeTruthy();
      await fireEvent.changeText(view.getByLabelText("Email address"), "former@example.test");
      await fireEvent.changeText(view.getByLabelText("Password"), "synthetic-password");
      expect(view.getByRole("button", { name: "Continue securely" }).props.accessibilityState.disabled).toBe(false);

      pending.resolve({
        session_id: "00000000-0000-4000-8000-000000000002",
        purpose: "former_member",
        access_token: accessToken,
        expires_at: new Date(Date.now() + 60_000).toISOString(),
      });
      await act(async () => {
        await pending.promise;
      });
      expect(api.logout).toHaveBeenCalledWith(accessToken);
      expect(api.readReceipts).not.toHaveBeenCalled();
      expect(view.queryByText(`Reference: ${receipt.entry_id}`)).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });
});
