import { ApiError, type PrivateImage } from "@undugu/api";
import type { CollectiveGoalPlanDetails, CollectiveGoalProposal, InstallmentReceipt, InstallmentRequest, ProgramView } from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert } from "@uvse/nativekit/components/feedback";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { formatGrowKes, parseGrowKesMinor } from "./grow-money";
import { createMobileIdempotencyKey } from "./idempotency";
import { pickPrivateDocument } from "./private-document";
import { useMobileSession } from "./session";
import { SessionTextField as TextField, SessionTOTPInput as TOTPInput } from "./session-activity";

function validDate(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !value.startsWith("0000")
    && new Date(`${value}T12:00:00Z`).toJSON()?.slice(0, 10) === value;
}

export function CollectivePlanProposal({
  goal,
  request,
  onClose,
  onSubmitted,
}: {
  goal: ProgramView;
  request: { type: "proposal"; currentRevision: number } | { type: "installment"; plan: CollectiveGoalPlanDetails };
  onClose: () => void;
  onSubmitted: (result: { type: "proposal"; revision: number } | { type: "installment"; receipt: InstallmentReceipt }) => void;
}) {
  const { services, proveBusinessTotp } = useMobileSession();
  const [purpose, setPurpose] = useState("");
  const [objective, setObjective] = useState("");
  const [budget, setBudget] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [references, setReferences] = useState<CollectiveGoalProposal["evidence_refs"]>([]);
  const [selected, setSelected] = useState(false);
  const [review, setReview] = useState<
    { type: "proposal"; body: CollectiveGoalProposal; key: string } |
    { type: "installment"; body: InstallmentRequest; planId: string; key: string }
  >();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState<string>();
  const active = useRef(true);
  const action = useRef(false);
  const image = useRef<PrivateImage | null>(null);
  const foreground = useRef(true);
  const budgetMinor = parseGrowKesMinor(budget);
  const installment = request.type === "installment";
  const evidenceLimit = installment ? 1 : 8;
  const valid = purpose.trim() && budgetMinor && references.length && (
    request.type === "installment" ? BigInt(budgetMinor) <= BigInt(request.plan.budget_minor)
      : objective.trim() && validDate(start) && validDate(end) && end >= start
  );

  useEffect(() => {
    active.current = true;
    const subscription = AppState.addEventListener("change", (state) => {
      foreground.current = state === "active";
      if (!foreground.current) setCode("");
    });
    return () => {
      active.current = false;
      subscription.remove();
      const body = image.current?.body;
      if (body instanceof ArrayBuffer) new Uint8Array(body).fill(0);
      image.current = null;
    };
  }, []);

  function clearImage() {
    const body = image.current?.body;
    if (body instanceof ArrayBuffer) new Uint8Array(body).fill(0);
    image.current = null;
    setSelected(false);
  }

  async function chooseImage() {
    if (action.current || references.length >= evidenceLimit || selected) return;
    action.current = true;
    setBusy(true);
    setError(undefined);
    try {
      const file = await pickPrivateDocument();
      if (!file) return;
      if (!active.current) {
        if (file.body instanceof ArrayBuffer) new Uint8Array(file.body).fill(0);
        return;
      }
      image.current = file;
      setSelected(true);
    } catch {
      if (active.current) setError("Choose a valid JPEG or PNG image up to 4 MiB.");
    } finally {
      action.current = false;
      if (active.current) setBusy(false);
    }
  }

  async function attach() {
    const file = image.current;
    if (!file || action.current || !foreground.current || !/^\d{6}$/.test(code)) return;
    action.current = true;
    setBusy(true);
    setError(undefined);
    try {
      if (!await proveBusinessTotp(code)) {
        if (active.current) setError("Authenticator verification could not be completed.");
        return;
      }
      if (!active.current || !foreground.current) return;
      const { reference_id, sha256 } = await (request.type === "installment"
        ? services.collectiveGovernance.uploadInstallmentEvidence(goal.program_id, request.plan.plan_id, file)
        : services.collectiveGovernance.uploadPlanEvidence(goal.program_id, file));
      if (active.current) {
        setReferences((current) => current.some((item) => item.reference_id === reference_id)
          ? current
          : [...current, { reference_id, sha256 }]);
        clearImage();
      }
    } catch {
      if (active.current) setError("The evidence upload could not be confirmed. Enter a current authenticator code to retry this image.");
    } finally {
      action.current = false;
      if (active.current) { setBusy(false); setCode(""); }
    }
  }

  function beginReview() {
    if (!valid || !budgetMinor || action.current || selected) return;
    setError(undefined);
    setCode("");
    const key = createMobileIdempotencyKey();
    if (request.type === "installment") {
      const evidence = references[0];
      if (!evidence) return;
      setReview({
        type: "installment",
        planId: request.plan.plan_id,
        key,
        body: {
          expected_plan_revision: request.plan.revision,
          plan_terms_digest: request.plan.terms_digest,
          installment_reference_id: createMobileIdempotencyKey(),
          evidence_reference_id: evidence.reference_id,
          evidence_sha256: evidence.sha256,
          amount_minor: budgetMinor,
          purpose: purpose.trim(),
        },
      });
    } else {
      setReview({
        type: "proposal",
        key,
        body: {
          expected_goal_version: goal.version,
          expected_plan_revision: request.currentRevision,
          purpose: purpose.trim(),
          objective: objective.trim(),
          budget_minor: budgetMinor,
          starts_on: start,
          ends_on: end,
          evidence_refs: references,
        },
      });
    }
  }

  async function submit() {
    if (!review || action.current || !foreground.current || !/^\d{6}$/.test(code)) return;
    action.current = true;
    setBusy(true);
    setError(undefined);
    let dispatched = false;
    try {
      if (!await proveBusinessTotp(code)) {
        if (active.current) setError("Authenticator verification could not be completed.");
        return;
      }
      if (!active.current || !foreground.current) return;
      dispatched = true;
      if (review.type === "proposal") {
        const receipt = await services.collectiveGovernance.proposeClientPlan(goal.program_id, review.body, review.key);
        if (active.current) onSubmitted({ type: "proposal", revision: receipt.revision });
      } else {
        const receipt = await services.collectiveGovernance.requestInstallment(goal.program_id, review.planId, review.body, review.key);
        if (active.current) onSubmitted({ type: "installment", receipt });
      }
    } catch (failure) {
      if (!active.current) return;
      if (dispatched && (uncertain || !(failure instanceof ApiError) ||
        failure.status >= 500 || failure.status === 408 || failure.code === "response_invalid")) {
        setUncertain(true);
        setError("The outcome could not be confirmed. Retry the same exact request.");
      } else {
        setError(dispatched ? "The request could not be recorded. Check the current plan and its available budget." : "Authenticator verification could not be completed.");
      }
    } finally {
      action.current = false;
      if (active.current) { setBusy(false); setCode(""); }
    }
  }

  return (
    <Surface style={{ gap: 10 }}>
      <NKText variant="label">{installment ? (review ? "Confirm installment request" : "Request an installment")
        : (review ? "Confirm business plan proposal" : "New business plan proposal")}</NKText>
      {review ? (
        <>
          <NKText>Purpose · {review.body.purpose}</NKText>
          {review.type === "proposal" ? (
            <>
              <NKText>Objective · {review.body.objective}</NKText>
              <NKText>Budget · {formatGrowKes(review.body.budget_minor)}</NKText>
              <NKText>{review.body.starts_on} to {review.body.ends_on}</NKText>
              <NKText>{review.body.evidence_refs.length} private evidence images</NKText>
              <NKText tone="muted">The three executive seats review this revision before an independent financial approval can be recorded.</NKText>
            </>
          ) : (
            <>
              <NKText>Installment · {formatGrowKes(review.body.amount_minor)}</NKText>
              <NKText>Plan revision · {review.body.expected_plan_revision}</NKText>
              <NKText tone="muted">This request reserves the installment for independent financial review under the approved plan.</NKText>
            </>
          )}
        </>
      ) : (
        <>
          <TextField label={installment ? "Installment purpose" : "Business purpose"} value={purpose} maxLength={300} editable={!busy} onChangeText={setPurpose} />
          <TextField label={installment ? "Installment amount in KES" : "Budget in KES"} value={budget} keyboardType="decimal-pad" editable={!busy} onChangeText={setBudget} />
          {installment ? null : (
            <>
              <TextField label="Business objective" value={objective} maxLength={1000} editable={!busy} onChangeText={setObjective} />
              <TextField label="Start date (YYYY-MM-DD)" value={start} maxLength={10} editable={!busy} onChangeText={setStart} />
              <TextField label="End date (YYYY-MM-DD)" value={end} maxLength={10} editable={!busy} onChangeText={setEnd} />
            </>
          )}
          <NKText>{references.length} of {evidenceLimit} evidence images attached. Use JPEG or PNG up to 4 MiB each.</NKText>
          {references.map((item, index) => (
            <Button key={item.reference_id} variant="secondary" disabled={busy}
              onPress={() => setReferences((previous) => previous.filter((ref) => ref.reference_id !== item.reference_id))}>
              Remove image {index + 1} from proposal
            </Button>
          ))}
        </>
      )}
      {review || selected ? (
        <TOTPInput label={review ? "Authenticator code for confirmation" : "Authenticator code for upload"}
          value={code} onChange={setCode} length={6} disabled={busy} />
      ) : null}
      {error ? <InlineAlert tone="danger" message={error} /> : null}
      {review ? (
        <Button loading={busy} disabled={busy || !/^\d{6}$/.test(code)} onPress={() => void submit()}>
          {uncertain ? "Retry same request" : installment ? "Submit installment for review" : "Submit exact plan proposal"}
        </Button>
      ) : (
        <>
          {selected ? (
            <>
              <Button variant="secondary" loading={busy} disabled={busy || !/^\d{6}$/.test(code)}
                onPress={() => void attach()}>Upload selected image</Button>
              <Button variant="secondary" disabled={busy} onPress={() => { clearImage(); setCode(""); }}>Remove selected image</Button>
            </>
          ) : references.length < evidenceLimit ? <Button variant="secondary" loading={busy} disabled={busy}
            onPress={() => void chooseImage()}>Choose evidence image</Button> : null}
          <Button disabled={busy || !valid || selected} onPress={beginReview}>{installment ? "Review installment" : "Review proposal"}</Button>
        </>
      )}
      {uncertain ? null : <Button variant="secondary" disabled={busy} onPress={() => {
        if (review) { setReview(undefined); setCode(""); setError(undefined); }
        else onClose();
      }}>{review ? "Back to draft" : "Cancel draft"}</Button>}
    </Surface>
  );
}
