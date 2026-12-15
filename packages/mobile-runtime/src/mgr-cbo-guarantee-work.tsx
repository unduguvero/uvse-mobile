import type { MgrCboGuaranteeQueue } from "@undugu/api";
import type { ExecutiveOffice, GuaranteeView } from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert, StateCard } from "@uvse/nativekit/components/feedback";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { useEffect, useRef, useState } from "react";
import { formatGrowKes } from "./grow-money";
import { ConfirmGovernance, type GovernanceReview } from "./mgr-governance";
import { useMobileSession } from "./session";
import { SessionTOTPInput as TOTPInput } from "./session-activity";

type WorkItem = MgrCboGuaranteeQueue["items"][number];
const offices: Record<ExecutiveOffice, string> = { chairperson: "Chairperson", secretary: "Secretary", treasurer: "Treasurer" };

export function MgrCboGuaranteeWork({ office }: { office?: ExecutiveOffice | null }) {
  const { audience, state } = useMobileSession();
  const selected = state.kind === "business" ? state.session : null;
  if (!selected || selected.audience !== audience) return null;
  if (audience === "admin") {
    if (selected.role !== "cbo_admin" || !selected.organization_id ||
        !selected.capabilities.includes("finance.contribution.manage")) return null;
  } else if (!office || !selected.membership_id) return null;
  return <GuaranteeQueue key={`${audience}:${selected.session_id}:${selected.organization_id}:${selected.membership_id}:${office}`} audience={audience} />;
}

function GuaranteeQueue({ audience }: { audience: "client" | "admin" }) {
  const { services, proveBusinessTotp } = useMobileSession();
  const api = services.mgrGuarantee;
  const [open, setOpen] = useState(false);
  const [verified, setVerified] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [cursor, setCursor] = useState<string>();
  const [page, setPage] = useState<MgrCboGuaranteeQueue>();
  const [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState<WorkItem>();
  const [message, setMessage] = useState<string>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (!verified) return;
    const controller = new AbortController();
    setPage(undefined);
    setBusy(true);
    void api.readWorkQueue(audience, cursor, controller.signal).then((result) => {
      if (!controller.signal.aborted) setPage(result);
    }).catch(() => {
      if (!controller.signal.aborted) {
        setError("The guarantee queue could not be confirmed in your selected CBO role. Verify again to retry.");
        setBusy(false);
        setVerified(false);
      }
    }).finally(() => {
      if (!controller.signal.aborted) setBusy(false);
    });
    return () => controller.abort();
  }, [api, audience, cursor, revision, verified]);

  async function validate() {
    if (busy || !/^\d{6}$/.test(code)) return;
    setBusy(true);
    setError(undefined);
    try {
      if ((await proveBusinessTotp(code))?.verified !== true) throw new Error("Authenticator failed");
      setVerified(true);
    } catch {
      setError("Authenticator verification could not be completed.");
    } finally {
      setCode("");
      setBusy(false);
    }
  }

  function refresh() {
    setCursor(undefined);
    setRevision((value) => value + 1);
  }

  return (
    <Surface style={{ gap: 8 }}>
      <NKText variant="label">CBO guarantee reviews</NKText>
      {!open ? <Button variant="secondary" onPress={() => setOpen(true)}>Open guarantee queue</Button> : null}
      {open && !verified ? (
        <>
          <TOTPInput label="Authenticator code" value={code} onChange={setCode} length={6} disabled={busy} />
          <Button loading={busy} disabled={busy || code.length !== 6} onPress={() => void validate()}>Verify and load guarantees</Button>
        </>
      ) : null}
      {busy && verified ? <StateCard state="loading" title="Loading CBO guarantees" /> : null}
      {error ? <InlineAlert tone="danger" message={error} /> : null}
      {message ? <InlineAlert tone="success" message={message} /> : null}
      {!selected && verified && !busy && page?.items.length === 0 ? <StateCard state="empty" title="No guarantee decisions await your review" /> : null}
      {!selected && verified ? page?.items.map((item) => (
        <Surface key={item.commitment_id} style={{ gap: 6 }}>
          <NKText>{formatGrowKes(item.principal_minor)} · Guarantee {item.commitment_id.slice(-8)}</NKText>
          <Button variant="secondary" onPress={() => { setSelected(item); setMessage(undefined); }}>Review guarantee</Button>
        </Surface>
      )) : null}
      {!selected && verified && page?.next_after ? (
        <Button variant="secondary" onPress={() => setCursor(page.next_after ?? undefined)}>Next guarantees page</Button>
      ) : null}
      {selected && verified ? (
        <>
          <GuaranteeWorkDetail key={selected.commitment_id} audience={audience} item={selected}
            onSaved={(status) => { setSelected(undefined); setMessage(status); refresh(); }} />
          <Button variant="secondary" onPress={() => { setSelected(undefined); refresh(); }}>Back to reviews</Button>
        </>
      ) : null}
    </Surface>
  );
}

