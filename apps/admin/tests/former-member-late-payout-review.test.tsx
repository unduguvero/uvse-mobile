import { fireEvent, render, waitFor } from "@testing-library/react-native";
import type { OpenApiOperations } from "@undugu/contracts";
import { MobileAppearanceProvider } from "../../../packages/mobile-runtime/src/appearance";
import { ReleaseAdminCases } from "../../../packages/mobile-runtime/src/release-admin-cases";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const mockSession = { current: undefined as unknown };
jest.mock("../../../packages/mobile-runtime/src/session", () => ({
  useMobileSession: () => mockSession.current,
}));

const branchId = "00000000-0000-4000-8000-000000000001";
const caseId = "00000000-0000-4000-8000-000000000002";
const entryId = "00000000-0000-4000-8000-000000000003";
const digest = "a".repeat(64);
type FormerMemberLatePayoutView = OpenApiOperations["/api/v1/admin/finance/branches/{branch_id}/former-member-late-payouts"]["get"]["responses"]["200"]["items"][number];
const payout: FormerMemberLatePayoutView = {
  case_id: caseId,
  credit_entry_id: entryId,
  gross_minor: "102000",
  principal_minor: "100000",
  fee_minor: "2000",
  currency: "KES",
  destination_last_four: "5678",
  terms_sha256: digest,
  replaces_case_id: null,
  requested_at: "2026-12-18T10:00:00Z",
  state: "pending_review",
  decided_at: null,
};

