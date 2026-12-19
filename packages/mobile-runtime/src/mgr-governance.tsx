import { ApiError } from "@undugu/api";
import type { Cadence, DisciplineQueuePage, DisciplineView, EnrollmentPreview, ExecutiveOffice, RotationTermsView } from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert, StateCard } from "@uvse/nativekit/components/feedback";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { BottomSheet } from "@uvse/nativekit/components/overlays";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { formatGrowKes, parseGrowKesMinor } from "./grow-money";
import { createMobileIdempotencyKey } from "./idempotency";
import { useMobileSession } from "./session";
import { SessionTextField as TextField, SessionTOTPInput as TOTPInput } from "./session-activity";

const officeLabel: Record<ExecutiveOffice, string> = { chairperson: "Chairperson", secretary: "Secretary", treasurer: "Treasurer" };
const offices: ExecutiveOffice[] = ["chairperson", "secretary", "treasurer"];
export type GovernanceReview = { title: string; description: string; submit: (key: string) => Promise<unknown> };

export function ConfirmGovernance({ review, close, saved }: { review: GovernanceReview; close: () => void; saved: () => void }) {
  const { proveBusinessTotp } = useMobileSession();
  const [key] = useState(createMobileIdempotencyKey);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState<string>();

  async function submit() {
    if (busy || !/^\d{6}$/.test(code)) return;
    setBusy(true);
    setError(undefined);
    let requested = false;
    try {
      if ((await proveBusinessTotp(code))?.verified !== true) {
        setError("Authenticator verification could not be completed.");
        return;
      }
      requested = true;
      await review.submit(key);
      saved();
    } catch (failure) {
      if (!requested) setError("Authenticator verification could not be completed.");
      else if (uncertain || !(failure instanceof ApiError) || failure.code === "response_invalid" ||
        failure.status >= 500 || failure.status === 408) {
        setUncertain(true);
        setError("The outcome could not be confirmed. Retry this exact decision.");
      } else setError("This action is unavailable for the current case, terms or role.");
    } finally {
      setCode("");
      setBusy(false);
    }
  }

  return (
    <BottomSheet visible size="large" title={review.title} onClose={close} dismissible={!busy && !uncertain}
      footer={(
        <View style={{ gap: 8 }}>
          <Button loading={busy} disabled={busy || code.length !== 6}
            onPress={() => void submit()}>{uncertain ? "Retry this decision" : "Confirm decision"}</Button>
          <Button variant="secondary" disabled={busy || uncertain} onPress={close}>Back</Button>
        </View>
      )}>
      <View style={{ gap: 12 }}>
        <NKText>{review.description}</NKText>
        <TOTPInput label="Authenticator code" value={code} onChange={setCode} length={6} disabled={busy} />
        {error ? <InlineAlert tone="danger" message={error} /> : null}
      </View>
    </BottomSheet>
  );
}

