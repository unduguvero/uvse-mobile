import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { ApiError } from "../../../packages/api/src/client";
import { AppState, type AppStateStatus } from "react-native";
import { ClientOrganizationSavings } from "../../../packages/mobile-runtime/src/release-organization-savings";

const mockSession = { current: undefined as unknown };
jest.mock("../../../packages/mobile-runtime/src/session", () => ({
  useMobileSession: () => mockSession.current,
}));
jest.mock("../../../packages/mobile-runtime/src/idempotency", () => ({
  createMobileIdempotencyKey: () => "synthetic-savings-intent",
}));

const cboId = "00000000-0000-4000-8000-0000000000c1";
const groupId = "00000000-0000-4000-8000-0000000000c2";
const disclosure = "a".repeat(64);
const existingRequest = {
  request_id: "00000000-0000-4000-8000-0000000000c5",
  amount_minor: "750", completed_approvals: 0, required_approvals: 1,
  movement: "funding", state: "pending", expires_at: "2026-12-29T10:00:00Z",
};

function makeSession(proveBusinessTotp: jest.Mock, executive = false) {
  const services = {
    community: {
      readClientCommunity: jest.fn().mockResolvedValue({
        cbo: { id: cboId, kind: "cbo", name: "Kawangware CBO" },
        group: { id: groupId, kind: "group", name: "Kawangware Group" },
        membership_state: "active",
        cbo_executive_office: executive ? "chairperson" : null,
        group_executive_office: null,
        member_directory_state: "not_in_group",
        members: [],
        next_cursor: null,
      }),
    },
    organizationSavings: {
      listOwnContributions: jest.fn().mockResolvedValue({ items: [], next_before: null }),
      listOwnWalletFunding: jest.fn().mockResolvedValue({ items: [], next_after: null }),
      requestOwnWalletFunding: jest.fn().mockResolvedValue(existingRequest),
      readOwnWalletFunding: jest.fn().mockResolvedValue(existingRequest),
      cancelOwnWalletFunding: jest.fn().mockResolvedValue({ ...existingRequest, state: "cancelled" }),
      readClientFundingTerms: jest.fn(async (organizationId: string) => ({
        organization_id: organizationId,
        organization_kind: organizationId === groupId ? "group" : "cbo",
        owner: "organization",
        disclosure_sha256: disclosure,
      })),
      contributeClientSavings: jest.fn().mockResolvedValue({
        contribution_id: "00000000-0000-4000-8000-0000000000c3",
        organization_id: groupId,
        journal_batch_id: "00000000-0000-4000-8000-0000000000c4",
        amount_minor: "1250",
        owner: "organization",
        disclosure_sha256: disclosure,
        posted_at: "2026-12-23T10:00:00Z",
      }),
    },
  };
  mockSession.current = {
    audience: "client",
    state: { kind: "business", session: { audience: "client", role: "member", membership_id: "membership-1", session_id: "session-1" } },
    services,
    proveBusinessTotp,
  };
  return services;
}

async function openContribution(amount = "12.50") {
  const screen = await render(
    <ClientOrganizationSavings format={(value) => `KES ${value}`} parse={(value) => Math.round(Number(value) * 100)} />,
  );
  await fireEvent.press(screen.getByRole("button", { name: "Contribute to an organization" }));
  await fireEvent.press(await screen.findByRole("button", { name: "Group · Kawangware Group" }));
  await fireEvent.changeText(screen.getByLabelText("Contribution amount"), amount);
  await fireEvent.press(screen.getByText(/I understand and accept that this contribution belongs to Kawangware Group/));
  await fireEvent.press(screen.getByRole("button", { name: "Review contribution" }));
  await screen.findByLabelText("Wallet PIN");
  return screen;
}

const listeners = new Set<(next: AppStateStatus) => void>();

beforeEach(() => {
  listeners.clear();
  Object.defineProperty(AppState, "currentState", { configurable: true, value: "active" });
  jest.spyOn(AppState, "addEventListener").mockImplementation((_, listener) => {
    listeners.add(listener);
    return { remove: () => { listeners.delete(listener); } };
  });
});

