import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import type { FinanceStatementItem } from "@undugu/contracts";
import { MobileAppearanceProvider } from "../../../packages/mobile-runtime/src/appearance";
import { FormerMemberLatePayoutCard } from "../../../packages/mobile-runtime/src/former-member-late-payout";
import { ApiError } from "../../../packages/api/src/client";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const mockSession = { current: undefined as unknown };
jest.mock("../../../packages/mobile-runtime/src/session", () => ({
  useMobileSession: () => mockSession.current,
}));

const entryId = "00000000-0000-4000-8000-000000000001";
const caseId = "00000000-0000-4000-8000-000000000002";
const digest = "a".repeat(64);
const credit: FinanceStatementItem = {
  entry_id: entryId,
  posted_at: "2026-12-15T10:30:00Z",
  direction: "credit",
  amount_minor: "102000",
  operation: "finance.withdrawal.reversal",
};
const quote = {
  credit_entry_id: entryId,
  gross_minor: "102000",
  principal_minor: "100000",
  fee_minor: "2000",
  currency: "KES" as const,
  destination_last_four: "5678",
  terms_sha256: digest,
};
const request = {
  ...quote,
  case_id: caseId,
  replaces_case_id: null,
  requested_at: "2026-12-18T10:00:00Z",
  state: "pending_review" as const,
  decided_at: null,
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (failure: unknown) => void;
  const promise = new Promise<T>((done, fail) => { resolve = done; reject = fail; });
  return { promise, resolve, reject };
}

function makeApi() {
  return {
    quote: jest.fn(async () => quote),
    request: jest.fn(async () => request),
    read: jest.fn(async () => request),
    listBranch: jest.fn(),
    reviewBranchCase: jest.fn(),
  };
}

function setSession(api: ReturnType<typeof makeApi>) {
  mockSession.current = { audience: "client", services: { formerMemberLatePayouts: api } };
}

function withGate(value: string | undefined, callback: () => Promise<void>) {
  const before = process.env.EXPO_PUBLIC_UVSE_FORMER_MEMBER_LATE_PAYOUT;
  if (value === undefined) delete process.env.EXPO_PUBLIC_UVSE_FORMER_MEMBER_LATE_PAYOUT;
  else process.env.EXPO_PUBLIC_UVSE_FORMER_MEMBER_LATE_PAYOUT = value;
  return callback().finally(() => {
    if (before === undefined) delete process.env.EXPO_PUBLIC_UVSE_FORMER_MEMBER_LATE_PAYOUT;
    else process.env.EXPO_PUBLIC_UVSE_FORMER_MEMBER_LATE_PAYOUT = before;
  });
}

it("keeps the payout workflow hidden unless its sandbox gate is explicitly enabled", async () => {
  await withGate(undefined, async () => {
    const api = makeApi();
    setSession(api);
    const screen = await render(
      <MobileAppearanceProvider>
        <FormerMemberLatePayoutCard item={credit} accessToken={"A".repeat(43)} proofExpiresAt={Date.now() + 300_000} onReauthenticate={jest.fn()} isLiveSession={() => true} />
      </MobileAppearanceProvider>,
    );
    expect(screen.queryByText(/Late credit/)).toBeNull();
    expect(api.quote).not.toHaveBeenCalled();
  });
});