function GuaranteeWorkDetail({ audience, item, onSaved }: {
  audience: "client" | "admin";
  item: WorkItem;
  onSaved: (message: string) => void;
}) {
  const { services } = useMobileSession();
  const api = services.mgrGuarantee;
  const [details, setDetails] = useState<GuaranteeView>();
  const [review, setReview] = useState<GovernanceReview>();
  const resultMessage = useRef("");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void api.readCommitment(audience, item.commitment_id, controller.signal).then((value) => {
      if (controller.signal.aborted) return;
      if (value.terms_sha256 !== item.terms_sha256 || value.principal_minor !== item.principal_minor ||
          value.obligation_id !== item.obligation_id || value.state !== item.state || !value.agreement_text) {
        throw new Error("Guarantee terms changed");
      }
      setDetails(value);
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, [api, audience, item]);

  function vote(decision: "approved" | "declined") {
    if (!details || !item.office) return;
    const office = item.office;
    setReview({
      title: decision === "approved" ? "Confirm executive approval" : "Confirm executive decline",
      description: `${offices[office]} decision on the exact ${formatGrowKes(details.principal_minor)} written guarantee.`,
      submit: async () => {
        await api.recordExecutiveVote(item.commitment_id, { office, decision, terms_sha256: item.terms_sha256 });
        resultMessage.current = "Your executive decision was recorded.";
      },
    });
  }

  function useGuarantee() {
    if (!details) return;
    setReview({
      title: "Confirm CBO guarantee payment",
      description: `Use ${formatGrowKes(details.principal_minor)} from the CBO general wallet under the member’s accepted written agreement.`,
      submit: async () => {
        const receipt = await api.useAdminGuarantee(item.commitment_id, details.terms_sha256);
        if (receipt.principal_minor !== details.principal_minor || receipt.obligation_id !== details.obligation_id) {
          throw new Error("Guarantee receipt changed");
        }
        resultMessage.current = `CBO guarantee posted · ${formatGrowKes(receipt.principal_minor)}`;
      },
    });
  }

  return (
    <Surface style={{ gap: 8 }}>
      {failed ? <InlineAlert tone="warning" message="The written agreement or current decision authority could not be confirmed." /> : null}
      {!details && !failed ? <StateCard state="loading" title="Loading exact written agreement" /> : null}
      {details ? (
        <>
          <NKText selectable>{details.agreement_text}</NKText>
          {audience === "client" ? (
            <>
              <Button variant="secondary" onPress={() => vote("approved")}>Review executive approval</Button>
              <Button variant="secondary" onPress={() => vote("declined")}>Review executive decline</Button>
            </>
          ) : <Button variant="secondary" onPress={useGuarantee}>Review CBO guarantee payment</Button>}
        </>
      ) : null}
      {review ? <ConfirmGovernance review={review} close={() => setReview(undefined)} saved={() => onSaved(resultMessage.current)} /> : null}
    </Surface>
  );
}
