import { fireEvent, render, waitFor } from "@testing-library/react-native";
import type {
  DarajaWalletTopUpStatusSchema,
} from "@undugu/contracts";
import {
  MobileClientWalletTopUpSheet,
  type MobileClientWalletTopUpActions,
} from "@undugu/ui-kit";

const createChallenge = jest.fn<
  ReturnType<MobileClientWalletTopUpActions["createChallenge"]>,
  Parameters<MobileClientWalletTopUpActions["createChallenge"]>
>();
const verifyChallenge = jest.fn<
  ReturnType<MobileClientWalletTopUpActions["verifyChallenge"]>,
  Parameters<MobileClientWalletTopUpActions["verifyChallenge"]>
>();
const cancelChallenge = jest.fn<
  ReturnType<MobileClientWalletTopUpActions["cancelChallenge"]>,
  Parameters<MobileClientWalletTopUpActions["cancelChallenge"]>
>();
const createTopUp = jest.fn<
  ReturnType<MobileClientWalletTopUpActions["createTopUp"]>,
  Parameters<MobileClientWalletTopUpActions["createTopUp"]>
>();
const getPendingTopUp = jest.fn<
  ReturnType<MobileClientWalletTopUpActions["getPendingTopUp"]>,
  Parameters<MobileClientWalletTopUpActions["getPendingTopUp"]>
>();
const getTopUpStatus = jest.fn<
  ReturnType<MobileClientWalletTopUpActions["getTopUpStatus"]>,
  Parameters<MobileClientWalletTopUpActions["getTopUpStatus"]>
>();

jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ bottom: 0, left: 0, right: 0, top: 0 }),
}));

const actions: MobileClientWalletTopUpActions = {
  cancelChallenge,
  createChallenge,
  createTopUp,
  getPendingTopUp,
  getTopUpStatus,
  verifyChallenge,
};

const completedIntent: DarajaWalletTopUpStatusSchema = {
  amount: { amount: 250, currency: "KES" },
  completed_at: "2026-10-24T09:00:00Z",
  created_at: "2026-10-24T09:00:00Z",
  intent_id: "top-up-1",
  message: "Top-up completed.",
  phone_last_four: "5678",
  state: "succeeded",
};

async function enterTopUpDetails(
  getByLabelText: Awaited<ReturnType<typeof render>>["getByLabelText"],
  getByText: Awaited<ReturnType<typeof render>>["getByText"],
) {
  await fireEvent.press(getByLabelText("Continue"));
  await fireEvent.changeText(
    getByLabelText("Amount in Kenyan shillings"),
    "250",
  );
  await fireEvent.press(getByLabelText("Continue"));
  await fireEvent.changeText(getByLabelText("Wallet PIN"), "1234");
  await fireEvent.press(getByLabelText("Verify Wallet PIN"));
  await waitFor(() => expect(getByText("Review top-up details")).toBeTruthy());
}

describe("Client wallet top-up workflow", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    createChallenge.mockResolvedValue({
      challenge_id: "challenge-1",
      expires_at: "2026-10-24T09:15:00Z",
      method: "wallet_pin",
      operation: "wallets.profile.daraja_top_up",
      status: "pending",
    });
    verifyChallenge.mockResolvedValue({
      challenge_id: "challenge-1",
      expires_at: "2026-10-24T09:15:00Z",
      method: "wallet_pin",
      operation: "wallets.profile.daraja_top_up",
      status: "verified",
    });
    cancelChallenge.mockResolvedValue({
      challenge_id: "challenge-1",
      expires_at: "2026-10-24T09:15:00Z",
      method: "wallet_pin",
      operation: "wallets.profile.daraja_top_up",
      status: "cancelled",
    });
    createTopUp.mockResolvedValue(completedIntent);
    getPendingTopUp.mockResolvedValue({ intent: null });
    getTopUpStatus.mockResolvedValue(completedIntent);
  });

  it("authorizes the exact phone and amount before sending an idempotent request", async () => {
    const { getByLabelText, getByText } = await render(
      <MobileClientWalletTopUpSheet
        actions={actions}
        createIdempotencyKey={() => "idempotency-1"}
        initialPhoneNumber="0712345678"
        onClose={jest.fn()}
        visible
      />,
    );

    await waitFor(() => expect(getPendingTopUp).toHaveBeenCalledTimes(1));
    await enterTopUpDetails(getByLabelText, getByText);

    expect(createChallenge).toHaveBeenCalledWith({
      intent: {
        amount: "250.00",
        currency: "KES",
        phone_number: "0712345678",
      },
      operation: "wallets.profile.daraja_top_up",
    });
    expect(verifyChallenge).toHaveBeenCalledWith("challenge-1", {
      pin: "1234",
    });

    await fireEvent.press(getByLabelText("Submit top-up"));
    await waitFor(() => expect(getByText("succeeded")).toBeTruthy());
    expect(createTopUp).toHaveBeenCalledWith(
      {
        amount: "250.00",
        authorization_challenge_id: "challenge-1",
        phone_number: "0712345678",
      },
      "idempotency-1",
    );
  });

  it("retries an ambiguous submission with the same payload and idempotency key", async () => {
    createTopUp
      .mockRejectedValueOnce(new TypeError("Network request failed"))
      .mockResolvedValueOnce(completedIntent);
    const { getByLabelText, getByText } = await render(
      <MobileClientWalletTopUpSheet
        actions={actions}
        createIdempotencyKey={() => "idempotency-retry"}
        initialPhoneNumber="0712345678"
        onClose={jest.fn()}
        visible
      />,
    );

    await waitFor(() => expect(getPendingTopUp).toHaveBeenCalledTimes(1));
    await enterTopUpDetails(getByLabelText, getByText);
    await fireEvent.press(getByLabelText("Submit top-up"));
    await waitFor(() =>
      expect(getByLabelText("Retry exact request")).toBeTruthy(),
    );
    await fireEvent.press(getByLabelText("Retry exact request"));
    await waitFor(() => expect(getByText("succeeded")).toBeTruthy());

    expect(createTopUp).toHaveBeenCalledTimes(2);
    expect(createTopUp.mock.calls[0]).toEqual(createTopUp.mock.calls[1]);
  });

  it("recovers an unresolved request before allowing another top-up", async () => {
    getPendingTopUp.mockResolvedValue({
      intent: { ...completedIntent, completed_at: null, state: "pending" },
    });
    const { getByText, queryByLabelText } = await render(
      <MobileClientWalletTopUpSheet
        actions={actions}
        createIdempotencyKey={() => "unused"}
        initialPhoneNumber="0712345678"
        onClose={jest.fn()}
        visible
      />,
    );

    await waitFor(() => expect(getByText("pending")).toBeTruthy());
    expect(queryByLabelText("Continue")).toBeNull();
    expect(createChallenge).not.toHaveBeenCalled();
  });
});