it.each([
  ["approved_awaiting_settlement", /independent approval is recorded.*final payout settlement is pending/i],
  ["settled", /exact approved payout principal.*was paid/i],
  ["needs_reconciliation", /held while settlement is reconciled.*under review/i],
  ["failed_hold_released", /payout failed.*approved credit remains in the original wallet/i],
] as const)("shows %s status without quote or submission controls", async (state, expectedMessage) => {
  await withGate("1", async () => {
    const api = makeApi();
    api.read.mockResolvedValueOnce({ ...request, state } as unknown as typeof request);
    setSession(api);
    const screen = await render(
      <MobileAppearanceProvider>
        <FormerMemberLatePayoutCard item={credit} accessToken={"A".repeat(43)} proofExpiresAt={Date.now() + 300_000} onReauthenticate={jest.fn()} isLiveSession={() => true} />
      </MobileAppearanceProvider>,
    );
    await fireEvent.press(screen.getByRole("button", { name: "Open late-credit payout options" }));
    await fireEvent.press(screen.getByRole("button", { name: "Check late-credit payout status" }));

    expect(await screen.findByText(expectedMessage)).toBeTruthy();
    expect(screen.queryByLabelText("Previously verified destination number")).toBeNull();
    expect(screen.queryByLabelText("Wallet PIN")).toBeNull();
    expect(screen.queryByRole("button", { name: /Get exact late-credit payout quote|Submit exact late-credit request|Retry exact late-credit request|Review a different destination|Refresh exact terms/ })).toBeNull();
    expect(api.quote).not.toHaveBeenCalled();
    expect(api.request).not.toHaveBeenCalled();
  });
});

