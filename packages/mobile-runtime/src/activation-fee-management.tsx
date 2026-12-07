import { ApiError } from "@undugu/api";
import type {
  ActivationFeePaymentResponse,
  ActivationFeeRecoveryPage,
  ActivationFeeRecoveryView,
  ActivationFeeStatusResponse,
} from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert, StateCard } from "@uvse/nativekit/components/feedback";
import {
  SessionPasswordField as PasswordField,
  SessionTextField as TextField,
  SessionTOTPInput as TOTPInput,
} from "./session-activity";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { BottomSheet } from "@uvse/nativekit/components/overlays";
import { Fragment, useEffect, useState } from "react";
import { View } from "react-native";
import { createMobileIdempotencyKey } from "./idempotency";
import { useMobileSession } from "./session";

type ActivationFeeControls = {
  format: (minor: string) => string;
  parse: (amount: string) => number | null;
  onPaid: () => void;
};

type PaymentReview = {
  amountMinor: number;
  status: ActivationFeeStatusResponse;
  key: string;
};

function paymentError(failure: unknown): string {
  if (failure instanceof ApiError) {
    switch (failure.code) {
      case "wallet_pin_invalid":
        return "Check your wallet PIN and try again with a current authenticator code.";
      case "finance_insufficient_available_funds":
        return "Your personal wallet has insufficient available funds.";
      case "finance_wallet_unavailable":
        return "Your personal wallet is unavailable.";
      case "finance_activation_fee_review_stale":
        return "The amount remaining or your membership changed. Refresh the fee before reviewing another payment.";
    }
    if (failure.status >= 400 && failure.status < 500) {
      return "The payment was declined. Refresh your fee status before trying again.";
    }
  }
  return "Payment outcome is uncertain. Retry this review with a current authenticator code to confirm the receipt.";
}

export function ActivationFeeManagement(controls: ActivationFeeControls) {
  const session = useMobileSession();
  const selected = session.state.kind === "business" ? session.state.session : null;
  if (session.audience !== "client" || !selected?.membership_id) return null;
  return (
    <Fragment key={selected.session_id}>
      <MemberActivationFee membershipId={selected.membership_id} {...controls} />
      <ActivationFeeRecoveries format={controls.format} />
    </Fragment>
  );
}

function MemberActivationFee({ membershipId, format, parse, onPaid }: ActivationFeeControls & {
  membershipId: string;
}) {
  const { services, proveBusinessTotp } = useMobileSession();
  const [status, setStatus] = useState<ActivationFeeStatusResponse | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);
  const [amount, setAmount] = useState("");
  const [review, setReview] = useState<PaymentReview | null>(null);
  const [receipt, setReceipt] = useState<{ payment: ActivationFeePaymentResponse; amountMinor: number } | null>(null);
  const [pin, setPin] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadFailed(false);
    void services.finance.readActivationFee().then((value) => {
      if (active) setStatus(value);
    }).catch(() => {
      if (active) setLoadFailed(true);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [refresh, services]);

  const minor = parse(amount);
  const ready = /^\d{6}$/.test(pin) && /^\d{6}$/.test(code);
  const canReview = status?.payment_available && !status.satisfied && !loading && !loadFailed
    && minor !== null && minor > 0 && minor <= Number(status.remaining_minor);

  function closeReview() {
    if (busy) return;
    if (error) setRefresh((value) => value + 1);
    setReview(null);
    setError(null);
    setStale(false);
    setPin("");
    setCode("");
  }

  async function pay() {
    if (!review || !ready || stale || busy) return;
    setBusy(true);
    setError(null);
    let authorized = false;
    try {
      await proveBusinessTotp(code);
      authorized = true;
      const payment = await services.finance.payActivationFee({ ...review, membershipId, pin });
      setStatus(payment);
      setReceipt({ payment, amountMinor: review.amountMinor });
      setReview(null);
      setAmount("");
      onPaid();
      setRefresh((value) => value + 1);
    } catch (failure) {
      if (authorized && failure instanceof ApiError && failure.code === "finance_activation_fee_review_stale") {
        setStale(true);
      }
      setError(authorized ? paymentError(failure) : "Authenticator verification could not be completed.");
    } finally {
      setPin("");
      setCode("");
      setBusy(false);
    }
  }

  if (!loadFailed && (!status || (!status.required && !status.payment_available && status.funded_minor === "0"))) {
    return null;
  }

  return (
    <Surface style={{ gap: 12 }}>
      <NKText variant="label">Activation fee</NKText>
      {loadFailed ? <InlineAlert tone="danger" message="Activation fee status could not be loaded." /> : null}
      {loadFailed ? <Button variant="secondary" disabled={loading} onPress={() => setRefresh((value) => value + 1)}>Retry status</Button> : null}
      {status ? (
        <View style={{ gap: 8 }}>
          <NKText>{status.satisfied ? "Activation fee complete" : `${format(status.remaining_minor)} remaining`}</NKText>
          <NKText tone="muted">{format(status.funded_minor)} paid toward {format(status.fee_minor)}</NKText>
          {!status.required && !status.satisfied && status.effective_at ? (
            <NKText variant="caption">Required from {new Date(status.effective_at).toLocaleDateString()}</NKText>
          ) : null}
        </View>
      ) : null}
      {status?.payment_available && !loadFailed ? (
        <View style={{ gap: 8 }}>
          <TextField
            label="Activation installment amount" aria-label="Activation installment amount"
            placeholder="Amount in KES" keyboardType="decimal-pad" value={amount}
            onChangeText={setAmount} maxLength={8} editable={!loading}
          />
          <Button disabled={!canReview} onPress={() => {
            if (canReview) setReview({ amountMinor: minor, status, key: createMobileIdempotencyKey() });
          }}>Review activation payment</Button>
        </View>
      ) : null}
      {review ? (
        <BottomSheet visible title="Review activation payment" size="large" dismissible={!busy}
          onClose={closeReview}
          footer={<Button loading={busy} disabled={!ready || stale || busy} onPress={() => void pay()}>Pay activation installment</Button>}
        >
          <View style={{ gap: 12 }}>
            <NKText variant="label">{format(String(review.amountMinor))}</NKText>
            <NKText>Pay from your personal wallet toward your Branch activation fee.</NKText>
            <NKText variant="caption">Remaining after payment · {format(String(Number(review.status.remaining_minor) - review.amountMinor))}</NKText>
            <PasswordField label="Activation payment Wallet PIN" aria-label="Activation payment Wallet PIN"
              value={pin} onChangeText={(value) => setPin(value.replace(/[^0-9]/g, "").slice(0, 6))}
              keyboardType="number-pad" maxLength={6} autoComplete="off" editable={!busy && !stale}
            />
            <TOTPInput label="Authenticator code" value={code} onChange={setCode} length={6} disabled={busy || stale} />
            {error ? <InlineAlert tone="danger" message={error} /> : null}
            {stale ? <Button variant="secondary" onPress={closeReview}>Refresh fee status</Button> : null}
          </View>
        </BottomSheet>
      ) : null}
      {receipt ? (
        <BottomSheet visible title="Activation fee receipt" size="large" onClose={() => setReceipt(null)}
          footer={<Button variant="secondary" onPress={() => setReceipt(null)}>Close receipt</Button>}
        >
          <View style={{ gap: 10 }}>
            <StateCard state="success" title="Activation installment paid" message={format(String(receipt.amountMinor))} />
            <NKText>Payment reference · {receipt.payment.payment_id}</NKText>
            <NKText variant="caption">Paid toward activation · {format(receipt.payment.funded_minor)}</NKText>
          </View>
        </BottomSheet>
      ) : null}
    </Surface>
  );
}


