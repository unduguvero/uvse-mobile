import { ApiError } from "@undugu/api";
import type { DisciplineView, RecoveryQuoteView, RecoveryReviewView, RotationTermsView, SavingsRecoveryView } from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert, StateCard } from "@uvse/nativekit/components/feedback";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { BottomSheet } from "@uvse/nativekit/components/overlays";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { formatGrowKes, parseGrowKesMinor } from "./grow-money";
import { createMobileIdempotencyKey } from "./idempotency";
import { OnboardingCheckbox } from "./onboarding-chrome";
import { MgrGuaranteeRepayment } from "./mgr-guarantee-repayment";
import { useMobileSession } from "./session";
import {
  SessionPasswordField as PasswordField,
  SessionTextField as TextField,
  SessionTOTPInput as TOTPInput,
} from "./session-activity";

const noticeKinds = {
  "finance.contribution.mgr.recovery_notice": "wallet",
  "finance.contribution.mgr.savings_recovery_notice": "savings",
  "finance.contribution.mgr.discipline_notice": "discipline",
  "finance.contribution.mgr.rotation_terms_acceptance": "terms",
} as const;

type NoticeKind = (typeof noticeKinds)[keyof typeof noticeKinds];
type Notice = { kind: "wallet"; item: RecoveryReviewView }
  | { kind: "savings"; item: SavingsRecoveryView }
  | { kind: "discipline"; item: DisciplineView }
  | { kind: "terms"; item: RotationTermsView };
type Action = { kind: "wallet_authorize"; quote: RecoveryQuoteView }
  | { kind: "wallet_revoke"; obligationId: string; mandateId: string; terms: string }
  | { kind: "savings_authorize"; notice: SavingsRecoveryView }
  | { kind: "savings_revoke"; notice: SavingsRecoveryView }
  | { kind: "respond"; caseId: string; statement: string }
  | { kind: "terms"; terms: RotationTermsView };

const noticeTitle: Record<NoticeKind, string> = {
  wallet: "Own-wallet recovery",
  savings: "Personal savings recovery",
  discipline: "Rotation participation review",
  terms: "Next rotation terms",
};

function requiresWalletProof(action: Action) {
  return action.kind !== "respond" && action.kind !== "terms";
}

function dateAndTime(value: string) {
  return new Date(value).toLocaleString("en-KE", { timeZone: "Africa/Nairobi" });
}

export function mgrMemberNoticeKind(kind: string): NoticeKind | undefined {
  return Object.prototype.hasOwnProperty.call(noticeKinds, kind) ? noticeKinds[kind as keyof typeof noticeKinds] : undefined;
}

