import { ApiError } from "@undugu/api";
import type {
  DebitCeilings,
  DebitLimitPolicyDraft,
  DebitLimitPolicyHistory,
  DebitLimitPolicyView,
} from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert } from "@uvse/nativekit/components/feedback";
import {
  SessionTextField as TextField,
  SessionTOTPInput as TOTPInput,
} from "./session-activity";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { BottomSheet } from "@uvse/nativekit/components/overlays";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { createMobileIdempotencyKey } from "./idempotency";
import { useMobileSession } from "./session";

const CEILINGS = [
  ["transaction_minor", "Per transaction"],
  ["daily_minor", "Daily"],
  ["monthly_minor", "Monthly"],
] as const;
const SOURCES = [["member", "Member wallets"], ["organization", "Organization wallets"]] as const;
type Source = typeof SOURCES[number][0];
type PolicyTerms = Pick<DebitLimitPolicyDraft, Source | "time_zone">;
const SANDBOX_TERMS: PolicyTerms = {
  time_zone: "Africa/Nairobi",
  member: { transaction_minor: "500000", daily_minor: "1000000", monthly_minor: "3000000" },
  organization: { transaction_minor: "2500000", daily_minor: "5000000", monthly_minor: "10000000" },
};

type Confirmation = (
  | { kind: "draft"; policy: DebitLimitPolicyDraft }
  | { kind: "publish"; policy: DebitLimitPolicyView }
) & { key: string };

function exactMinor(kes: string): string {
  const match = /^(0|[1-9][0-9]{0,16})(?:\.([0-9]{1,2}))?$/.exec(kes.trim());
  if (!match) return "";
  const minor = BigInt(match[1] ?? "0") * 100n + BigInt((match[2] ?? "").padEnd(2, "0"));
  return minor > 0n && minor <= 9_223_372_036_854_775_807n ? minor.toString() : "";
}

function asKes(minor: string): string {
  const value = BigInt(minor);
  return `${value / 100n}.${String(value % 100n).padStart(2, "0")}`;
}

function convertCeilings(ceilings: DebitCeilings, convert: (value: string) => string): DebitCeilings {
  return {
    transaction_minor: convert(ceilings.transaction_minor),
    daily_minor: convert(ceilings.daily_minor),
    monthly_minor: convert(ceilings.monthly_minor),
  };
}

function ordered(ceilings: DebitCeilings) {
  const { transaction_minor: transaction, daily_minor: daily, monthly_minor: monthly } = ceilings;
  return transaction !== "" && daily !== "" && monthly !== "" &&
    BigInt(transaction) <= BigInt(daily) && BigInt(daily) <= BigInt(monthly);
}

function LimitSummary({ policy, format }: { policy: PolicyTerms; format: (minor: string) => string }) {
  return (
    <View style={{ gap: 8 }}>
      <NKText variant="caption" tone="muted">Business time zone · {policy.time_zone}</NKText>
      {SOURCES.map(([key, title]) => (
        <View key={key} style={{ gap: 4 }}>
          <NKText variant="label">{title}</NKText>
          {CEILINGS.map(([field, caption]) => (
            <NKText key={field} variant="caption">{caption} · {format(policy[key][field])}</NKText>
          ))}
        </View>
      ))}
    </View>
  );
}

export function DebitLimitPolicyManagement({ format }: { format: (minor: string) => string }) {
  const session = useMobileSession();
  const authorized = session.audience === "admin" && session.state.kind === "business" &&
    session.state.session?.capabilities.includes("finance.policy.manage") === true;
  if (!authorized) return null;
  return <DebitLimitsPanel format={format} />;
}