function ActivationFeeRecoveries({ format }: { format: ActivationFeeControls["format"] }) {
  const { services } = useMobileSession();
  const [page, setPage] = useState<ActivationFeeRecoveryPage | null>(null);
  const [cursor, setCursor] = useState<string>();
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [receipt, setReceipt] = useState<ActivationFeeRecoveryView | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setFailed(false);
    void services.finance.readActivationFeeRecoveries(cursor).then((result) => {
      if (active) setPage((prior) => cursor && prior
        ? { ...result, items: [...prior.items, ...result.items] } : result);
    }).catch(() => {
      if (active) setFailed(true);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [cursor, refresh, services]);

  if (!page?.items.length && !failed) return null;

  return (
    <Surface style={{ gap: 10 }}>
      <NKText variant="label">Activation fee refunds</NKText>
      {failed ? (
        <View style={{ gap: 6 }}>
          <InlineAlert tone="danger" message="Activation refund history could not be loaded." />
          <Button variant="secondary" disabled={loading} onPress={() => setRefresh((value) => value + 1)}>Retry refund history</Button>
        </View>
      ) : null}
      {page?.items.map((item) => (
        <View key={item.recovery_id} style={{ gap: 6 }}>
          <NKText>{`${format(item.amount_minor)} · ${item.state === "refunded" ? "Refunded to your wallet" : "Refund needs review"}`}</NKText>
          <NKText variant="caption">{new Date(item.recorded_at).toLocaleDateString()}</NKText>
          {item.state === "refunded" ? (
            <Button variant="secondary" onPress={() => setReceipt(item)}>View activation refund receipt</Button>
          ) : null}
        </View>
      ))}
      {page?.next_before && !failed ? (
        <Button variant="secondary" disabled={loading} onPress={() => setCursor(page.next_before ?? undefined)}>Load earlier recoveries</Button>
      ) : null}
      {receipt ? (
        <BottomSheet visible title="Activation refund receipt" size="large" onClose={() => setReceipt(null)}
          footer={<Button variant="secondary" onPress={() => setReceipt(null)}>Close refund receipt</Button>}
        >
          <View style={{ gap: 10 }}>
            <StateCard state="success" title="Returned to your personal wallet" message={format(receipt.amount_minor)} />
            <NKText>Recorded {new Date(receipt.recorded_at).toLocaleString()}</NKText>
            <NKText variant="caption">Journal reference · {receipt.journal_batch_id}</NKText>
          </View>
        </BottomSheet>
      ) : null}
    </Surface>
  );
}
