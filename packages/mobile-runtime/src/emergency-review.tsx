import { ApiError } from "@undugu/api";
import type { EmergencyDecision, EmergencyReviewPage, EmergencyReviewView, FinanceRequestView } from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert } from "@uvse/nativekit/components/feedback";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { BottomSheet } from "@uvse/nativekit/components/overlays";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { useMobileSession } from "./session";
import { SessionTextField as TextField, SessionTOTPInput as TOTPInput } from "./session-activity";

const reviewScope = "Priority applies to review order. The standard payment approvals still apply.";

function PriorityStatus({ item }: { item: EmergencyReviewView }) {
  return <NKText>{item.state === "pending" ? "Priority review requested" : item.priority_active ? "Priority review active" :
    item.state === "declined" ? "Priority request declined" : "Priority review completed"}</NKText>;
}

export function ClientEmergencyReview({ payment }: { payment: FinanceRequestView }) {
  const { services } = useMobileSession();
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState<EmergencyReviewView>();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState<string>();
  const api = services.emergencyReview;
  const revision = payment.revision;
  if (payment.state !== "pending_approval" || !payment.source_organization_id || !revision) return null;

  async function inspect() {
    if (busy) return;
    setOpen(true);
    setBusy(true);
    setError(undefined);
    try {
      setCurrent(await api.readOwnReview(payment.request_id));
      setLoaded(true);
      setUncertain(false);
    } catch (failure) {
      if (failure instanceof ApiError && failure.code === "emergency_review_not_found") setLoaded(true);
      else setError("Priority review status is unavailable for this request.");
    } finally {
      setBusy(false);
    }
  }

  async function requestPriority() {
    if (busy || !revision || !reason.trim()) return;
    setBusy(true);
    setError(undefined);
    try {
      const result = await api.requestPriority(payment.request_id, { request_revision: revision, reason: reason.trim() });
      setCurrent(result);
      setReason("");
      setUncertain(false);
    } catch (failure) {
      if (uncertain || !(failure instanceof ApiError) || failure.status >= 500 || failure.status === 408) {
        setUncertain(true);
        setError("The outcome could not be confirmed. Retry this same priority request or check its status.");
      } else setError("This payment is unavailable for priority review.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button variant="secondary" loading={busy && !open} onPress={() => void inspect()}>Priority review</Button>
      {open ? (
        <BottomSheet visible size="large" title="Priority review" onClose={() => { if (!busy) setOpen(false); }}
          dismissible={!busy} footer={<Button variant="secondary" disabled={busy} onPress={() => setOpen(false)}>Close</Button>}>
          <View style={{ gap: 10 }}>
            <NKText>{reviewScope}</NKText>
            {current ? <PriorityStatus item={current} /> : null}
            {error ? <InlineAlert tone="danger" message={error} /> : null}
            {loaded && !current ? (
              <>
                <TextField label="Private reason for priority review" value={reason} maxLength={240} editable={!busy && !uncertain} onChangeText={setReason} />
                <Button loading={busy} disabled={busy || !reason.trim()} onPress={() => void requestPriority()}>{uncertain ? "Retry request" : "Request priority review"}</Button>
              </>
            ) : null}
            {!current && (!loaded || uncertain) ? <Button variant="secondary" disabled={busy} onPress={() => void inspect()}>Check status</Button> : null}
          </View>
        </BottomSheet>
      ) : null}
    </>
  );
}

export function AdminEmergencyReviews() {
  const { audience, state } = useMobileSession();
  const session = state.kind === "business" ? state.session : null;
  if (audience !== "admin" || session?.role !== "branch_admin" || !session.organization_id ||
      !session.capabilities.includes("finance.emergency_review.manage")) return null;
  return <PriorityQueue key={`${session.session_id}:${session.organization_id}`} />;
}

function PriorityQueue() {
  const { services, proveBusinessTotp } = useMobileSession();
  const api = services.emergencyReview;
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState<EmergencyReviewPage>();
  const [cursor, setCursor] = useState<string>();
  const [reload, setReload] = useState(0);
  const [loading, setLoading] = useState(false);
  const [current, setCurrent] = useState<EmergencyReviewView>();
  const [decision, setDecision] = useState<EmergencyDecision>();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setLoading(true);
    setError(undefined);
    void api.listBranchQueue(cursor, controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      setPage((previous) => cursor && previous ? { ...result, items: [...previous.items, ...result.items] } : result);
    }).catch(() => {
      if (!controller.signal.aborted) setError("The Branch priority queue could not be loaded.");
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [api, cursor, open, reload]);

  async function inspect(requestId: string) {
    setBusy(true);
    setError(undefined);
    try {
      const latest = await api.readBranchReview(requestId);
      setCurrent(latest);
      if (latest.state !== "pending") {
        setDecision(undefined);
        setCode("");
        setUncertain(false);
      }
    } catch {
      setError("This case is unavailable in the current Branch scope.");
    } finally {
      setBusy(false);
    }
  }

  function close() {
    if (busy || uncertain) return;
    if (decision) { setDecision(undefined); setCode(""); }
    else if (current) { setCurrent(undefined); setCursor(undefined); setReload((value) => value + 1); }
    else setOpen(false);
  }

  async function submit() {
    if (!current || !decision || busy || code.length !== 6) return;
    setBusy(true);
    setError(undefined);
    let requested = false;
    try {
      if (!await proveBusinessTotp(code)) {
        setError("Authenticator verification could not be completed.");
        return;
      }
      requested = true;
      setCurrent(await api.decidePriority(current.request_id, { request_revision: current.request_revision, decision }));
      setDecision(undefined);
      setUncertain(false);
    } catch (failure) {
      if (!requested) setError("Authenticator verification could not be completed.");
      else if (uncertain || !(failure instanceof ApiError) || failure.status >= 500 || failure.status === 408) {
        setUncertain(true);
        setError("The outcome could not be confirmed. Retry this exact decision.");
      } else setError("The request or your review authority changed. Read the current case again.");
    } finally {
      setCode("");
      setBusy(false);
    }
  }

  return (
    <Surface style={{ gap: 8 }}>
      <NKText variant="label">Priority reviews</NKText>
      <Button variant="secondary" onPress={() => setOpen(true)}>Open Branch queue</Button>
      {open ? (
        <BottomSheet visible size="large" title="Branch priority queue" onClose={close} dismissible={!busy && !uncertain}
          footer={<Button variant="secondary" disabled={busy || uncertain} onPress={close}>{current ? "Back" : "Close"}</Button>}>
          <View style={{ gap: 10 }}>
            <NKText>{reviewScope}</NKText>
            {error ? <InlineAlert tone="danger" message={error} /> : null}
            {current ? (
              <>
                <PriorityStatus item={current} />
                <NKText>{current.reason}</NKText>
                {current.state === "pending" && !decision ? (
                  <>
                    <Button disabled={busy} onPress={() => setDecision("approved")}>Review priority approval</Button>
                    <Button variant="secondary" disabled={busy} onPress={() => setDecision("declined")}>Review priority refusal</Button>
                  </>
                ) : null}
                {decision ? <>
                  <TOTPInput label="Authenticator code" value={code} onChange={setCode} length={6} disabled={busy} />
                  <Button loading={busy} disabled={busy || code.length !== 6} onPress={() => void submit()}>{uncertain ? "Retry decision" :
                    decision === "approved" ? "Confirm priority approval" : "Confirm priority refusal"}</Button>
                  {uncertain ? <Button variant="secondary" disabled={busy} onPress={() => void inspect(current.request_id)}>Check recorded decision</Button> : null}
                </> : null}
              </>
            ) : (
              <>
                {loading ? <NKText tone="muted">Loading priority requests…</NKText> : null}
                {!loading && page?.items.length === 0 ? <NKText>No pending priority reviews.</NKText> : null}
                {page?.items.map((item) => <Surface key={item.request_id} style={{ gap: 6 }}>
                  <NKText>Requested {new Date(item.opened_at).toLocaleDateString()}</NKText>
                  <Button variant="secondary" disabled={busy} onPress={() => void inspect(item.request_id)}>Open request</Button>
                </Surface>)}
                {page?.next_cursor ? <Button variant="secondary" disabled={loading} onPress={() => setCursor(page.next_cursor ?? undefined)}>Load more</Button> : null}
                {error ? <Button variant="secondary" onPress={() => { setCursor(undefined); setReload((value) => value + 1); }}>Reload queue</Button> : null}
              </>
            )}
          </View>
        </BottomSheet>
      ) : null}
    </Surface>
  );
}