function DebitLimitsPanel({ format }: { format: (minor: string) => string }) {
  const { services, proveBusinessTotp } = useMobileSession();
  const [history, setHistory] = useState<DebitLimitPolicyHistory | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [loadFailed, setLoadFailed] = useState(false);
  const [form, setForm] = useState<PolicyTerms | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    void services.finance.readAdminDebitLimitPolicies().then((result) => {
      if (current) {
        setHistory(result);
        setLoadFailed(false);
      }
    }).catch(() => { if (current) setLoadFailed(true); });
    return () => { current = false; };
  }, [services, loadAttempt]);

  const latest = history?.items[0];
  function edit() {
    const terms = latest ?? history?.active_policy ?? SANDBOX_TERMS;
    setForm({
      time_zone: terms.time_zone,
      member: convertCeilings(terms.member, asKes),
      organization: convertCeilings(terms.organization, asKes),
    });
    setNotice(null);
    setError(null);
  }

  function review() {
    if (!form) return;
    const member = convertCeilings(form.member, exactMinor);
    const organization = convertCeilings(form.organization, exactMinor);
    if (!ordered(member) || !ordered(organization)) {
      setError("Enter positive KES amounts. The daily limit must cover one transaction, and the monthly limit must cover one day.");
      return;
    }
    setError(null);
    setConfirmation({
      kind: "draft",
      key: createMobileIdempotencyKey(),
      policy: { expected_version: latest?.version ?? 0, time_zone: form.time_zone, member, organization },
    });
  }

  async function confirm() {
    if (confirmation === null || !/^\d{6}$/.test(code)) return;
    setBusy(true);
    setError(null);
    let sent = false;
    try {
      await proveBusinessTotp(code);
      sent = true;
      if (confirmation.kind === "draft") {
        await services.finance.createAdminDebitLimitDraft(confirmation.policy, confirmation.key);
      } else {
        await services.finance.publishAdminDebitLimitPolicy(
          confirmation.policy.policy_id, confirmation.policy.version, confirmation.key,
        );
      }
      setNotice(confirmation.kind === "draft" ? "Wallet debit limit draft saved." : "Wallet debit limits published.");
      setForm(null);
      setConfirmation(null);
      setUncertain(false);
      setHistory(null);
      setLoadAttempt((current) => current + 1);
    } catch (failure) {
      const rejected = failure instanceof ApiError && failure.status >= 400 && failure.status < 500 && failure.status !== 408;
      if (sent && !rejected) {
        setUncertain(true);
        setError("The result could not be confirmed. Retry the same policy change.");
      } else {
        if (sent && rejected) setUncertain(false);
        if (failure instanceof ApiError && failure.code === "finance_policy_revision_conflict") {
          setError("The policy changed. Close this review and refresh before trying again.");
          setLoadAttempt((current) => current + 1);
          setForm(null);
        } else {
          setError(failure instanceof ApiError ? failure.message : "The policy change could not be completed.");
        }
      }
    } finally {
      setBusy(false);
      setCode("");
    }
  }

  function closeReview() {
    if (busy || uncertain) return;
    setConfirmation(null);
    setCode("");
    setError(null);
  }

  return (
    <Surface style={{ gap: 12 }}>
      <NKText variant="label">Wallet debit limits</NKText>
      <NKText variant="caption" tone="muted">Sandbox transfers and withdrawals share these limits. The total debit includes fees.</NKText>
      {loadFailed ? (
        <>
          <InlineAlert tone="danger" message="Wallet debit limits could not be loaded." />
          <Button variant="secondary" onPress={() => setLoadAttempt((current) => current + 1)}>Retry policy history</Button>
        </>
      ) : history ? (
        <>
          {history.active_policy ? (
            <>
              <NKText>Active policy · version {history.active_policy.version}</NKText>
              <LimitSummary policy={history.active_policy} format={format} />
            </>
          ) : <NKText tone="muted">No wallet debit policy is published.</NKText>}
          {history.items.map((policy) => (
            <NKText key={policy.policy_id} variant="caption">Debit limits · version {policy.version} · {policy.state}</NKText>
          ))}
          {!form ? (
            <>
              <Button variant="secondary" onPress={edit}>Configure wallet debit limits</Button>
              {latest?.state === "draft" ? (
                <Button onPress={() => {
                  setNotice(null);
                  setError(null);
                  setConfirmation({ kind: "publish", policy: latest, key: createMobileIdempotencyKey() });
                }}>Review debit limit publication</Button>
              ) : null}
            </>
          ) : (
            <>
              {SOURCES.map(([source, title]) => (
                <View key={source} style={{ gap: 8 }}>
                  <NKText variant="label">{title}</NKText>
                  {CEILINGS.map(([field, period]) => {
                    const label = `${title} · ${period} (KES)`;
                    return (
                      <TextField
                        key={field}
                        label={label}
                        aria-label={label}
                        keyboardType="decimal-pad"
                        value={form[source][field]}
                        onChangeText={(value) => setForm({ ...form, [source]: { ...form[source], [field]: value } })}
                      />
                    );
                  })}
                </View>
              ))}
              <Button onPress={review}>Review debit limit draft</Button>
              <Button variant="secondary" onPress={() => { setForm(null); setError(null); }}>Cancel edit</Button>
            </>
          )}
        </>
      ) : <NKText tone="muted">Loading wallet debit policies…</NKText>}
      {!confirmation && error ? <InlineAlert message={error} tone="danger" /> : null}
      {notice ? <InlineAlert message={notice} tone="success" /> : null}
      {confirmation ? (
        <BottomSheet
          visible
          title={confirmation.kind === "draft" ? "Confirm debit limit draft" : "Confirm debit limit publication"}
          size="large"
          dismissible={!busy && !uncertain}
          onClose={closeReview}
          footer={(
            <Button loading={busy} disabled={busy || !/^\d{6}$/.test(code)} onPress={() => void confirm()}>
              {uncertain ? "Retry policy change" : confirmation.kind === "draft" ? "Save debit limit draft" : "Publish debit limits"}
            </Button>
          )}
        >
          <View style={{ gap: 12 }}>
            <LimitSummary policy={confirmation.policy} format={format} />
            <TOTPInput label="Authenticator code" value={code} onChange={setCode} length={6} disabled={busy} />
            {error ? <InlineAlert message={error} tone="danger" /> : null}
          </View>
        </BottomSheet>
      ) : null}
    </Surface>
  );
}