it("requires an affirmative TOTP proof result before dispatching the selected Group contribution", async () => {
  const prove = jest.fn().mockResolvedValue({ verified: false });
  const services = makeSession(prove);
  const screen = await openContribution();
  await fireEvent.changeText(screen.getByLabelText("Wallet PIN"), "123456");
  await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "123456");
  await fireEvent.press(screen.getByRole("button", { name: "Contribute to organization" }));

  await waitFor(() => expect(prove).toHaveBeenCalledWith("123456"));
  expect(services.organizationSavings.contributeClientSavings).not.toHaveBeenCalled();
  expect(await screen.findByText("Authenticator verification could not be completed.")).toBeTruthy();
});

it("posts only after affirmative proof and shows the resulting private owner receipt", async () => {
  const prove = jest.fn().mockResolvedValue({ verified: true });
  const services = makeSession(prove);
  const screen = await openContribution();
  await fireEvent.changeText(screen.getByLabelText("Wallet PIN"), "123456");
  await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "123456");
  await fireEvent.press(screen.getByRole("button", { name: "Contribute to organization" }));

  await waitFor(() => expect(services.organizationSavings.contributeClientSavings).toHaveBeenCalledTimes(1));
  expect(services.organizationSavings.contributeClientSavings).toHaveBeenCalledWith(
    groupId, 1250, "123456", disclosure, expect.any(String), expect.objectContaining({ aborted: false }),
  );
  expect(await screen.findByText("Private receipt reference · 00000000-0000-4000-8000-0000000000c3")).toBeTruthy();
});

it("discards in-flight proof and clears both secrets across background and foreground", async () => {
  let resolveProof: ((proof: { verified: boolean }) => void) | undefined;
  const prove = jest.fn(() => new Promise<{ verified: boolean }>((resolve) => { resolveProof = resolve; }));
  const services = makeSession(prove);
  const screen = await openContribution();
  await fireEvent.changeText(screen.getByLabelText("Wallet PIN"), "123456");
  await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "654321");
  await fireEvent.press(screen.getByRole("button", { name: "Contribute to organization" }));
  expect(prove).toHaveBeenCalledWith("654321");
  await act(async () => {
    for (const notify of listeners) notify("background");
    for (const notify of listeners) notify("active");
    resolveProof?.({ verified: true });
  });
  expect(services.organizationSavings.contributeClientSavings).not.toHaveBeenCalled();
  expect(screen.getByLabelText("Wallet PIN").props.value).toBe("");
  expect(screen.getByLabelText("Authenticator code").props.value).toBe("");
});

it("keeps one contribution intent when an uncertain result is followed by a rejected retry", async () => {
  const services = makeSession(jest.fn().mockResolvedValue({ verified: true }));
  const contribute = services.organizationSavings.contributeClientSavings;
  contribute.mockRejectedValueOnce(new Error("Connection interrupted"))
    .mockRejectedValueOnce(new ApiError("Invalid PIN", 422, "wallet_pin_invalid", null));
  const screen = await openContribution();
  const submit = async (label: string, pin: string) => {
    await fireEvent.changeText(screen.getByLabelText("Wallet PIN"), pin);
    await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "123456");
    await fireEvent.press(screen.getByRole("button", { name: label }));
  };
  await submit("Contribute to organization", "123456");
  await screen.findByRole("button", { name: "Retry same contribution" });
  await submit("Retry same contribution", "123457");
  await screen.findByText("Check your Wallet PIN.");
  expect(screen.queryByRole("button", { name: "Back to contribution details" })).toBeNull();
  await submit("Retry same contribution", "123456");
  await screen.findByText("Contribution posted");
  expect(contribute.mock.calls.map(([org, amount, , terms, key]) => [org, amount, terms, key]))
    .toEqual(Array.from({ length: 3 }, () => [groupId, 1250, disclosure, "synthetic-savings-intent"]));
});