export function MgrRotationTerms({ programId, executiveOffice }: { programId: string; executiveOffice: ExecutiveOffice | null }) {
  const { services } = useMobileSession();
  const api = services.mgrGovernance;
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState<EnrollmentPreview>();
  const [terms, setTerms] = useState<RotationTermsView>();
  const [review, setReview] = useState<GovernanceReview>();
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [amount, setAmount] = useState("");
  const [cadence, setCadence] = useState<Cadence>("monthly");

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setLoading(true);
    setFailed(false);
    void Promise.all([
      api.readRotationPreview(programId, controller.signal),
      api.readProposedTerms(programId, controller.signal).catch((failure: unknown) => {
        if (failure instanceof ApiError && failure.code === "merry_go_round_terms_unavailable") return undefined;
        throw failure;
      }),
    ]).then(([next, proposed]) => {
      if (!controller.signal.aborted) {
        setPreview(next);
        setTerms(proposed);
        if (next.recurrence === "weekly" || next.recurrence === "monthly") setCadence(next.recurrence);
      }
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [api, open, programId, refresh]);

  const nextAmount = Number(parseGrowKesMinor(amount));
  return (
    <>
      <Button variant="secondary" onPress={() => setOpen(true)}>Review next rotation terms</Button>
      {open && !review ? (
        <BottomSheet visible size="large" title="Next rotation terms" onClose={() => setOpen(false)}
          footer={<Button variant="secondary" onPress={() => setOpen(false)}>Close</Button>}>
          <View style={{ gap: 10 }}>
            {loading ? <StateCard state="loading" title="Loading current terms" /> : null}
            {failed ? <StateCard state="error" title="Next rotation terms unavailable" actionLabel="Retry" onAction={() => setRefresh((value) => value + 1)} /> : null}
            {preview && !failed && !loading ? (
              <>
                <NKText variant="label">Rotation {preview.rotation_number}</NKText>
                <NKText>Current terms · {formatGrowKes(preview.assigned_minor)} {preview.recurrence}</NKText>
                {terms ? (
                  <>
                    <NKText>Proposed terms · {formatGrowKes(terms.amount_minor)} {terms.recurrence}</NKText>
                    <NKText tone="muted">{terms.approved_offices.length} of 3 executive approvals recorded</NKText>
                    {terms.state === "awaiting_assent" ? <NKText>Continuing members can accept the approved terms in Notifications.</NKText> : null}
                    {terms.state === "awaiting_approval" ? (
                      <>
                        <NKText tone="muted">Review the open office. The Group’s current appointments and any conflict determine who can approve.</NKText>
                        {offices.filter((office) => !terms.approved_offices.includes(office)).map((office) => (
                          <Button key={office} variant="secondary" onPress={() => setReview({
                            title: `Approve as ${officeLabel[office]}`,
                            description: `${formatGrowKes(terms.amount_minor)} ${terms.recurrence} for rotation ${terms.rotation_number}.`,
                            submit: (key) => api.approveTerms(programId, terms.proposal_id, { office, terms_digest: terms.terms_digest, approve: true }, key),
                          })}>Review {officeLabel[office]} approval</Button>
                        ))}
                      </>
                    ) : null}
                  </>
                ) : executiveOffice ? (
                  <>
                    <TextField label="Proposed contribution amount (KES)" keyboardType="decimal-pad" value={amount} onChangeText={setAmount} />
                    <View style={{ flexDirection: "row", gap: 8 }}>
                      <Button variant={cadence === "weekly" ? "primary" : "secondary"} onPress={() => setCadence("weekly")}>Weekly</Button>
                      <Button variant={cadence === "monthly" ? "primary" : "secondary"} onPress={() => setCadence("monthly")}>Monthly</Button>
                    </View>
                    <Button disabled={!Number.isSafeInteger(nextAmount) || nextAmount < 3} onPress={() => setReview({
                      title: "Propose next rotation terms",
                      description: `${formatGrowKes(String(nextAmount))} ${cadence} for rotation ${preview.rotation_number}. Executive approvals and member acceptance follow.`,
                      submit: (key) => api.proposeTerms(programId, { rotation_number: preview.rotation_number, amount_minor: nextAmount, recurrence: cadence }, key),
                    })}>Review proposal</Button>
                  </>
                ) : null}
              </>
            ) : null}
          </View>
        </BottomSheet>
      ) : null}
      {review ? <ConfirmGovernance review={review} close={() => setReview(undefined)} saved={() => {
        setReview(undefined);
        setAmount("");
        setRefresh((value) => value + 1);
      }} /> : null}
    </>
  );
}

export function MgrDisciplineQueue({ organizationId, audience }: { organizationId: string; audience: "client" | "admin" }) {
  const { services } = useMobileSession();
  const api = services.mgrGovernance;
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState<DisciplineQueuePage>();
  const [cursor, setCursor] = useState<string>();
  const [caseDetail, setCaseDetail] = useState<DisciplineView>();
  const [review, setReview] = useState<GovernanceReview>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setBusy(true);
    setFailed(false);
    void api.readDisciplineQueue(audience, organizationId, cursor, controller.signal).then((next) => {
      if (!controller.signal.aborted) setPage((current) => cursor && current ? { ...next, items: [...current.items, ...next.items] } : next);
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    }).finally(() => {
      if (!controller.signal.aborted) setBusy(false);
    });
    return () => controller.abort();
  }, [api, audience, cursor, open, organizationId, refresh]);

  async function openCase(caseId: string) {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      const result = await api.readDisciplineCase(audience, caseId);
      setCaseDetail(result);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  function goBack() {
    if (caseDetail) setCaseDetail(undefined);
    else setOpen(false);
  }

  return (
    <Surface style={{ gap: 8 }}>
      <NKText variant="label">Rotation participation reviews</NKText>
      <Button variant="secondary" onPress={() => setOpen(true)}>Open review queue</Button>
      {open && !review ? (
        <BottomSheet visible size="large" title="Rotation participation reviews" onClose={goBack}
          footer={<Button variant="secondary" disabled={busy} onPress={goBack}>{caseDetail ? "Back to queue" : "Close"}</Button>}>
          <View style={{ gap: 10 }}>
            {busy ? <StateCard state="loading" title="Loading authorized cases" /> : null}
            {failed ? <StateCard state="error" title="Review unavailable" actionLabel="Refresh queue" onAction={() => setRefresh((value) => value + 1)} /> : null}
            {caseDetail && !failed ? (
              <>
                <NKText>Rotation {caseDetail.rotation_number} · {caseDetail.state.replaceAll("_", " ")}</NKText>
                <NKText tone="muted">{caseDetail.approved_offices.length} of 3 Group approvals</NKText>
                {caseDetail.response ? <NKText>{caseDetail.response}</NKText> : <NKText tone="muted">No response recorded.</NKText>}
                {audience === "client" && caseDetail.state === "group_review" ? caseDetail.eligible_offices.map((office) => (
                  <View key={office} style={{ gap: 6 }}>
                    <NKText variant="label">{officeLabel[office]}</NKText>
                    {[true, false].map((approve) => <Button key={String(approve)} variant="secondary" onPress={() => setReview({
                      title: approve ? "Approve Group review" : "Refuse Group review",
                      description: `${officeLabel[office]} decision on participation in future rotations. An independent CBO Admin reviews an approved case.`,
                      submit: (key) => api.voteOnDiscipline(caseDetail.case_id, { office, approve }, key),
                    })}>{approve ? "Review approval" : "Review refusal"}</Button>)}
                  </View>
                )) : null}
                {audience === "admin" && caseDetail.state === "cbo_review" ? [true, false].map((confirm) => (
                  <Button key={String(confirm)} variant="secondary" onPress={() => setReview({
                    title: confirm ? "Confirm exclusion" : "Refuse exclusion",
                    description: confirm ? "Confirm exclusion from future rotations after the Group’s decision." : "Refuse the Group’s decision to exclude this member from future rotations.",
                    submit: (key) => api.decideDiscipline(caseDetail.case_id, { confirm }, key),
                  })}>{confirm ? "Review confirmation" : "Review refusal"}</Button>
                )) : null}
              </>
            ) : !failed && !busy && page?.items.length === 0 ? <StateCard state="empty" title="No cases available to review" />
              : !failed ? page?.items.map((item) => <Surface key={item.case_id} style={{ gap: 6 }}>
                <NKText>Rotation {item.rotation_number}</NKText>
                <Button variant="secondary" disabled={busy} onPress={() => void openCase(item.case_id)}>Review case</Button>
              </Surface>) : null}
            {!caseDetail && page?.next_cursor && !failed ? <Button variant="secondary" disabled={busy}
              onPress={() => setCursor(page.next_cursor ?? undefined)}>Load more cases</Button> : null}
          </View>
        </BottomSheet>
      ) : null}
      {review ? <ConfirmGovernance review={review} close={() => setReview(undefined)} saved={() => {
        setReview(undefined);
        setCaseDetail(undefined);
        setCursor(undefined);
        setRefresh((value) => value + 1);
      }} /> : null}
    </Surface>
  );
}