function withGate(value: string | undefined, callback: () => Promise<void>) {
  const before = process.env.EXPO_PUBLIC_UVSE_FORMER_MEMBER_LATE_PAYOUT;
  if (value === undefined) delete process.env.EXPO_PUBLIC_UVSE_FORMER_MEMBER_LATE_PAYOUT;
  else process.env.EXPO_PUBLIC_UVSE_FORMER_MEMBER_LATE_PAYOUT = value;
  return callback().finally(() => {
    if (before === undefined) delete process.env.EXPO_PUBLIC_UVSE_FORMER_MEMBER_LATE_PAYOUT;
    else process.env.EXPO_PUBLIC_UVSE_FORMER_MEMBER_LATE_PAYOUT = before;
  });
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

function setSession(role: string, capabilities: string[], identity = {
  session_id: "00000000-0000-4000-8000-000000000004",
  user_id: "00000000-0000-4000-8000-000000000005",
  assignment_id: "00000000-0000-4000-8000-000000000006",
}, options: { items?: FormerMemberLatePayoutView[]; reviewResult?: FormerMemberLatePayoutView } = {}) {
  const listBranch = jest.fn(async () => ({ items: options.items ?? [payout], next_after: null }));
  const reviewBranchCase = jest.fn(async () => options.reviewResult ?? ({ ...payout, state: "approved_awaiting_settlement" as const }));
  const proveBusinessTotp = jest.fn(async (): Promise<{ verified: boolean } | undefined> => ({ verified: true }));
  const credential = {
    accessToken: `token-${identity.session_id}`,
    revision: Symbol(identity.session_id),
    assertCurrent: jest.fn(),
  };
  const stored = {
    purpose: "business",
    session_id: identity.session_id,
    user_id: identity.user_id,
    access_token: credential.accessToken,
  };
  mockSession.current = {
    audience: "admin",
    state: {
      kind: "business",
      session: {
        role,
        organization_id: branchId,
        organization_name: "Kawangware Branch",
        ...identity,
        capabilities,
      },
    },
    services: {
      credentialLifecycle: { getRequestCredential: jest.fn(async () => credential) },
      sessionManager: { get: jest.fn(async () => stored) },
      formerMemberLatePayouts: { listBranch, reviewBranchCase },
      releaseAdminCases: {
        listBranchExitCases: jest.fn(async () => ({ items: [], next_after: null })),
        readBranchExitCase: jest.fn(),
        reviewMemberExit: jest.fn(),
      },
    },
    proveBusinessTotp,
  };
  return { listBranch, reviewBranchCase, proveBusinessTotp, credential };
}

it("keeps the review tab hidden when its sandbox feature gate is off", async () => {
  await withGate(undefined, async () => {
    setSession("branch_admin", ["finance.contribution.manage"]);
    const screen = await render(<MobileAppearanceProvider><ReleaseAdminCases /></MobileAppearanceProvider>);
    expect(screen.queryByText("Former-member payouts")).toBeNull();
  });
});

it("exposes exact-term decisions only to a selected Branch Admin and leaves approved cases awaiting settlement", async () => {
  await withGate("1", async () => {
    const api = setSession("branch_admin", ["finance.contribution.manage"]);
    const screen = await render(<MobileAppearanceProvider><ReleaseAdminCases /></MobileAppearanceProvider>);
    await fireEvent.press(screen.getByRole("button", { name: "Former-member payouts" }));
    expect(api.listBranch).not.toHaveBeenCalled();
    await fireEvent.changeText(screen.getByLabelText("Authenticator code to load payout queue"), "123456");
    await fireEvent.press(screen.getByRole("button", { name: "Load scoped payout queue" }));
    await waitFor(() => expect(api.listBranch).toHaveBeenCalledWith(branchId, undefined, 30, api.credential));
    await fireEvent.press(screen.getByRole("button", { name: "Approve exact terms" }));
    expect(await screen.findByText("Confirm independent Branch decision")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Cancel decision" }));
    expect(screen.queryByText("Recorded: Declined")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Approve exact terms" }));
    expect(await screen.findByText("Confirm independent Branch decision")).toBeTruthy();
    expect(screen.getByText("Gross credit: KES 1,020.00")).toBeTruthy();
    expect(screen.getByText("Principal: KES 1,000.00")).toBeTruthy();
    expect(screen.getByText("Disclosed fee: KES 20.00")).toBeTruthy();
    await fireEvent.press(screen.getByRole("checkbox", { name: "I independently reviewed and approved these exact case terms for this Branch." }));
    await fireEvent.changeText(screen.getByLabelText("Fresh authenticator code"), "654321");
    await fireEvent.press(screen.getByRole("button", { name: "Confirm payout approval" }));
    await waitFor(() => expect(api.reviewBranchCase).toHaveBeenCalledWith(branchId, caseId, {
      decision: "approved",
      terms_sha256: digest,
    }, api.credential));
    expect(api.proveBusinessTotp).toHaveBeenCalledTimes(2);
    expect(await screen.findByText("Recorded: Approved, awaiting settlement")).toBeTruthy();
    expect(await screen.findByText(/No payment was sent/)).toBeTruthy();
  });
});

it.each([
  ["settled", "Credit KES 1,020.00 · Settled", /exact approved payout principal.*was paid/i],
  ["needs_reconciliation", "Credit KES 1,020.00 · Held for reconciliation", /held while settlement is reconciled.*under review/i],
  ["failed_hold_released", "Credit KES 1,020.00 · Payout failed; original credit remains in wallet", /payout failed.*approved credit remains in the original wallet/i],
] as const)("shows %s without Branch review decision controls", async (state, rowLabel, expectedMessage) => {
  await withGate("1", async () => {
    const api = setSession("branch_admin", ["finance.contribution.manage"], undefined, {
      items: [{ ...payout, state } as FormerMemberLatePayoutView],
    });
    const screen = await render(<MobileAppearanceProvider><ReleaseAdminCases /></MobileAppearanceProvider>);
    await fireEvent.press(screen.getByRole("button", { name: "Former-member payouts" }));
    await fireEvent.changeText(screen.getByLabelText("Authenticator code to load payout queue"), "123456");
    await fireEvent.press(screen.getByRole("button", { name: "Load scoped payout queue" }));

    expect(await screen.findByText(rowLabel)).toBeTruthy();
    expect(screen.getAllByText(expectedMessage).length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: "Approve exact terms" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Decline exact terms" })).toBeNull();
    expect(screen.queryByText("Confirm independent Branch decision")).toBeNull();
    expect(api.reviewBranchCase).not.toHaveBeenCalled();
  });
});

it.each([
  ["settled", "Recorded: Settled", /exact approved payout principal.*was paid/i],
  ["needs_reconciliation", "Recorded: Held for reconciliation", /held while settlement is reconciled.*under review/i],
  ["failed_hold_released", "Recorded: Payout failed; original credit remains in wallet", /payout failed.*approved credit remains in the original wallet/i],
] as const)("accepts idempotent approval returning %s", async (state, recordedStatus, expectedMessage) => {
  await withGate("1", async () => {
    const api = setSession("branch_admin", ["finance.contribution.manage"], undefined, {
      reviewResult: { ...payout, state } as FormerMemberLatePayoutView,
    });
    const screen = await render(<MobileAppearanceProvider><ReleaseAdminCases /></MobileAppearanceProvider>);
    await fireEvent.press(screen.getByRole("button", { name: "Former-member payouts" }));
    await fireEvent.changeText(screen.getByLabelText("Authenticator code to load payout queue"), "123456");
    await fireEvent.press(screen.getByRole("button", { name: "Load scoped payout queue" }));
    await fireEvent.press(screen.getByRole("button", { name: "Approve exact terms" }));
    await fireEvent.press(screen.getByRole("checkbox", { name: "I independently reviewed and approved these exact case terms for this Branch." }));
    await fireEvent.changeText(screen.getByLabelText("Fresh authenticator code"), "654321");
    await fireEvent.press(screen.getByRole("button", { name: "Confirm payout approval" }));

    expect(await screen.findByText(recordedStatus)).toBeTruthy();
    expect(screen.getAllByText(expectedMessage).length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: "Approve exact terms" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Decline exact terms" })).toBeNull();
    expect(api.reviewBranchCase).toHaveBeenCalledTimes(1);
  });
});

it("stops after deferred TOTP proof when a same-Branch Admin session is replaced", async () => {
  await withGate("1", async () => {
    const first = setSession("branch_admin", ["finance.contribution.manage"]);
    const screen = await render(<MobileAppearanceProvider><ReleaseAdminCases /></MobileAppearanceProvider>);
    await fireEvent.press(screen.getByRole("button", { name: "Former-member payouts" }));
    await fireEvent.changeText(screen.getByLabelText("Authenticator code to load payout queue"), "123456");
    await fireEvent.press(screen.getByRole("button", { name: "Load scoped payout queue" }));
    await waitFor(() => expect(first.listBranch).toHaveBeenCalledTimes(1));
    await fireEvent.press(screen.getByRole("button", { name: "Approve exact terms" }));
    await fireEvent.press(screen.getByRole("checkbox", { name: "I independently reviewed and approved these exact case terms for this Branch." }));
    await fireEvent.changeText(screen.getByLabelText("Fresh authenticator code"), "654321");
    const proof = deferred<{ verified: boolean } | undefined>();
    first.proveBusinessTotp.mockImplementationOnce(() => proof.promise);
    await fireEvent.press(screen.getByRole("button", { name: "Confirm payout approval" }));
    await waitFor(() => expect(first.proveBusinessTotp).toHaveBeenCalledTimes(2));

    setSession("branch_admin", ["finance.contribution.manage"], {
      session_id: "00000000-0000-4000-8000-000000000014",
      user_id: "00000000-0000-4000-8000-000000000015",
      assignment_id: "00000000-0000-4000-8000-000000000016",
    });
    screen.rerender(<MobileAppearanceProvider><ReleaseAdminCases /></MobileAppearanceProvider>);
    proof.resolve({ verified: true });
    await waitFor(() => expect(first.listBranch).toHaveBeenCalledTimes(1));
    expect(first.reviewBranchCase).not.toHaveBeenCalled();
  });
});

it("stops after a deferred re-list when a same-Branch Admin session is replaced", async () => {
  await withGate("1", async () => {
    const first = setSession("branch_admin", ["finance.contribution.manage"]);
    const screen = await render(<MobileAppearanceProvider><ReleaseAdminCases /></MobileAppearanceProvider>);
    await fireEvent.press(screen.getByRole("button", { name: "Former-member payouts" }));
    await fireEvent.changeText(screen.getByLabelText("Authenticator code to load payout queue"), "123456");
    await fireEvent.press(screen.getByRole("button", { name: "Load scoped payout queue" }));
    await waitFor(() => expect(first.listBranch).toHaveBeenCalledTimes(1));
    await fireEvent.press(screen.getByRole("button", { name: "Approve exact terms" }));
    await fireEvent.press(screen.getByRole("checkbox", { name: "I independently reviewed and approved these exact case terms for this Branch." }));
    await fireEvent.changeText(screen.getByLabelText("Fresh authenticator code"), "654321");
    const page = deferred<{ items: typeof payout[]; next_after: null }>();
    first.listBranch.mockImplementationOnce(() => page.promise);
    await fireEvent.press(screen.getByRole("button", { name: "Confirm payout approval" }));
    await waitFor(() => expect(first.listBranch).toHaveBeenCalledTimes(2));

    setSession("branch_admin", ["finance.contribution.manage"], {
      session_id: "00000000-0000-4000-8000-000000000024",
      user_id: "00000000-0000-4000-8000-000000000025",
      assignment_id: "00000000-0000-4000-8000-000000000026",
    });
    screen.rerender(<MobileAppearanceProvider><ReleaseAdminCases /></MobileAppearanceProvider>);
    page.resolve({ items: [payout], next_after: null });
    await waitFor(() => expect(first.listBranch).toHaveBeenCalledTimes(2));
    expect(first.reviewBranchCase).not.toHaveBeenCalled();
  });
});

it("does not expose the Branch payout queue to a CBO Admin", async () => {
  await withGate("1", async () => {
    setSession("cbo_admin", ["finance.contribution.manage"]);
    const screen = await render(<MobileAppearanceProvider><ReleaseAdminCases /></MobileAppearanceProvider>);
    expect(screen.queryByText("Former-member payouts")).toBeNull();
  });
});

it("requires a verified current TOTP result and clears failed list proof", async () => {
  await withGate("1", async () => {
    const api = setSession("branch_admin", ["finance.contribution.manage"]);
    api.proveBusinessTotp.mockResolvedValueOnce(undefined);
    const screen = await render(<MobileAppearanceProvider><ReleaseAdminCases /></MobileAppearanceProvider>);
    await fireEvent.press(screen.getByRole("button", { name: "Former-member payouts" }));
    const code = screen.getByLabelText("Authenticator code to load payout queue");
    await fireEvent.changeText(code, "123456");
    await fireEvent.press(screen.getByRole("button", { name: "Load scoped payout queue" }));
    expect(await screen.findByText(/must verify a fresh authenticator code/)).toBeTruthy();
    await waitFor(() => expect(screen.getByLabelText("Authenticator code to load payout queue").props.value).toBe(""));
    expect(api.listBranch).not.toHaveBeenCalled();
  });
});

it("does not re-list or submit a review when fresh TOTP proof is not verified", async () => {
  await withGate("1", async () => {
    const api = setSession("branch_admin", ["finance.contribution.manage"]);
    const screen = await render(<MobileAppearanceProvider><ReleaseAdminCases /></MobileAppearanceProvider>);
    await fireEvent.press(screen.getByRole("button", { name: "Former-member payouts" }));
    await fireEvent.changeText(screen.getByLabelText("Authenticator code to load payout queue"), "123456");
    await fireEvent.press(screen.getByRole("button", { name: "Load scoped payout queue" }));
    await waitFor(() => expect(api.listBranch).toHaveBeenCalledTimes(1));
    await fireEvent.press(screen.getByRole("button", { name: "Approve exact terms" }));
    await fireEvent.press(screen.getByRole("checkbox", { name: "I independently reviewed and approved these exact case terms for this Branch." }));
    await fireEvent.changeText(screen.getByLabelText("Fresh authenticator code"), "654321");
    api.proveBusinessTotp.mockResolvedValueOnce(undefined);
    await fireEvent.press(screen.getByRole("button", { name: "Confirm payout approval" }));
    expect(await screen.findByText(/must verify a fresh authenticator code before this decision/)).toBeTruthy();
    await waitFor(() => expect(screen.getByLabelText("Fresh authenticator code").props.value).toBe(""));
    expect(api.listBranch).toHaveBeenCalledTimes(1);
    expect(api.reviewBranchCase).not.toHaveBeenCalled();
  });
});
