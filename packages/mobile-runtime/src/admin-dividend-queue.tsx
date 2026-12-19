import type { CapitalDividendDetail, CapitalDividendQueue } from "@undugu/api";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert, StateCard } from "@uvse/nativekit/components/feedback";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { useEffect, useState } from "react";
import { ConfirmGovernance, type GovernanceReview } from "./mgr-governance";
import { AdminDividendDraft } from "./admin-dividend-draft";
import { CapitalEvidenceReview, type CapitalPdfRenderer } from "./private-capital-evidence";
import { useMobileSession } from "./session";

type Format = (minor: string) => string;
type Declaration = CapitalDividendQueue["items"][number];
type Entitlement = CapitalDividendDetail["items"][number];
const stateLabels: Record<Declaration["funding_state"], string> = {
  awaiting_funding: "Awaiting funding", funded: "Funded",
};

export function AdminDividendQueue({ branchId, format, renderPdfPage, close }: {
  branchId: string; format: Format; renderPdfPage?: CapitalPdfRenderer; close: () => void;
}) {
  const { services, state } = useMobileSession();
  const api = services.releaseAdminCapital;
  const selected = state.kind === "business" ? state.session : null;
  const canDraft = selected?.role === "branch_admin" && selected.organization_id === branchId;
  const [cursor, setCursor] = useState<string>();
  const [selection, setSelection] = useState<Declaration>();
  const [page, setPage] = useState<CapitalDividendQueue>();
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(0);
  const [draft, setDraft] = useState(false);

  useEffect(() => {
    if (selection || draft) return;
    const controller = new AbortController();
    setPage(undefined);
    setFailed(false);
    void api.listDividends(branchId, cursor, controller.signal).then((value) => {
      if (!controller.signal.aborted) setPage(value);
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, [api, branchId, cursor, draft, loaded, selection]);

  function backToQueue() {
    setSelection(undefined);
    setCursor(undefined);
    setLoaded((value) => value + 1);
  }

  if (selection) return <DividendDetails branchId={branchId} key={selection.declaration_id}
    declaration={selection} format={format} renderPdfPage={renderPdfPage} back={backToQueue} />;
  if (draft && canDraft) return <AdminDividendDraft branchId={branchId} format={format}
    close={() => setDraft(false)} saved={() => { setDraft(false); backToQueue(); }} />;

  return (
    <Surface style={{ gap: 8 }}>
      <NKText variant="label">Dividend declarations</NKText>
      {canDraft ? <Button variant="secondary" onPress={() => setDraft(true)}>Draft a dividend declaration</Button> : null}
      {!page && !failed ? <StateCard state="loading" title="Loading scoped dividend declarations" /> : null}
      {failed ? (
        <>
          <InlineAlert tone="warning" message="Dividend declarations could not be confirmed in this Branch." />
          <Button variant="secondary" onPress={backToQueue}>Reload dividend declarations</Button>
        </>
      ) : null}
      {page?.items.length === 0 ? <StateCard state="empty" title="No dividend declarations in this Branch" /> : null}
      {page?.items.map((item) => (
        <Surface key={item.declaration_id} style={{ gap: 6 }}>
          <NKText>{stateLabels[item.funding_state]} · {format(item.gross_budget_minor)}</NKText>
          <NKText variant="caption">Record date {item.record_at.slice(0, 10)} · {item.entitled_members} eligible holdings</NKText>
          <Button variant="secondary" onPress={() => setSelection(item)}>Review declaration {item.declaration_id.slice(-8)}</Button>
        </Surface>
      ))}
      {page?.next_after ? <Button variant="secondary" onPress={() => setCursor(page.next_after ?? undefined)}>More declarations</Button> : null}
      <Button variant="secondary" onPress={close}>Back to share capital</Button>
    </Surface>
  );
}

function DividendDetails({ branchId, declaration, format, renderPdfPage, back }: {
  branchId: string;
  declaration: Declaration;
  format: Format;
  renderPdfPage?: CapitalPdfRenderer;
  back: () => void;
}) {
  const { services } = useMobileSession();
  const api = services.releaseAdminCapital;
  const [cursor, setCursor] = useState<string>();
  const [detail, setDetail] = useState<CapitalDividendDetail>();
  const [review, setReview] = useState<GovernanceReview & { refreshQueueOnSuccess?: boolean }>();
  const [failed, setFailed] = useState(false);
  const [notice, setNotice] = useState<string>();
  const [viewed, setViewed] = useState({ accounts: false, resolution: false, withholding: false });
  const reviewedAll = viewed.accounts && viewed.resolution && viewed.withholding;

  useEffect(() => {
    const controller = new AbortController();
    setDetail(undefined);
    void api.readDividend(branchId, declaration.declaration_id, cursor, controller.signal).then((value) => {
      if (controller.signal.aborted) return;
      if (value.declaration_sha256 !== declaration.declaration_sha256 ||
          value.issuer_terms_id !== declaration.issuer_terms_id ||
          value.gross_budget_minor !== declaration.gross_budget_minor ||
          value.total_withholding_minor !== declaration.total_withholding_minor) throw new Error("Terms changed");
      setDetail(value);
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, [api, branchId, cursor, declaration]);

  function reviewFunding() {
    if (!detail || !reviewedAll || !declaration.can_fund || declaration.funding_state !== "awaiting_funding") return;
    setReview({
      title: "Approve exact dividend funding",
      description: `Set aside ${format(detail.gross_budget_minor)} from the recorded issuer wallet for this declaration. Required issuer reserve · ${format(detail.issuer_reserve_floor_minor)}.`,
      refreshQueueOnSuccess: true,
      submit: async () => { await api.approveDividendFunding(branchId, detail); },
    });
  }

  function reviewPayment(recipient: Entitlement) {
    if (!detail || !declaration.can_pay || declaration.funding_state !== "funded" || recipient.paid_at || recipient.gross_minor === "0") return;
    setReview({
      title: "Confirm exact dividend payment",
      description: `Entitlement ${recipient.entitlement_id.slice(-8)} · Gross ${format(recipient.gross_minor)} · Withholding ${format(recipient.withholding_minor)} · Net ${format(recipient.net_minor)}.`,
      submit: async () => {
        const receipt = await api.payDividend(branchId, detail, recipient);
        setDetail({ ...detail, items: detail.items.map((item) => item.entitlement_id === receipt.entitlement_id
          ? { ...item, paid_at: receipt.paid_at } : item) });
        setNotice(`Dividend payment recorded · ${format(receipt.net_minor)}`);
      },
    });
  }

  return (
    <Surface style={{ gap: 8 }}>
      {failed ? <InlineAlert tone="warning" message="The declaration or exact review authority could not be confirmed." /> : null}
      {!detail && !failed ? <StateCard state="loading" title="Loading declaration terms" /> : null}
      {detail ? (
        <>
          <NKText variant="label">{stateLabels[declaration.funding_state]}</NKText>
          <NKText>Gross budget · {format(detail.gross_budget_minor)}</NKText>
          <NKText>Withholding · {format(detail.total_withholding_minor)}</NKText>
          <NKText>Record date {detail.record_at.slice(0, 10)} · Payment expires {detail.payment_expires_at.slice(0, 10)}</NKText>
          <NKText selectable>Declaration digest {detail.declaration_sha256}</NKText>
          {declaration.can_fund && declaration.funding_state === "awaiting_funding" ? (
            <>
              <NKText>Distributable surplus · {format(detail.distributable_surplus_minor)}</NKText>
              <NKText>Issuer reserve floor · {format(detail.issuer_reserve_floor_minor)}</NKText>
              <CapitalEvidenceReview label="audited accounts" renderPdfPage={renderPdfPage}
                scope={{ branchId, issuerTermsId: detail.issuer_terms_id, caseId: detail.declaration_id, purpose: "dividend_accounts" }}
                reference={{ id: detail.accounts_evidence_id, digest: detail.accounts_sha256 }}
                onViewed={() => setViewed((value) => ({ ...value, accounts: true }))} />
              <CapitalEvidenceReview label="issuer resolution" renderPdfPage={renderPdfPage}
                scope={{ branchId, issuerTermsId: detail.issuer_terms_id, caseId: detail.declaration_id, purpose: "dividend_resolution" }}
                reference={{ id: detail.resolution_evidence_id, digest: detail.resolution_sha256 }}
                onViewed={() => setViewed((value) => ({ ...value, resolution: true }))} />
              <CapitalEvidenceReview label="withholding record" renderPdfPage={renderPdfPage}
                scope={{ branchId, issuerTermsId: detail.issuer_terms_id, caseId: detail.declaration_id, purpose: "dividend_withholding" }}
                reference={{ id: detail.withholding_evidence_id, digest: detail.withholding_sha256 }}
                onViewed={() => setViewed((value) => ({ ...value, withholding: true }))} />
              <Button variant="secondary" disabled={!reviewedAll} onPress={reviewFunding}>Review dividend funding</Button>
            </>
          ) : null}
          {notice ? <InlineAlert tone="success" message={notice} /> : null}
          {detail.items.map((item) => (
            <Surface key={item.entitlement_id} style={{ gap: 6 }}>
              <NKText>Entitlement {item.entitlement_id.slice(-8)} · {item.paid_up_units} paid-up shares</NKText>
              <NKText>Gross {format(item.gross_minor)} · Net {format(item.net_minor)}</NKText>
              {item.paid_at ? <NKText>Paid {item.paid_at.slice(0, 10)}</NKText> : null}
              {declaration.can_pay && declaration.funding_state === "funded" && !item.paid_at && item.gross_minor !== "0" ? (
                <Button variant="secondary" onPress={() => reviewPayment(item)}>Review dividend payment</Button>
              ) : null}
            </Surface>
          ))}
          {detail.next_after ? <Button variant="secondary" onPress={() => { setFailed(false); setCursor(detail.next_after ?? undefined); }}>
            More entitlements
          </Button> : null}
        </>
      ) : null}
      <Button variant="secondary" onPress={back}>Back to dividend declarations</Button>
      {review ? <ConfirmGovernance review={review} close={() => setReview(undefined)} saved={() => {
        setReview(undefined);
        if (review.refreshQueueOnSuccess) back();
      }} /> : null}
    </Surface>
  );
}
