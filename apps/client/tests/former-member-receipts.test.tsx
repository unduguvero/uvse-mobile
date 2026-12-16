import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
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
const challengeToken = "C".repeat(43);
const accessToken = "A".repeat(43);

function buildSession() {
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
      expires_at: new Date(Date.now() + 60_000).toISOString(),
    })),
    readReceipts: jest.fn(async () => ({ items: [receipt], next_cursor: null })),
    readDispute: jest.fn(async (_token: string, disputeId: string) => ({
      dispute_id: disputeId,
      amount_minor: "2500",
      currency: "KES" as const,
      opened_at: "2026-12-15T10:30:00Z",
      state: "pending" as const,
    })),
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
