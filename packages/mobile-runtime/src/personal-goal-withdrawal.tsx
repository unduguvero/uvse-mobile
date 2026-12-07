import { ApiError } from "@undugu/api";
import type { GoalWithdrawalAvailability, GoalWithdrawalView } from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert, StateCard } from "@uvse/nativekit/components/feedback";
import {
  SessionPasswordField as PasswordField,
  SessionTextField as TextField,
  SessionTOTPInput as TOTPInput,
} from "./session-activity";
import { NKText } from "@uvse/nativekit/components/layouts";
import { BottomSheet } from "@uvse/nativekit/components/overlays";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { formatGrowKes, parseGrowKesMinor } from "./grow-money";
import { createMobileIdempotencyKey } from "./idempotency";
import { useMobileSession } from "./session";

const limitReached = "You have used your ordinary goal withdrawals for this year.";
const errors: Record<string, string> = {
  finance_goal_withdrawal_timezone_unconfigured: "Goal withdrawals are unavailable for this workspace.",
  finance_goal_withdrawal_limit_reached: limitReached,
  finance_goal_withdrawal_insufficient_balance: "The available goal balance changed. Refresh the goal before withdrawing.",
  finance_goal_withdrawal_settlement_pending: "This goal has a settlement in progress.",
  finance_goal_withdrawal_unavailable: "This goal is unavailable for withdrawal.",
  finance_member_restricted: "Complete your membership requirements before withdrawing from this goal.",
  wallet_pin_invalid: "Check your Wallet PIN.",
};

export function PersonalGoalWithdrawal({ cycleId, onPosted }: {
  cycleId: string;
  onPosted: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" onPress={() => setOpen(true)}>Withdraw from goal</Button>
      {open ? <WithdrawalSheet cycleId={cycleId} onPosted={onPosted} close={() => setOpen(false)} /> : null}
    </>
  );
}

function WithdrawalSheet({ cycleId, onPosted, close }: {
  cycleId: string;
  onPosted: () => void;
  close: () => void;
}) {
  const { services, proveBusinessTotp } = useMobileSession();
  const [position, setPosition] = useState<GoalWithdrawalAvailability>();
  const [receipt, setReceipt] = useState<GoalWithdrawalView>();
  const [input, setInput] = useState("");
  const [review, setReview] = useState<{ amount: string; key: string }>();
  const [pin, setPin] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [status, setStatus] = useState<"ready" | "sending" | "uncertain">("ready");
  const active = useRef(false);
  const sending = useRef(false);

  useEffect(() => {
    active.current = true;
    let current = true;
    void services.finance.readPersonalGoalWithdrawal(cycleId).then((value) => {
      if (current) setPosition(value);
    }).catch((failure: unknown) => {
      if (!current) return;
      setError(failure instanceof ApiError
        ? errors[failure.code] ?? "Goal withdrawals are unavailable for this workspace."
        : "The withdrawal details could not be loaded.");
    });
    return () => { current = false; active.current = false; };
  }, [cycleId, retry, services]);

  const amount = parseGrowKesMinor(input);
  const canReview = !!position && position.remaining_ordinary_withdrawals > 0
    && amount !== null && BigInt(amount) <= BigInt(position.balance_minor);
  const canConfirm = !!review && status !== "sending" && /^\d{6}$/.test(pin) && /^\d{6}$/.test(code);

  function closeSheet() {
    if (status !== "ready") return;
    if (review) {
      setReview(undefined);
      setError("");
      setPin("");
      setCode("");
    } else {
      close();
      if (receipt) onPosted();
    }
  }

  async function submit() {
    if (!review || !canConfirm || sending.current) return;
    sending.current = true;
    setStatus("sending");
    setError("");
    let outcomeUncertain = status === "uncertain";
    let proved = false;
    try {
      const proof = await proveBusinessTotp(code);
      if (!proof || !active.current) return;
      proved = true;
      const result = await services.finance.withdrawPersonalGoal(cycleId, review.amount, pin, review.key);
      if (!active.current) return;
      setReceipt(result);
      setReview(undefined);
      outcomeUncertain = false;
    } catch (failure) {
      if (!active.current) return;
      if (!proved) {
        setError("Authenticator verification could not be completed.");
      } else if (failure instanceof ApiError && failure.status >= 400 && failure.status < 500 && failure.status !== 408) {
        setError(errors[failure.code] ?? "The goal withdrawal could not be completed.");
      } else {
        outcomeUncertain = true;
        setError("The withdrawal outcome is uncertain. Retry the same withdrawal to recover the receipt.");
      }
    } finally {
      sending.current = false;
      if (active.current) {
        setPin("");
        setCode("");
        setStatus(outcomeUncertain ? "uncertain" : "ready");
      }
    }
  }

  return (
    <BottomSheet visible size="large" dismissible={status === "ready"} onClose={closeSheet}
      title={receipt ? "Goal withdrawal receipt" : review ? "Review goal withdrawal" : "Withdraw from goal"}
      footer={review ? (
        <Button disabled={!canConfirm} loading={status === "sending"} onPress={() => void submit()}>
          {status === "uncertain" ? "Retry same withdrawal" : "Confirm goal withdrawal"}
        </Button>
      ) : <Button variant="secondary" onPress={closeSheet}>{receipt ? "Back to goal" : "Close withdrawal"}</Button>}
    >
      <View style={{ gap: 12 }}>
        {receipt ? (
          <>
            <StateCard state="success" title="Goal withdrawal posted" message={`${formatGrowKes(receipt.amount_minor)} returned to your personal wallet.`} />
            <NKText>Goal balance · {formatGrowKes(receipt.balance_minor)}</NKText>
            <NKText variant="caption">Withdrawal reference · {receipt.withdrawal_id}</NKText>
          </>
        ) : review ? (
          <>
            <NKText>To your personal wallet · {formatGrowKes(review.amount)}</NKText>
            <NKText tone="muted">This uses one of your ordinary goal withdrawals for the year.</NKText>
            <PasswordField label="Goal withdrawal Wallet PIN" aria-label="Goal withdrawal Wallet PIN"
              value={pin} onChangeText={(value) => setPin(value.replace(/[^0-9]/g, "").slice(0, 6))}
              keyboardType="number-pad" maxLength={6} autoComplete="off" editable={status !== "sending"} />
            <TOTPInput label="Authenticator code" value={code} onChange={setCode} length={6} disabled={status === "sending"} />
            {status === "ready" ? <Button variant="secondary" onPress={closeSheet}>Back to withdrawal details</Button> : null}
          </>
        ) : position ? (
          <>
            <NKText>Available goal balance · {formatGrowKes(position.balance_minor)}</NKText>
            <NKText>Remaining withdrawals in {position.calendar_year} · {position.remaining_ordinary_withdrawals}</NKText>
            {position.remaining_ordinary_withdrawals > 0 ? (
              <>
                <TextField label="Goal withdrawal amount" aria-label="Goal withdrawal amount"
                  value={input} onChangeText={setInput} keyboardType="decimal-pad" maxLength={16} />
                <Button disabled={!canReview} onPress={() => {
                  if (canReview && amount !== null) setReview({ amount, key: createMobileIdempotencyKey() });
                }}>Review withdrawal</Button>
              </>
            ) : <InlineAlert message={limitReached} />}
          </>
        ) : error ? (
          <Button variant="secondary" onPress={() => { setError(""); setRetry((value) => value + 1); }}>Retry withdrawal details</Button>
        ) : <NKText tone="muted">Loading withdrawal details…</NKText>}
        {error ? <InlineAlert tone="danger" message={error} /> : null}
      </View>
    </BottomSheet>
  );
}
