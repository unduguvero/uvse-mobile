import React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { AppState } from "react-native";
import type { SubscriptionApprovalPage, SubscriptionPaymentView } from "@undugu/contracts";
import { CboSubscriptionApprovals } from "../../../packages/mobile-runtime/src/cbo-subscription-funding";

const mockSession = {
  audience: "admin",
  state: {
    kind: "business",
    session: {
      session_id: "subscription-branch-review-session",
      organization_id: "00000000-0000-4000-8000-000000000710",
      role: "branch_admin",
      capabilities: ["finance.subscription_payment.approve"],
    },
  },
  proveBusinessTotp: jest.fn(),
  services: { finance: {
    readSubscriptionApprovals: jest.fn(),
    decideSubscriptionPayment: jest.fn(),
    readSubscriptionPayments: jest.fn(),
    requestSubscriptionPayment: jest.fn(),
  } },
};

jest.mock("../../../packages/mobile-runtime/src/session", () => ({
  useMobileSession: () => mockSession,
}));
const mockCreateIdempotencyKey = jest.fn(() => "subscription-approval-idempotency-key");
jest.mock("../../../packages/mobile-runtime/src/idempotency", () => ({
  createMobileIdempotencyKey: () => mockCreateIdempotencyKey(),
}));

const payment: SubscriptionPaymentView = {
  payment_id: "00000000-0000-4000-8000-000000000711",
  cbo_organization_id: "00000000-0000-4000-8000-000000000712",
  obligation_id: "00000000-0000-4000-8000-000000000713",
  amount_minor: "300000",
  state: "pending",
  is_own_request: false,
  created_at: "2026-12-23T09:00:00Z",
  expires_at: "2026-12-30T09:00:00Z",
  settled_at: null,
};
const page: SubscriptionApprovalPage = {
  items: [{ payment, cbo_name: "Synthetic CBO", period_number: 1, due_at: "2027-01-01T00:00:00Z" }],
  next_after: null,
};

beforeEach(() => {
  Object.defineProperty(AppState, "currentState", { configurable: true, value: "active" });
  mockSession.state.session.capabilities = ["finance.subscription_payment.approve"];
  jest.clearAllMocks();
  mockSession.proveBusinessTotp.mockResolvedValue({ verified: true });
  mockSession.services.finance.readSubscriptionApprovals.mockResolvedValue(page);
});

it("keeps subscription review and confirmation inline and blocks dispatch when TOTP is not verified", async () => {
  mockSession.proveBusinessTotp.mockResolvedValueOnce({ verified: false });
  const screen = await render(<CboSubscriptionApprovals format={(minor) => `KES ${minor}`} />);

  expect(await screen.findByText("CBO subscription approvals")).toBeTruthy();
  expect(screen.getByText("Synthetic CBO · Period 1")).toBeTruthy();
  await fireEvent.press(screen.getByRole("button", { name: "Review approval" }));
  expect(await screen.findByText("Approve subscription payment")).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "123456");
  await fireEvent.press(screen.getByRole("button", { name: "Approve payment" }));

  expect(await screen.findByText("Authenticator verification could not be completed.")).toBeTruthy();
  expect(mockSession.proveBusinessTotp).toHaveBeenCalledWith("123456");
  expect(mockSession.services.finance.decideSubscriptionPayment).not.toHaveBeenCalled();
  expect(screen.getByText("Synthetic CBO · Period 1")).toBeTruthy();
});

