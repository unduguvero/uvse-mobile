import { ApiError } from "@undugu/api";
import type { EligibilityPolicyDraftRequest, EligibilityPolicyView } from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert } from "@uvse/nativekit/components/feedback";
import { SwitchField } from "@uvse/nativekit/components/inputs";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { BottomSheet } from "@uvse/nativekit/components/overlays";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { createMobileIdempotencyKey } from "./idempotency";
import { useMobileSession } from "./session";
import {
  SessionTextField as TextField,
  SessionTOTPInput as TOTPInput,
} from "./session-activity";

const DAY_SECONDS = 86_400;
const DEFAULT_GRACE_DAYS = 7;

type PolicyAction = (
  | { kind: "draft"; payload: EligibilityPolicyDraftRequest }
  | { kind: "publish"; policy: EligibilityPolicyView }
) & { key: string };

export function BranchEligibilityPolicyManagement() {
  const { audience, state } = useMobileSession();
  const selected = state.kind === "business" ? state.session : null;
  if (audience !== "admin" || selected?.role !== "branch_admin" || !selected.organization_id
    || !selected.capabilities.includes("finance.eligibility.manage")) return null;
  return <BranchEligibilityPolicy key={selected.session_id} branchId={selected.organization_id} />;
}

function policyStatus(policy: EligibilityPolicyView) {
  if (policy.state === "draft") return "Draft";
  return policy.effective_at && Date.parse(policy.effective_at) > Date.now() ? "Scheduled" : "Published";
}

function explainPolicyError(failure: unknown, sent: boolean) {
  if (!sent) return "Authenticator verification could not be completed.";
  if (failure instanceof ApiError) {
    switch (failure.code) {
      case "finance_eligibility_revision_conflict":
        return "The policy changed. Refresh its history before reviewing again.";
      case "finance_eligibility_notice_not_future":
        return "Choose a future notice date in a new draft.";
      case "finance_eligibility_access_denied":
        return "Your selected Branch no longer grants permission to change its policy.";
    }
  }
  return "The change could not be confirmed. Retry this review to check the result.";
}

