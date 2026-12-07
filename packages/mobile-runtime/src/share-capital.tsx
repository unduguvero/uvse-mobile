import { ApiError } from "@undugu/api";
import type { ShareCapitalPositionView, ShareCapitalPurchaseView } from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert, StateCard } from "@uvse/nativekit/components/feedback";
import {
  SessionPasswordField as PasswordField,
  SessionTextField as TextField,
  SessionTOTPInput as TOTPInput,
} from "./session-activity";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { BottomSheet } from "@uvse/nativekit/components/overlays";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { createMobileIdempotencyKey } from "./idempotency";
import { useMobileSession } from "./session";

type Props = {
  availableMinor?: string;
  format: (minor: string) => string;
  onPosted: () => void;
};

const purchaseErrors: Record<string, string> = {
  finance_member_restricted: "Complete your membership requirements before purchasing shares.",
  finance_insufficient_available_funds: "Your personal wallet has insufficient available funds.",
  finance_debit_transaction_limit_exceeded: "This amount exceeds your per-transaction wallet limit.",
  finance_debit_daily_limit_exceeded: "This amount exceeds your remaining daily wallet limit.",
  finance_debit_monthly_limit_exceeded: "This amount exceeds your remaining monthly wallet limit.",
  finance_wallet_unavailable: "Your personal wallet is unavailable.",
  wallet_pin_invalid: "Check your Wallet PIN.",
};

export function ShareCapital(props: Props) {
  const { audience, state } = useMobileSession();
  const session = state.kind === "business" ? state.session : null;
  if (audience !== "client" || !session?.membership_id) return null;
  return <ShareCapitalAccess key={session.session_id} {...props} />;
}

function ShareCapitalAccess(props: Props) {
  const [open, setOpen] = useState(false);
  return (
    <Surface style={{ gap: 10 }}>
      <NKText variant="label">Share capital</NKText>
      <Button variant="secondary" onPress={() => setOpen(true)}>View share capital</Button>
      {open ? <ShareCapitalSheet {...props} close={() => setOpen(false)} /> : null}
    </Surface>
  );
}