it("quotes the one receipt and requests exactly its principal, fee, destination, digest, PIN, and recent-proof window", async () => {
  await withGate("1", async () => {
    const api = makeApi();
    setSession(api);
    const onReauthenticate = jest.fn();
    const screen = await render(
      <MobileAppearanceProvider>
        <FormerMemberLatePayoutCard item={credit} accessToken={"A".repeat(43)} proofExpiresAt={Date.now() + 300_000} onReauthenticate={onReauthenticate} isLiveSession={() => true} />
      </MobileAppearanceProvider>,
    );
    await fireEvent.press(screen.getByRole("button", { name: "Open late-credit payout options" }));
    await fireEvent.changeText(screen.getByLabelText("Previously verified destination number"), "+254712345678");
    await fireEvent.press(screen.getByRole("button", { name: "Get exact late-credit payout quote" }));
    await waitFor(() => expect(api.quote).toHaveBeenCalledWith("A".repeat(43), entryId, { previously_verified_phone: "+254712345678" }));
    expect(await screen.findByText("Payout principal: KES 1,000.00")).toBeTruthy();
    expect(screen.getByText("Disclosed fee: KES 20.00")).toBeTruthy();
    expect(screen.getByText(/No immediate payout/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Submit exact late-credit request" }).props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(screen.getByRole("checkbox", { name: "I confirm these exact terms for this former-member credit." }));
    await fireEvent.changeText(screen.getByLabelText("Wallet PIN"), "123456");
    await fireEvent.press(screen.getByRole("button", { name: "Submit exact late-credit request" }));
    await waitFor(() => expect(api.request).toHaveBeenCalledWith("A".repeat(43), entryId, {
      previously_verified_phone: "+254712345678",
      terms_sha256: digest,
      wallet_pin: "123456",
    }));
    expect(await screen.findByText("Pending independent Branch Admin review")).toBeTruthy();
    expect(screen.getByText(/No money has been sent/)).toBeTruthy();
    expect(screen.queryByText(/payout complete/i)).toBeNull();
    expect(onReauthenticate).not.toHaveBeenCalled();
  });
});

it("clears the Wallet PIN after an uncertain request and requires fresh PIN entry for an exact retry", async () => {
  await withGate("1", async () => {
    const api = makeApi();
    api.request.mockRejectedValueOnce(new Error("connection lost"));
    api.read
      .mockRejectedValueOnce(new Error("automatic status unavailable"))
      .mockRejectedValueOnce(new ApiError("not found", 404, "finance_exit_payout_unavailable", null));
    setSession(api);
    const screen = await render(
      <MobileAppearanceProvider>
        <FormerMemberLatePayoutCard item={credit} accessToken={"A".repeat(43)} proofExpiresAt={Date.now() + 300_000} onReauthenticate={jest.fn()} isLiveSession={() => true} />
      </MobileAppearanceProvider>,
    );
    await fireEvent.press(screen.getByRole("button", { name: "Open late-credit payout options" }));
    await fireEvent.changeText(screen.getByLabelText("Previously verified destination number"), "+254712345678");
    await fireEvent.press(screen.getByRole("button", { name: "Get exact late-credit payout quote" }));
    await screen.findByText("Payout principal: KES 1,000.00");
    await fireEvent.press(screen.getByRole("checkbox", { name: "I confirm these exact terms for this former-member credit." }));
    await fireEvent.changeText(screen.getByLabelText("Wallet PIN"), "123456");
    await fireEvent.press(screen.getByRole("button", { name: "Submit exact late-credit request" }));
    await screen.findByRole("button", { name: "Retry exact late-credit request" });
    expect(screen.getByLabelText("Wallet PIN").props.value).toBe("");
    expect(api.read).toHaveBeenCalledWith("A".repeat(43), entryId);

    await fireEvent.press(screen.getByRole("button", { name: "Check late-credit payout status" }));
    await screen.findByText("No request is recorded yet for this receipt.");
    expect(screen.getByRole("button", { name: "Retry exact late-credit request" }).props.accessibilityState.disabled).toBe(true);
    await fireEvent.changeText(screen.getByLabelText("Wallet PIN"), "654321");
    await fireEvent.press(screen.getByRole("button", { name: "Retry exact late-credit request" }));
    await waitFor(() => expect(api.request).toHaveBeenCalledTimes(2));
    expect(api.request).toHaveBeenNthCalledWith(2, "A".repeat(43), entryId, {
      previously_verified_phone: "+254712345678",
      terms_sha256: digest,
      wallet_pin: "654321",
    });
    expect(await screen.findByText("Pending independent Branch Admin review")).toBeTruthy();
  });
});

it("allows a bounded changed-terms re-quote while the prior request remains pending", async () => {
  await withGate("1", async () => {
    const api = makeApi();
    const revisedQuote = {
      ...quote,
      principal_minor: "99000",
      fee_minor: "3000",
      destination_last_four: "9876",
      terms_sha256: "b".repeat(64),
    };
    api.read.mockResolvedValueOnce(request);
    api.quote.mockResolvedValueOnce(revisedQuote);
    api.request.mockResolvedValueOnce({
      ...request,
      case_id: "00000000-0000-4000-8000-000000000004",
      replaces_case_id: caseId,
      principal_minor: revisedQuote.principal_minor,
      fee_minor: revisedQuote.fee_minor,
      destination_last_four: revisedQuote.destination_last_four,
      terms_sha256: revisedQuote.terms_sha256,
    } as unknown as typeof request);
    setSession(api);
    const screen = await render(
      <MobileAppearanceProvider>
        <FormerMemberLatePayoutCard item={credit} accessToken={"A".repeat(43)} proofExpiresAt={Date.now() + 300_000} onReauthenticate={jest.fn()} isLiveSession={() => true} />
      </MobileAppearanceProvider>,
    );
    await fireEvent.press(screen.getByRole("button", { name: "Open late-credit payout options" }));
    await fireEvent.press(screen.getByRole("button", { name: "Check late-credit payout status" }));
    expect(await screen.findByText("Pending independent Branch Admin review")).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText("Previously verified destination number"), "+254712349876");
    await fireEvent.press(screen.getByRole("button", { name: "Get updated late-credit payout quote" }));
    expect(await screen.findByText("Payout principal: KES 990.00")).toBeTruthy();
    expect(screen.getByText("Pending independent Branch Admin review")).toBeTruthy();
    await fireEvent.press(screen.getByRole("checkbox", { name: "I confirm these exact terms for this former-member credit." }));
    await fireEvent.changeText(screen.getByLabelText("Wallet PIN"), "123456");
    await fireEvent.press(screen.getByRole("button", { name: "Submit exact late-credit request" }));
    await waitFor(() => expect(api.request).toHaveBeenCalledWith("A".repeat(43), entryId, {
      previously_verified_phone: "+254712349876",
      terms_sha256: "b".repeat(64),
      wallet_pin: "123456",
    }));
    expect(await screen.findByText("Pending independent Branch Admin review")).toBeTruthy();
    expect(screen.queryByText(/payout complete/i)).toBeNull();
  });
});

it("keeps the pending request unchanged when the fresh quote has the same terms", async () => {
  await withGate("1", async () => {
    const api = makeApi();
    api.read.mockResolvedValueOnce(request);
    api.quote.mockResolvedValueOnce(quote);
    setSession(api);
    const screen = await render(
      <MobileAppearanceProvider>
        <FormerMemberLatePayoutCard item={credit} accessToken={"A".repeat(43)} proofExpiresAt={Date.now() + 300_000} onReauthenticate={jest.fn()} isLiveSession={() => true} />
      </MobileAppearanceProvider>,
    );
    await fireEvent.press(screen.getByRole("button", { name: "Open late-credit payout options" }));
    await fireEvent.press(screen.getByRole("button", { name: "Check late-credit payout status" }));
    await screen.findByText("Pending independent Branch Admin review");
    await fireEvent.changeText(screen.getByLabelText("Previously verified destination number"), "+254712345678");
    await fireEvent.press(screen.getByRole("button", { name: "Get updated late-credit payout quote" }));
    expect(await screen.findByText("These terms exactly match the request already awaiting review. No second request will be sent.")).toBeTruthy();
    expect(screen.queryByLabelText("Wallet PIN")).toBeNull();
    expect(screen.queryByRole("button", { name: "Submit exact late-credit request" })).toBeNull();
    expect(api.request).not.toHaveBeenCalled();
  });
});

it("caps fresh quote requests for a pending case", async () => {
  await withGate("1", async () => {
    const api = makeApi();
    api.read.mockResolvedValueOnce(request);
    api.quote
      .mockResolvedValueOnce({ ...quote, destination_last_four: "5678", terms_sha256: "b".repeat(64) })
      .mockResolvedValueOnce({ ...quote, destination_last_four: "5679", terms_sha256: "c".repeat(64) })
      .mockResolvedValueOnce({ ...quote, destination_last_four: "5680", terms_sha256: "d".repeat(64) });
    setSession(api);
    const screen = await render(
      <MobileAppearanceProvider>
        <FormerMemberLatePayoutCard item={credit} accessToken={"A".repeat(43)} proofExpiresAt={Date.now() + 300_000} onReauthenticate={jest.fn()} isLiveSession={() => true} />
      </MobileAppearanceProvider>,
    );
    await fireEvent.press(screen.getByRole("button", { name: "Open late-credit payout options" }));
    await fireEvent.press(screen.getByRole("button", { name: "Check late-credit payout status" }));
    await screen.findByText("Pending independent Branch Admin review");
    for (const [index, phone] of ["+254712345678", "+254712345679", "+254712345680"].entries()) {
      await fireEvent.changeText(screen.getByLabelText("Previously verified destination number"), phone);
      await fireEvent.press(screen.getByRole("button", { name: "Get updated late-credit payout quote" }));
      await waitFor(() => expect(api.quote).toHaveBeenCalledTimes(index + 1));
      if (index < 2) {
        await fireEvent.press(screen.getByRole("button", { name: "Review another updated quote" }));
      }
    }
    expect(api.quote).toHaveBeenCalledTimes(3);
    expect(screen.getByRole("button", { name: "Review another updated quote" }).props.accessibilityState.disabled).toBe(true);
  });
});

it("does not treat a differently termed replay response as an accepted exact request", async () => {
  await withGate("1", async () => {
    const api = makeApi();
    api.request.mockResolvedValueOnce({ ...request, fee_minor: "2001" });
    setSession(api);
    const screen = await render(
      <MobileAppearanceProvider>
        <FormerMemberLatePayoutCard item={credit} accessToken={"A".repeat(43)} proofExpiresAt={Date.now() + 300_000} onReauthenticate={jest.fn()} isLiveSession={() => true} />
      </MobileAppearanceProvider>,
    );
    await fireEvent.press(screen.getByRole("button", { name: "Open late-credit payout options" }));
    await fireEvent.changeText(screen.getByLabelText("Previously verified destination number"), "+254712345678");
    await fireEvent.press(screen.getByRole("button", { name: "Get exact late-credit payout quote" }));
    await screen.findByText("Payout principal: KES 1,000.00");
    await fireEvent.press(screen.getByRole("checkbox", { name: "I confirm these exact terms for this former-member credit." }));
    await fireEvent.changeText(screen.getByLabelText("Wallet PIN"), "123456");
    await fireEvent.press(screen.getByRole("button", { name: "Submit exact late-credit request" }));
    expect(await screen.findByText(/did not match every quoted amount/)).toBeTruthy();
    expect(screen.queryByText("Request recorded and awaiting independent review. No payout was sent.")).toBeNull();
    expect(screen.queryByLabelText("Wallet PIN")).toBeNull();
  });
});

it("keeps exact retry terms when status returns a differently termed pending case", async () => {
  await withGate("1", async () => {
    const api = makeApi();
    const currentCase = {
      ...request,
      case_id: "00000000-0000-4000-8000-000000000004",
      replaces_case_id: caseId,
      principal_minor: "99000",
      fee_minor: "3000",
      destination_last_four: "9876",
      terms_sha256: "b".repeat(64),
    } as unknown as typeof request;
    api.request.mockRejectedValueOnce(new Error("connection lost"));
    api.read.mockResolvedValueOnce(currentCase);
    api.quote
      .mockResolvedValueOnce(quote)
      .mockResolvedValueOnce({
        ...quote,
        principal_minor: "99000",
        fee_minor: "3000",
        destination_last_four: "9876",
        terms_sha256: "b".repeat(64),
      });
    setSession(api);
    const screen = await render(
      <MobileAppearanceProvider>
        <FormerMemberLatePayoutCard item={credit} accessToken={"A".repeat(43)} proofExpiresAt={Date.now() + 300_000} onReauthenticate={jest.fn()} isLiveSession={() => true} />
      </MobileAppearanceProvider>,
    );
    await fireEvent.press(screen.getByRole("button", { name: "Open late-credit payout options" }));
    await fireEvent.changeText(screen.getByLabelText("Previously verified destination number"), "+254712345678");
    await fireEvent.press(screen.getByRole("button", { name: "Get exact late-credit payout quote" }));
    await screen.findByText("Payout principal: KES 1,000.00");
    await fireEvent.press(screen.getByRole("checkbox", { name: "I confirm these exact terms for this former-member credit." }));
    await fireEvent.changeText(screen.getByLabelText("Wallet PIN"), "123456");
    await fireEvent.press(screen.getByRole("button", { name: "Submit exact late-credit request" }));
    expect(await screen.findByText(/Status returned a case with different terms/)).toBeTruthy();
    expect(screen.queryByLabelText("Wallet PIN")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Review another updated quote" }));
    await fireEvent.changeText(screen.getByLabelText("Previously verified destination number"), "+254712349876");
    await fireEvent.press(screen.getByRole("button", { name: "Get updated late-credit payout quote" }));
    expect(await screen.findByText("These terms exactly match the request already awaiting review. No second request will be sent.")).toBeTruthy();
    expect(api.request).toHaveBeenCalledTimes(1);
  });
});

it("rejects a quote whose principal and fee do not reconcile to the selected credit", async () => {
  await withGate("1", async () => {
    const api = makeApi();
    api.quote.mockResolvedValueOnce({ ...quote, fee_minor: "1999" });
    setSession(api);
    const screen = await render(
      <MobileAppearanceProvider>
        <FormerMemberLatePayoutCard item={credit} accessToken={"A".repeat(43)} proofExpiresAt={Date.now() + 300_000} onReauthenticate={jest.fn()} isLiveSession={() => true} />
      </MobileAppearanceProvider>,
    );
    await fireEvent.press(screen.getByRole("button", { name: "Open late-credit payout options" }));
    await fireEvent.changeText(screen.getByLabelText("Previously verified destination number"), "+254712345678");
    await fireEvent.press(screen.getByRole("button", { name: "Get exact late-credit payout quote" }));
    expect(await screen.findByText("The quote did not match this receipt and destination. Refresh the receipt before continuing.")).toBeTruthy();
    expect(screen.queryByText("Confirm the exact request")).toBeNull();
    expect(screen.queryByLabelText("Wallet PIN")).toBeNull();
  });
});

it("clears destination and entered PIN when the restricted session changes", async () => {
  await withGate("1", async () => {
    const api = makeApi();
    setSession(api);
    const firstToken = "A".repeat(43);
    const screen = await render(
      <MobileAppearanceProvider>
        <FormerMemberLatePayoutCard item={credit} accessToken={firstToken} proofExpiresAt={Date.now() + 300_000} onReauthenticate={jest.fn()} isLiveSession={() => true} />
      </MobileAppearanceProvider>,
    );
    await fireEvent.press(screen.getByRole("button", { name: "Open late-credit payout options" }));
    await fireEvent.changeText(screen.getByLabelText("Previously verified destination number"), "+254712345678");
    await fireEvent.press(screen.getByRole("button", { name: "Get exact late-credit payout quote" }));
    await screen.findByText("Payout principal: KES 1,000.00");
    await fireEvent.press(screen.getByRole("checkbox", { name: "I confirm these exact terms for this former-member credit." }));
    await fireEvent.changeText(screen.getByLabelText("Wallet PIN"), "123456");
    screen.rerender(
      <MobileAppearanceProvider>
        <FormerMemberLatePayoutCard item={credit} accessToken={"B".repeat(43)} proofExpiresAt={Date.now() + 300_000} onReauthenticate={jest.fn()} isLiveSession={() => true} />
      </MobileAppearanceProvider>,
    );
    await waitFor(() => expect(screen.getByLabelText("Previously verified destination number").props.value).toBe(""));
    expect(screen.queryByLabelText("Wallet PIN")).toBeNull();
    expect(api.request).not.toHaveBeenCalled();
  });
});

it("does not reauthenticate a newer former-member session for a delayed quote 401", async () => {
  await withGate("1", async () => {
    const api = makeApi();
    const pending = deferred<typeof quote>();
    api.quote.mockImplementationOnce(() => pending.promise);
    let live = true;
    const onReauthenticate = jest.fn();
    setSession(api);
    const screen = await render(
      <MobileAppearanceProvider>
        <FormerMemberLatePayoutCard item={credit} accessToken={"A".repeat(43)} proofExpiresAt={Date.now() + 300_000} onReauthenticate={onReauthenticate} isLiveSession={() => live} />
      </MobileAppearanceProvider>,
    );
    await fireEvent.press(screen.getByRole("button", { name: "Open late-credit payout options" }));
    await fireEvent.changeText(screen.getByLabelText("Previously verified destination number"), "+254712345678");
    await fireEvent.press(screen.getByRole("button", { name: "Get exact late-credit payout quote" }));
    await waitFor(() => expect(api.quote).toHaveBeenCalledTimes(1));
    live = false;
    await act(async () => {
      pending.reject(new ApiError("expired", 401, "authentication_required", null));
      await Promise.resolve();
    });
    expect(onReauthenticate).not.toHaveBeenCalled();
    expect(screen.queryByText(/Sign in again to continue/)).toBeNull();
  });
});

it("ignores a delayed quote response after the former-member session is superseded", async () => {
  await withGate("1", async () => {
    const api = makeApi();
    const pending = deferred<typeof quote>();
    api.quote.mockImplementationOnce(() => pending.promise);
    let live = true;
    setSession(api);
    const screen = await render(
      <MobileAppearanceProvider>
        <FormerMemberLatePayoutCard item={credit} accessToken={"A".repeat(43)} proofExpiresAt={Date.now() + 300_000} onReauthenticate={jest.fn()} isLiveSession={() => live} />
      </MobileAppearanceProvider>,
    );
    await fireEvent.press(screen.getByRole("button", { name: "Open late-credit payout options" }));
    await fireEvent.changeText(screen.getByLabelText("Previously verified destination number"), "+254712345678");
    await fireEvent.press(screen.getByRole("button", { name: "Get exact late-credit payout quote" }));
    await waitFor(() => expect(api.quote).toHaveBeenCalledTimes(1));
    live = false;
    await act(async () => {
      pending.resolve(quote);
      await Promise.resolve();
    });
    expect(screen.queryByText("Confirm the exact request")).toBeNull();
    expect(screen.queryByText("Payout principal: KES 1,000.00")).toBeNull();
  });
});

it("does not reauthenticate a newer former-member session for a delayed status 401", async () => {
  await withGate("1", async () => {
    const api = makeApi();
    const pending = deferred<typeof request>();
    api.read.mockImplementationOnce(() => pending.promise);
    let live = true;
    const onReauthenticate = jest.fn();
    setSession(api);
    const screen = await render(
      <MobileAppearanceProvider>
        <FormerMemberLatePayoutCard item={credit} accessToken={"A".repeat(43)} proofExpiresAt={Date.now() + 300_000} onReauthenticate={onReauthenticate} isLiveSession={() => live} />
      </MobileAppearanceProvider>,
    );
    await fireEvent.press(screen.getByRole("button", { name: "Open late-credit payout options" }));
    await fireEvent.press(screen.getByRole("button", { name: "Check late-credit payout status" }));
    await waitFor(() => expect(api.read).toHaveBeenCalledTimes(1));
    live = false;
    await act(async () => {
      pending.reject(new ApiError("expired", 401, "authentication_required", null));
      await Promise.resolve();
    });
    expect(onReauthenticate).not.toHaveBeenCalled();
  });
});

it("does not apply a stale follow-up status 401 to a newer former-member session", async () => {
  await withGate("1", async () => {
    const api = makeApi();
    api.request.mockRejectedValueOnce(new Error("connection lost"));
    const followUp = deferred<typeof request>();
    api.read.mockImplementationOnce(() => followUp.promise);
    let live = true;
    const onReauthenticate = jest.fn();
    setSession(api);
    const screen = await render(
      <MobileAppearanceProvider>
        <FormerMemberLatePayoutCard item={credit} accessToken={"A".repeat(43)} proofExpiresAt={Date.now() + 300_000} onReauthenticate={onReauthenticate} isLiveSession={() => live} />
      </MobileAppearanceProvider>,
    );
    await fireEvent.press(screen.getByRole("button", { name: "Open late-credit payout options" }));
    await fireEvent.changeText(screen.getByLabelText("Previously verified destination number"), "+254712345678");
    await fireEvent.press(screen.getByRole("button", { name: "Get exact late-credit payout quote" }));
    await screen.findByText("Payout principal: KES 1,000.00");
    await fireEvent.press(screen.getByRole("checkbox", { name: "I confirm these exact terms for this former-member credit." }));
    await fireEvent.changeText(screen.getByLabelText("Wallet PIN"), "123456");
    await fireEvent.press(screen.getByRole("button", { name: "Submit exact late-credit request" }));
    await waitFor(() => expect(api.read).toHaveBeenCalledTimes(1));
    live = false;
    await act(async () => {
      followUp.reject(new ApiError("expired", 401, "authentication_required", null));
      await Promise.resolve();
    });
    expect(onReauthenticate).not.toHaveBeenCalled();
  });
});