export function MgrMemberNotice({ id, kind, close }: { id: string; kind: NoticeKind; close: () => void }) {
  const { services, proveBusinessTotp } = useMobileSession();
  const api = services.mgrMemberNotices;
  const [detail, setDetail] = useState<Notice>();
  const [refresh, setRefresh] = useState(0);
  const [loadFailed, setLoadFailed] = useState(false);
  const [error, setError] = useState<string>();
  const [amount, setAmount] = useState("");
  const [expiry, setExpiry] = useState("");
  const [statement, setStatement] = useState("");
  const [pin, setPin] = useState("");
  const [code, setCode] = useState("");
  const [consent, setConsent] = useState(false);
  const [pending, setPending] = useState<{ action: Action; key: string }>();
  const [uncertain, setUncertain] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoadFailed(false);
    setDetail(undefined);
    const request: Promise<Notice> = kind === "wallet"
      ? api.readWalletNotice(id, controller.signal).then((item) => ({ kind, item }))
      : kind === "savings"
        ? api.readSavingsNotice(id, controller.signal).then((item) => ({ kind, item }))
        : kind === "discipline"
          ? api.readDisciplineNotice(id, controller.signal).then((item) => ({ kind, item }))
          : api.readRotationTerms(id, controller.signal).then((item) => ({ kind, item }));
    void request.then((value) => {
      if (!controller.signal.aborted) setDetail(value);
    }).catch(() => {
      if (!controller.signal.aborted) setLoadFailed(true);
    });
    return () => controller.abort();
  }, [api, id, kind, refresh]);

  function start(action: Action) {
    setError(undefined);
    setConsent(false);
    setPending({ action, key: createMobileIdempotencyKey() });
  }

  function goBack() {
    if (busy || uncertain) return;
    if (pending) {
      setPending(undefined);
      setPin("");
      setCode("");
      setError(undefined);
    } else close();
  }

  async function quote(obligationId: string, remainingMinor: string) {
    const maximumMinor = Number(parseGrowKesMinor(amount));
    const ends = new Date(`${expiry}T20:59:59.000Z`);
    if (!Number.isSafeInteger(maximumMinor) || maximumMinor < 1 || maximumMinor > Number(remainingMinor) ||
        !/^\d{4}-\d{2}-\d{2}$/.test(expiry) || !Number.isFinite(ends.getTime()) ||
        ends.toISOString().slice(0, 10) !== expiry) {
      setError("Enter a maximum within the outstanding amount and a valid expiry date.");
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      const result = await api.quoteWalletRecovery(obligationId, { maximum_minor: maximumMinor, expires_at: ends.toISOString() });
      if (result.obligation_id !== obligationId) throw new Error("Recovery quote mismatch");
      start({ kind: "wallet_authorize", quote: result });
    } catch {
      setError("These terms are unavailable. Check the notice and expiry again.");
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    if (!pending || busy || !consent) return;
    const { action, key } = pending;
    const protectWallet = requiresWalletProof(action);
    const authenticate = action.kind !== "respond";
    if ((protectWallet && !/^\d{6}$/.test(pin)) || (authenticate && !/^\d{6}$/.test(code))) return;
    setBusy(true);
    setError(undefined);
    let requested = false;
    try {
      if (authenticate && !await proveBusinessTotp(code)) {
        setError("Authenticator verification could not be completed.");
        return;
      }
      requested = true;
      switch (action.kind) {
        case "wallet_authorize":
          await api.authorizeWalletRecovery(action.quote.obligation_id, {
            maximum_minor: Number(action.quote.maximum_minor), expires_at: action.quote.expires_at,
            terms_digest: action.quote.terms_digest, accept_terms: true, wallet_pin: pin,
          }, key);
          break;
        case "wallet_revoke":
          await api.revokeWalletRecovery(action.obligationId, action.mandateId, { terms_digest: action.terms, wallet_pin: pin }, key);
          break;
        case "savings_authorize":
          await api.authorizeSavingsRecovery(id, {
            maximum_minor: Number(action.notice.maximum_minor), expires_at: action.notice.expires_at,
            savings_account_id: action.notice.savings_account_id, terms_digest: action.notice.terms_digest,
            accept_terms: true, wallet_pin: pin,
          }, key);
          break;
        case "savings_revoke":
          await api.revokeSavingsRecovery(id, { terms_digest: action.notice.terms_digest, wallet_pin: pin }, key);
          break;
        case "respond":
          await api.respondToDiscipline(action.caseId, { statement: action.statement }, key);
          break;
        case "terms":
          await api.acceptRotationTerms(id, { terms_digest: action.terms.terms_digest, accept_terms: true }, key);
          break;
      }
      setPending(undefined);
      setUncertain(false);
      setRefresh((value) => value + 1);
    } catch (failure) {
      if (!requested) setError("Authenticator verification could not be completed.");
      else if (uncertain || !(failure instanceof ApiError) || failure.status >= 500 || failure.status === 408) {
        setUncertain(true);
        setError("The outcome is uncertain. Retry this exact action with the same authorization.");
      } else if (failure.code === "wallet_pin_invalid") setError("Check your Wallet PIN.");
      else {
        setError("This action is unavailable. Review the current notice.");
        setPending(undefined);
        setRefresh((value) => value + 1);
      }
    } finally {
      setBusy(false);
      setPin("");
      setCode("");
    }
  }

  const wallet = detail?.kind === "wallet" ? detail.item : null;
  const savings = detail?.kind === "savings" ? detail.item : null;
  const discipline = detail?.kind === "discipline" ? detail.item : null;
  const terms = detail?.kind === "terms" ? detail.item : null;
  const mandate = wallet?.mandate;
  const activeWalletMandate = mandate && !mandate.revoked_at && !mandate.consumed_at && new Date(mandate.expires_at).getTime() > Date.now();
  const activeSavingsMandate = savings?.mandate_id && !savings.revoked_at && !savings.applied && new Date(savings.expires_at).getTime() > Date.now();
  const needsWalletProof = pending ? requiresWalletProof(pending.action) : false;
  const needsTotp = pending !== undefined && pending.action.kind !== "respond";

  return (
    <BottomSheet visible size="large" title={noticeTitle[kind]} onClose={goBack} dismissible={!busy && !uncertain}
      footer={(
        <View style={{ gap: 8 }}>
          {pending ? <Button loading={busy} disabled={busy || !consent || (needsWalletProof && pin.length !== 6) || (needsTotp && code.length !== 6)}
            onPress={() => void submit()}>{uncertain ? "Retry this request" : "Confirm"}</Button> : null}
          <Button variant="secondary" onPress={goBack} disabled={busy || uncertain}>{pending ? "Back" : "Close"}</Button>
        </View>
      )}>
      <View style={{ gap: 10 }}>
        {error ? <InlineAlert tone="danger" message={error} /> : null}
        {loadFailed ? <StateCard state="error" title="Notice unavailable" onAction={() => setRefresh((value) => value + 1)} actionLabel="Reload notice" /> : null}
        {!detail && !loadFailed ? <StateCard state="loading" title="Loading your private notice" /> : null}
        {pending ? (
          <>
            {pending.action.kind === "wallet_authorize" ? <Surface><NKText>{`Allow one recovery attempt from your own wallet up to ${formatGrowKes(pending.action.quote.maximum_minor)} from ${dateAndTime(pending.action.quote.eligible_at)} until ${dateAndTime(pending.action.quote.expires_at)}.`}</NKText></Surface> : null}
            {pending.action.kind === "savings_authorize" ? <Surface><NKText>{`Allow recovery from your ordinary personal savings up to ${formatGrowKes(pending.action.notice.maximum_minor)}. The authorization expires ${dateAndTime(pending.action.notice.expires_at)}.`}</NKText></Surface> : null}
            {pending.action.kind === "respond" ? <NKText>{pending.action.statement}</NKText> : null}
            {pending.action.kind === "terms" ? <NKText>{`You are accepting ${formatGrowKes(pending.action.terms.amount_minor)} ${pending.action.terms.recurrence} for rotation ${pending.action.terms.rotation_number}.`}</NKText> : null}
            {pending.action.kind.endsWith("_revoke") ? <NKText>Revoke this recovery authorization. Any deduction already posted remains in your records.</NKText> : null}
            <OnboardingCheckbox checked={consent} onChange={setConsent} disabled={busy || uncertain}
              label={pending.action.kind === "respond" ? "Submit this exact response" : "I confirm this action"} />
            {needsWalletProof ? (
              <PasswordField label="Wallet PIN" value={pin} keyboardType="number-pad" autoComplete="off" maxLength={6} editable={!busy}
                onChangeText={(value) => setPin(value.replace(/\D/g, "").slice(0, 6))} />
            ) : null}
            {needsTotp ? <TOTPInput label="Authenticator code" value={code} onChange={setCode} length={6} disabled={busy} /> : null}
          </>
        ) : wallet ? (
          <>
            {wallet.outstanding_minor ? <NKText>Outstanding · {formatGrowKes(wallet.outstanding_minor)}</NKText> : null}
            {wallet.eligible_at ? <NKText>Earliest recovery · {dateAndTime(wallet.eligible_at)} EAT</NKText> : null}
            {wallet.attempt ? <NKText>A recovery attempt is recorded for this obligation.</NKText> : null}
            {wallet.attempt ? <MgrGuaranteeRepayment key={wallet.obligation_id}
              obligationId={wallet.obligation_id} outstanding={wallet.outstanding_minor ?? null} /> : null}
            {activeWalletMandate ? (
              <Button variant="secondary" onPress={() => start({ kind: "wallet_revoke", obligationId: wallet.obligation_id,
                mandateId: mandate.mandate_id, terms: mandate.terms_digest })}>Review revocation</Button>
            ) : wallet.eligible_at && wallet.outstanding_minor && Number(wallet.outstanding_minor) > 0 && !wallet.unavailable_reason ? (
              <>
                <TextField label="Maximum recovery amount (KES)" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" editable={!busy} />
                <TextField label="Expiry date in Nairobi (YYYY-MM-DD)" value={expiry} onChangeText={setExpiry} editable={!busy} />
                <Button loading={busy} disabled={busy} onPress={() => void quote(wallet.obligation_id, wallet.outstanding_minor!)}>Review wallet mandate</Button>
              </>
            ) : null}
          </>
        ) : savings ? (
          <>
            <NKText>Source · Your ordinary personal savings</NKText>
            <NKText>Maximum · {formatGrowKes(savings.maximum_minor)}</NKText>
            {savings.eligible_at ? <NKText>Earliest recovery · {dateAndTime(savings.eligible_at)} EAT</NKText> : null}
            <NKText>Expires · {dateAndTime(savings.expires_at)} EAT</NKText>
            {savings.applied ? <NKText>Savings recovery was applied to this obligation.</NKText> : null}
            {activeSavingsMandate ? <Button variant="secondary" onPress={() => start({ kind: "savings_revoke", notice: savings })}>Review revocation</Button>
              : !savings.mandate_id && new Date(savings.expires_at).getTime() > Date.now() && Number.isSafeInteger(Number(savings.maximum_minor))
                ? <Button onPress={() => start({ kind: "savings_authorize", notice: savings })}>Review savings mandate</Button> : null}
          </>
        ) : discipline ? (
          <>
            <NKText>Rotation {discipline.rotation_number} · {discipline.state.replaceAll("_", " ")}</NKText>
            {discipline.response_due_at ? <NKText>Response window · {dateAndTime(discipline.response_due_at)} EAT</NKText> : null}
            {discipline.response ? <NKText>Your response · {discipline.response}</NKText> : null}
            {!discipline.response && ["response_window", "group_review", "cbo_review"].includes(discipline.state) ? (
              <>
                <TextField label="Your private response" value={statement} onChangeText={setStatement} multiline maxLength={300} />
                <Button disabled={!statement.trim()} onPress={() => start({ kind: "respond", caseId: discipline.case_id, statement: statement.trim() })}>Review my response</Button>
              </>
            ) : null}
          </>
        ) : terms ? (
          <>
            <NKText>Rotation {terms.rotation_number} · {formatGrowKes(terms.amount_minor)} {terms.recurrence}</NKText>
            {terms.accepted_at ? <NKText>Accepted · {dateAndTime(terms.accepted_at)} EAT</NKText> : null}
            {terms.state === "stale" ? <NKText>These terms are no longer available for acceptance.</NKText> : null}
            {terms.state === "awaiting_assent" && !terms.accepted_at && terms.notification_id === id ? (
              <Button onPress={() => start({ kind: "terms", terms })}>Review acceptance</Button>
            ) : null}
          </>
        ) : null}
      </View>
    </BottomSheet>
  );
}