function ShareCapitalSheet({ availableMinor, format, onPosted, close }: Props & { close: () => void }) {
  const { services, proveBusinessTotp } = useMobileSession();
  const [position, setPosition] = useState<ShareCapitalPositionView>();
  const [reload, setReload] = useState(0);
  const [loadFailed, setLoadFailed] = useState(false);
  const [input, setInput] = useState("");
  const [review, setReview] = useState<{ units: number; position: ShareCapitalPositionView; key: string }>();
  const [receipt, setReceipt] = useState<ShareCapitalPurchaseView>();
  const [pin, setPin] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState("");
  const submitting = useRef(false);
  const active = useRef(true);

  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  useEffect(() => {
    let current = true;
    void services.finance.readShareCapital().then((value) => {
      if (current) setPosition(value);
    }).catch(() => {
      if (current) setLoadFailed(true);
    });
    return () => { current = false; };
  }, [reload, services]);

  const units = /^[1-9]\d{0,14}$/.test(input) ? Number(input) : 0;
  const total = position && units > 0 ? BigInt(position.unit_price_minor) * BigInt(units) : 0n;
  const enoughFunds = availableMinor === undefined || total <= BigInt(availableMinor);
  const canReview = !!position && total > 0n && total <= 9_223_372_036_854_775_807n && enoughFunds;
  const canPurchase = !!review && /^\d{6}$/.test(pin) && /^\d{6}$/.test(code) && !busy;

  function backToShares() {
    setReview(undefined);
    setReceipt(undefined);
    setPin("");
    setCode("");
    setError("");
  }

  async function purchase() {
    if (!review || !canPurchase || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError("");
    let attemptingPurchase = false;
    try {
      const proof = await proveBusinessTotp(code);
      if (!proof || !active.current) return;
      const latest = await services.finance.readShareCapital();
      if (!active.current) return;
      if (latest.branch_organization_id !== review.position.branch_organization_id
        || latest.unit_price_minor !== review.position.unit_price_minor) {
        if (!uncertain) {
          backToShares();
          setPosition(latest);
        }
        setError(uncertain
          ? "The purchase outcome is uncertain and your share position changed. Contact support before trying again."
          : "Your share position changed. Review the current details before purchasing.");
        return;
      }
      attemptingPurchase = true;
      const result = await services.finance.purchaseShareCapital(review.position, review.units, pin, review.key);
      if (!active.current) return;
      setPosition(result);
      setReceipt(result);
      setReview(undefined);
      setUncertain(false);
      setInput("");
      onPosted();
    } catch (failure) {
      if (!active.current) return;
      if (!attemptingPurchase) {
        setError("Could not verify the purchase. Check your authenticator code and connection.");
      } else if (failure instanceof ApiError && Object.hasOwn(purchaseErrors, failure.code)) {
        setError(purchaseErrors[failure.code] ?? "The share purchase could not be completed.");
      } else {
        setUncertain(true);
        setError("The purchase outcome is uncertain. Retry this same purchase to recover the receipt.");
      }
    } finally {
      submitting.current = false;
      if (active.current) {
        setPin("");
        setCode("");
        setBusy(false);
      }
    }
  }

  return (
    <BottomSheet visible size="large" dismissible={!busy && !uncertain}
      title={receipt ? "Share purchase receipt" : review ? "Review share purchase" : "Share capital"}
      onClose={() => {
        if (busy || uncertain) return;
        if (review) backToShares();
        else close();
      }}
      footer={receipt ? (
        <Button variant="secondary" onPress={backToShares}>Back to share capital</Button>
      ) : review ? (
        <Button disabled={!canPurchase} loading={busy} onPress={() => void purchase()}>Purchase shares</Button>
      ) : (
        <Button variant="secondary" onPress={close}>Close share capital</Button>
      )}
    >
      <View style={{ gap: 12 }}>
        {receipt ? (
          <>
            <StateCard state="success" title="Share purchase posted" message={format(receipt.amount_minor)} />
            <NKText>Whole shares purchased · {receipt.purchased_units}</NKText>
            <NKText>Total capital · {format(receipt.total_capital_minor)}</NKText>
            <NKText variant="caption">Purchase reference · {receipt.purchase_id}</NKText>
          </>
        ) : review ? (
          <>
            <NKText>Whole shares to purchase · {review.units}</NKText>
            <NKText>Share price · {format(review.position.unit_price_minor)}</NKText>
            <NKText>Total debit · {format(String(BigInt(review.position.unit_price_minor) * BigInt(review.units)))}</NKText>
            <NKText tone="muted">The full amount moves from your personal wallet to your Branch share capital.</NKText>
            <PasswordField label="Share purchase Wallet PIN" aria-label="Share purchase Wallet PIN"
              value={pin} onChangeText={(value) => setPin(value.replace(/[^0-9]/g, "").slice(0, 6))}
              keyboardType="number-pad" maxLength={6} autoComplete="off" editable={!busy} />
            <TOTPInput label="Authenticator code" value={code} onChange={setCode} length={6} disabled={busy} />
            {!uncertain ? <Button variant="secondary" disabled={busy} onPress={backToShares}>Back to share capital</Button> : null}
          </>
        ) : position ? (
          <>
            <NKText variant="title">{format(position.total_capital_minor)}</NKText>
            <NKText>Whole shares · {position.owned_share_units}</NKText>
            <NKText>Residual · {format(position.residual_minor)}</NKText>
            <NKText>Share price · {format(position.unit_price_minor)}</NKText>
            {availableMinor !== undefined ? <NKText>Available wallet · {format(availableMinor)}</NKText> : null}
            <TextField label="Whole shares to purchase" aria-label="Whole shares to purchase"
              value={input} onChangeText={setInput} keyboardType="number-pad" maxLength={15} />
            {!enoughFunds ? <InlineAlert tone="warning" message="Your personal wallet has insufficient available funds." /> : null}
            <Button disabled={!canReview} onPress={() => {
              setError("");
              setReview({ units, position, key: createMobileIdempotencyKey() });
            }}>Review purchase</Button>
          </>
        ) : loadFailed ? (
          <>
            <InlineAlert tone="danger" message="Your share capital could not be loaded." />
            <Button variant="secondary" onPress={() => { setLoadFailed(false); setReload((value) => value + 1); }}>Retry share capital</Button>
          </>
        ) : <NKText tone="muted">Loading share capital…</NKText>}
        {error ? <InlineAlert tone="danger" message={error} /> : null}
      </View>
    </BottomSheet>
  );
}