it("submits a CBO executive funding request and refreshes history after confirmation", async () => {
  const services = makeSession(jest.fn().mockResolvedValue({ verified: true }), true);
  const screen = await render(
    <ClientOrganizationSavings format={(value) => `KES ${value}`} parse={(value) => Math.round(Number(value) * 100)} />,
  );
  await fireEvent.press(screen.getByRole("button", { name: "Savings requests and receipts" }));
  await fireEvent.press(await screen.findByRole("button", { name: "CBO executive wallet · Kawangware CBO" }));
  await fireEvent.changeText(screen.getByLabelText("Amount"), "7.50");
  await fireEvent.press(screen.getByRole("button", { name: "Review transfer terms" }));
  await fireEvent.changeText(screen.getByLabelText("Wallet PIN"), "123456");
  await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "123456");
  await fireEvent.press(screen.getByRole("button", { name: "Request wallet funding" }));
  await screen.findByText("Funding request · pending");
  expect(services.organizationSavings.requestOwnWalletFunding).toHaveBeenCalledWith(
    cboId, "funding", 750, "123456", "synthetic-savings-intent", expect.objectContaining({ aborted: false }),
  );
  expect(await screen.findByRole("button", { name: "Refresh my requests" })).toBeEnabled();
  await waitFor(() => expect(services.organizationSavings.listOwnWalletFunding).toHaveBeenCalledTimes(8));
});

it("serializes cancellation lookups with new requests and discards a result from before backgrounding", async () => {
  const services = makeSession(jest.fn().mockResolvedValue({ verified: true }), true);
  services.organizationSavings.listOwnWalletFunding.mockImplementation(async (id, movement) => ({
    items: id === cboId && movement === "funding" ? [existingRequest] : [], next_after: null,
  }));
  let finishLookup: (value: typeof existingRequest) => void = () => {};
  services.organizationSavings.readOwnWalletFunding.mockReturnValueOnce(new Promise((resolve) => { finishLookup = resolve; }));
  const screen = await render(<ClientOrganizationSavings format={String} parse={Number} />);
  await fireEvent.press(screen.getByRole("button", { name: "Savings requests and receipts" }));
  await fireEvent.press(await screen.findByRole("button", { name: "CBO executive wallet · Kawangware CBO" }));
  await fireEvent.changeText(screen.getByLabelText("Amount"), "750");
  await fireEvent.press(await screen.findByRole("button", { name: "Cancel pending request" }));
  expect(screen.getByRole("button", { name: "Review transfer terms" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Refresh my requests" })).toBeDisabled();
  await act(async () => {
    for (const notify of listeners) notify("background");
    for (const notify of listeners) notify("active");
  });
  await fireEvent.press(screen.getByRole("button", { name: "Review transfer terms" }));
  await act(async () => { finishLookup(existingRequest); });
  expect(screen.getByText("Review wallet transfer")).toBeTruthy();
  expect(screen.queryByText("Cancel pending wallet request")).toBeNull();
});

it("lets a former executive reopen and cancel an own request while still a member", async () => {
  const services = makeSession(jest.fn().mockResolvedValue({ verified: true }));
  services.organizationSavings.listOwnWalletFunding.mockImplementation(async (id, movement) => ({
    items: id === cboId && movement === "funding" ? [existingRequest] : [], next_after: null,
  }));
  const screen = await render(<ClientOrganizationSavings format={String} parse={Number} />);
  await fireEvent.press(screen.getByRole("button", { name: "Savings requests and receipts" }));
  await fireEvent.press(await screen.findByRole("button", { name: "Cancel pending request" }));
  expect(await screen.findByText("Cancel pending wallet request")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Review transfer terms" })).toBeNull();
  await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "123456");
  await fireEvent.press(screen.getByRole("button", { name: "Confirm cancellation" }));
  await screen.findByText("Funding request · cancelled");
  expect(services.organizationSavings.cancelOwnWalletFunding).toHaveBeenCalledWith(
    cboId, "funding", existingRequest.request_id, expect.objectContaining({ aborted: false }),
  );
});