it("retries an uncertain decision against the same payment with the same idempotency key", async () => {
  mockSession.services.finance.decideSubscriptionPayment
    .mockRejectedValueOnce(new Error("Synthetic connection timeout"))
    .mockResolvedValueOnce({ state: "held" });
  const screen = await render(<CboSubscriptionApprovals format={(minor) => `KES ${minor}`} />);

  await screen.findByText("Synthetic CBO · Period 1");
  await fireEvent.press(screen.getByRole("button", { name: "Review approval" }));
  await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "123456");
  await fireEvent.press(screen.getByRole("button", { name: "Approve payment" }));
  expect(await screen.findByText("The update could not be confirmed. Reuse this action to retry safely.")).toBeTruthy();

  await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "654321");
  await fireEvent.press(screen.getByRole("button", { name: "Retry approval" }));
  await waitFor(() => expect(mockSession.services.finance.decideSubscriptionPayment).toHaveBeenCalledTimes(2));
  expect(mockSession.services.finance.decideSubscriptionPayment).toHaveBeenNthCalledWith(
    1, payment.cbo_organization_id, payment.payment_id, true, "subscription-approval-idempotency-key",
  );
  expect(mockSession.services.finance.decideSubscriptionPayment).toHaveBeenNthCalledWith(
    2, payment.cbo_organization_id, payment.payment_id, true, "subscription-approval-idempotency-key",
  );
  expect(mockCreateIdempotencyKey).toHaveBeenCalledTimes(1);
});

it("allows an Admin without the approval capability to see no subscription approval controls", async () => {
  mockSession.state.session.capabilities = [];
  const screen = await render(<CboSubscriptionApprovals format={(minor) => minor} />);
  expect(screen.queryByText("CBO subscription approvals")).toBeNull();
  expect(mockSession.services.finance.readSubscriptionApprovals).not.toHaveBeenCalled();
});

it("clears authenticator input and blocks an approval dispatch after the app backgrounds", async () => {
  let changeAppState: ((nextState: "background") => void) | undefined;
  jest.spyOn(AppState, "addEventListener").mockImplementation((_type, listener) => {
    changeAppState = listener as (nextState: "background") => void;
    return { remove: jest.fn() };
  });
  const screen = await render(<CboSubscriptionApprovals format={(minor) => minor} />);
  await screen.findByText("Synthetic CBO · Period 1");
  await fireEvent.press(screen.getByRole("button", { name: "Review approval" }));
  const authCode = screen.getByLabelText("Authenticator code");
  await fireEvent.changeText(authCode, "123456");
  await act(async () => { changeAppState?.("background"); });
  expect(screen.getByLabelText("Authenticator code").props.value).toBe("");
  await fireEvent.changeText(authCode, "654321");
  await fireEvent.press(screen.getByRole("button", { name: "Approve payment" }));
  expect(mockSession.proveBusinessTotp).not.toHaveBeenCalled();
  expect(mockSession.services.finance.decideSubscriptionPayment).not.toHaveBeenCalled();
  jest.restoreAllMocks();
});


it("does not resume a pending approval proof across a background and foreground transition", async () => {
  let appStateChanged: ((nextState: "active" | "background") => void) | undefined;
  const subscription = jest.spyOn(AppState, "addEventListener").mockImplementation((_type, listener) => {
    appStateChanged = listener as (nextState: "active" | "background") => void;
    return { remove: jest.fn() };
  });
  let confirmProof: ((proof: { verified: true }) => void) | undefined;
  mockSession.proveBusinessTotp.mockImplementationOnce(() => new Promise((resolve) => { confirmProof = resolve; }));
  const screen = await render(<CboSubscriptionApprovals format={(minor) => minor} />);
  try {
    await screen.findByText("Synthetic CBO · Period 1");
    await fireEvent.press(screen.getByRole("button", { name: "Review approval" }));
    await fireEvent.changeText(screen.getByLabelText("Authenticator code"), "123456");
    await fireEvent.press(screen.getByRole("button", { name: "Approve payment" }));
    await waitFor(() => expect(mockSession.proveBusinessTotp).toHaveBeenCalledTimes(1));

    await act(async () => {
      appStateChanged?.("background");
      appStateChanged?.("active");
      confirmProof?.({ verified: true });
    });

    expect(screen.getByLabelText("Authenticator code").props.value).toBe("");
    expect(mockSession.services.finance.decideSubscriptionPayment).not.toHaveBeenCalled();
  } finally {
    subscription.mockRestore();
  }
});