function BranchEligibilityPolicy({ branchId }: { branchId: string }) {
  const { services, proveBusinessTotp } = useMobileSession();
  const [items, setItems] = useState<EligibilityPolicyView[] | null>(null);
  const [readFailed, setReadFailed] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [editing, setEditing] = useState(false);
  const [kyc, setKyc] = useState(false);
  const [activation, setActivation] = useState(false);
  const [days, setDays] = useState(String(DEFAULT_GRACE_DAYS));
  const [noticeOn, setNoticeOn] = useState("");
  const [action, setAction] = useState<PolicyAction | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    setReadFailed(false);
    void services.finance.readBranchEligibilityPolicies(branchId).then((result) => {
      if (active) setItems(result.items);
    }).catch(() => {
      if (active) setReadFailed(true);
    });
    return () => { active = false; };
  }, [branchId, refresh, services]);

  const latest = items?.[0];
  const current = items?.filter((row) => row.effective_at && Date.parse(row.effective_at) <= Date.now())
    .sort((left, right) => Date.parse(right.effective_at!) - Date.parse(left.effective_at!))[0];
  const needsNotice = kyc || activation;
  const confirmation = action?.kind === "draft" ? action.payload : action?.policy;

  function startDraft() {
    const preferred = latest ?? current;
    setKyc(preferred?.kyc_required ?? false);
    setActivation(preferred?.activation_fee_required ?? false);
    const currentGrace = preferred && (preferred.kyc_required || preferred.activation_fee_required)
      && preferred.grace_period_seconds % DAY_SECONDS === 0
      ? preferred.grace_period_seconds / DAY_SECONDS : DEFAULT_GRACE_DAYS;
    setDays(String(currentGrace));
    setNoticeOn(new Date(Date.now() + DAY_SECONDS * 1000).toISOString().slice(0, 10));
    setError(null);
    setNotice(null);
    setEditing(true);
  }

  function reviewDraft() {
    const noticeDate = new Date(`${noticeOn}T00:00:00.000Z`);
    const grace = Number(days) * DAY_SECONDS;
    if (needsNotice && (
      !/^\d{1,5}$/.test(days) || grace > 2_147_483_647
      || !/^\d{4}-\d{2}-\d{2}$/.test(noticeOn) || !Number.isFinite(noticeDate.getTime())
      || noticeDate.getTime() <= Date.now() || noticeDate.toISOString().slice(0, 10) !== noticeOn
    )) {
      setError("Enter a future UTC notice date and a whole number of grace days.");
      return;
    }
    setError(null);
    setAction({
      kind: "draft",
      key: createMobileIdempotencyKey(),
      payload: {
        expected_version: latest?.version ?? 0,
        kyc_required: kyc,
        activation_fee_required: activation,
        grace_period_seconds: needsNotice ? grace : 0,
        notice_effective_at: needsNotice ? noticeDate.toISOString() : null,
      },
    });
  }

  async function confirm() {
    if (!action || busy || !/^\d{6}$/.test(code)) return;
    setBusy(true);
    setError(null);
    let sent = false;
    try {
      await proveBusinessTotp(code);
      sent = true;
      if (action.kind === "draft") {
        await services.finance.createBranchEligibilityDraft(branchId, action.payload, action.key);
      } else {
        await services.finance.publishBranchEligibilityPolicy(branchId, action.policy, action.key);
      }
      setNotice(action.kind === "draft" ? "Eligibility policy draft saved." : "Eligibility policy published.");
      setEditing(false);
      setAction(null);
      setItems(null);
      setRefresh((value) => value + 1);
    } catch (failure) {
      setError(explainPolicyError(failure, sent));
    } finally {
      setBusy(false);
      setCode("");
    }
  }

  function closeConfirmation() {
    if (busy) return;
    if (error) {
      setEditing(false);
      setItems(null);
      setRefresh((value) => value + 1);
    }
    setAction(null);
    setError(null);
    setCode("");
  }

  return (
    <Surface style={{ gap: 12 }}>
      <NKText variant="label">Branch eligibility policy</NKText>
      {notice ? <InlineAlert tone="success" message={notice} /> : null}
      {readFailed ? (
        <View style={{ gap: 8 }}>
          <InlineAlert tone="danger" message="Eligibility policy history could not be loaded." />
          <Button variant="secondary" onPress={() => setRefresh((value) => value + 1)}>Retry policy history</Button>
        </View>
      ) : null}
      {items && !readFailed ? (
        <View style={{ gap: 10 }}>
          <NKText>{current
            ? `Current requirements · KYC ${current.kyc_required ? "on" : "off"} · Activation fee ${current.activation_fee_required ? "on" : "off"}`
            : "No Branch eligibility policy is in effect."}</NKText>
          {items.map((item) => (
            <View key={item.policy_id} style={{ gap: 4 }}>
              <NKText variant="label">{`Version ${item.version} · ${policyStatus(item)}`}</NKText>
              <NKText variant="caption">{`KYC ${item.kyc_required ? "on" : "off"} · Activation fee ${item.activation_fee_required ? "on" : "off"}`}</NKText>
              {item.effective_at ? <NKText variant="caption">Effective {new Date(item.effective_at).toLocaleString()}</NKText> : null}
            </View>
          ))}
          {latest?.state === "draft" ? (
            <Button variant="secondary" onPress={() => {
              setError(null);
              setNotice(null);
              setAction({ kind: "publish", policy: latest, key: createMobileIdempotencyKey() });
            }}>Review publication</Button>
          ) : null}
          {!editing ? <Button onPress={startDraft}>Draft eligibility policy</Button> : null}
        </View>
      ) : null}
      {editing ? (
        <View style={{ gap: 10 }}>
          <SwitchField label="Require verified KYC" value={kyc} onValueChange={setKyc} />
          <SwitchField label="Require activation fee" value={activation} onValueChange={setActivation} />
          {needsNotice ? (
            <View style={{ gap: 8 }}>
              <TextField label="Notice date (UTC)" value={noticeOn} onChangeText={setNoticeOn}
                placeholder="YYYY-MM-DD" maxLength={10} />
              <TextField label="Grace period in days" value={days} onChangeText={setDays}
                keyboardType="number-pad" maxLength={5} />
            </View>
          ) : null}
          {error && !action ? <InlineAlert tone="danger" message={error} /> : null}
          <Button onPress={reviewDraft}>Review eligibility draft</Button>
          <Button variant="secondary" onPress={() => setEditing(false)}>Cancel draft</Button>
        </View>
      ) : null}
      {action && confirmation ? (
        <BottomSheet visible title={action.kind === "draft" ? "Review eligibility draft" : "Review publication"}
          size="large" dismissible={!busy} onClose={closeConfirmation}
          footer={<Button loading={busy} disabled={busy || !/^\d{6}$/.test(code)} onPress={() => void confirm()}>
            {action.kind === "draft" ? "Save eligibility draft" : "Publish eligibility policy"}
          </Button>}
        >
          <View style={{ gap: 10 }}>
            <NKText>{`Verified KYC · ${confirmation.kyc_required ? "Required" : "Optional"}`}</NKText>
            <NKText>{`Activation fee · ${confirmation.activation_fee_required ? "Required" : "Optional"}`}</NKText>
            {confirmation.notice_effective_at ? (
              <NKText variant="caption">{`Notice ${confirmation.notice_effective_at.slice(0, 10)} UTC · ${confirmation.grace_period_seconds / DAY_SECONDS} days of grace`}</NKText>
            ) : null}
            <TOTPInput label="Authenticator code" value={code} onChange={setCode} length={6} disabled={busy} />
            {error ? <InlineAlert tone="danger" message={error} /> : null}
          </View>
        </BottomSheet>
      ) : null}
    </Surface>
  );
}
