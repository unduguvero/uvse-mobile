import { ApiError } from "@undugu/api";
import type { DraftList, DraftRequest, DraftView } from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert, StateCard } from "@uvse/nativekit/components/feedback";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { BottomSheet } from "@uvse/nativekit/components/overlays";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { createMobileIdempotencyKey } from "./idempotency";
import { OnboardingCheckbox } from "./onboarding-chrome";
import { useMobileSession } from "./session";
import { SessionTextField as TextField, SessionTOTPInput as TOTPInput } from "./session-activity";

const fields = [
  { name: "title", label: "Opportunity title", length: 160 },
  { name: "provider_name", label: "Provider name", length: 160 },
  { name: "provider_reference", label: "Synthetic provider reference", length: 64 },
  { name: "provider_authorization_reference", label: "Synthetic authorization reference", length: 64 },
  { name: "provider_authorization_sha256", label: "Authorization SHA-256", length: 64 },
  { name: "disclosure_reference", label: "Synthetic disclosure reference", length: 64 },
  { name: "terms", label: "Member terms", length: 4000 },
  { name: "risk_disclosure", label: "Member risk disclosure", length: 4000 },
] as const;

type DraftValues = Pick<DraftRequest, (typeof fields)[number]["name"]>;
type Action = { kind: "draft"; body: DraftRequest } | { kind: "publish"; item: DraftView };
const emptyDraft: DraftValues = {
  title: "", provider_name: "", provider_reference: "", provider_authorization_reference: "",
  provider_authorization_sha256: "", disclosure_reference: "", terms: "", risk_disclosure: "",
};

function buildDraft(values: DraftValues, expiry: string, previous?: DraftView): DraftRequest | null {
  const end = new Date(`${expiry}T20:59:59.000Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(expiry) || !Number.isFinite(end.getTime()) ||
      end.toISOString().slice(0, 10) !== expiry || end.getTime() <= Date.now()) return null;
  const body = { ...values };
  for (const { name, length } of fields) {
    body[name] = body[name].trim();
    if (!body[name] || body[name].length > length) return null;
  }
  if (!/^[a-f0-9]{64}$/.test(body.provider_authorization_sha256) ||
      ![body.provider_reference, body.provider_authorization_reference, body.disclosure_reference]
        .every((reference) => /^synthetic-[a-z0-9_.:-]+$/.test(reference))) return null;
  return { ...body, opportunity_id: previous?.opportunity_id, expected_version: previous?.version ?? 0, expires_at: end.toISOString() };
}

export function InvestmentGovernance() {
  const { audience, state } = useMobileSession();
  const selected = state.kind === "business" ? state.session : null;
  if (audience !== "admin" || !selected?.organization_id ||
      !["branch_admin", "foundation_admin"].includes(selected.role) ||
      !selected.capabilities.includes("finance.grow.program_catalogue.manage")) return null;
  return <SponsorCatalogue key={`${selected.session_id}:${selected.organization_id}`}
    sponsorId={selected.organization_id} actorId={selected.user_id} />;
}

function SponsorCatalogue({ sponsorId, actorId }: { sponsorId: string; actorId: string }) {
  const { services, proveBusinessTotp } = useMobileSession();
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState<DraftList>();
  const [cursor, setCursor] = useState<string>();
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string>();
  const [editing, setEditing] = useState(false);
  const [revision, setRevision] = useState<DraftView>();
  const [draft, setDraft] = useState<DraftValues>(emptyDraft);
  const [expiry, setExpiry] = useState("");
  const [viewing, setViewing] = useState<DraftView>();
  const [confirmed, setConfirmed] = useState(false);
  const [prepared, setPrepared] = useState<{ action: Action; key: string }>();
  const [retryOnly, setRetryOnly] = useState(false);
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setLoading(true);
    setLoadError(undefined);
    void services.investment.listDrafts(sponsorId, cursor, controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      setPage((previous) => cursor && previous ? { ...result, items: [...previous.items, ...result.items] } : result);
    }).catch((failure: unknown) => {
      if (!controller.signal.aborted) setLoadError(failure instanceof ApiError && failure.code === "investment_catalogue_sandbox_unavailable"
        ? "Investment catalogue administration is available in the sandbox."
        : "The sponsor catalogue could not be loaded.");
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [cursor, open, refresh, services.investment, sponsorId]);

  function resetReview() {
    setPrepared(undefined);
    setViewing(undefined);
    setEditing(false);
    setError(undefined);
    setCode("");
    setConfirmed(false);
    setRetryOnly(false);
  }

  function startDraft(previous?: DraftView) {
    resetReview();
    const values = { ...emptyDraft };
    if (previous) for (const { name } of fields) values[name] = previous[name];
    setDraft(values);
    setExpiry("");
    setRevision(previous);
    setEditing(true);
  }

  function goBack() {
    if (busy || retryOnly) return;
    if (viewing || editing) resetReview();
    else setOpen(false);
  }

  async function submit(action: Action) {
    if (busy || !/^\d{6}$/.test(code)) return;
    const request = prepared ?? { action, key: createMobileIdempotencyKey() };
    setPrepared(request);
    setBusy(true);
    setError(undefined);
    let requested = false;
    try {
      await proveBusinessTotp(code);
      requested = true;
      const result = request.action.kind === "draft"
        ? await services.investment.createDraft(sponsorId, request.action.body, request.key)
        : await services.investment.publishDraft(sponsorId, request.action.item.draft_id, {
          expected_version: request.action.item.version,
          review_sha256: request.action.item.review_sha256,
          confirm_provider_authorization: true,
        }, request.key);
      resetReview();
      setNotice(result.state === "published" ? "Catalogue terms published." : "Draft saved for independent review.");
      setCursor(undefined);
      setRefresh((value) => value + 1);
    } catch (failure) {
      if (requested && (retryOnly || !(failure instanceof ApiError) || failure.status >= 500 || failure.status === 408)) {
        setRetryOnly(true);
        setError("The result could not be confirmed. Retry this exact review to keep the same request key.");
      } else {
        if (!retryOnly) setPrepared(undefined);
        setError(!requested ? "Enter a current authenticator code."
          : failure instanceof ApiError && failure.code === "investment_independent_approver_required"
            ? "Another authorized Admin of this sponsor must approve."
            : "The sponsor, disclosure or publication window changed. Review the current draft before retrying.");
      }
    } finally {
      setCode("");
      setBusy(false);
    }
  }

  const body = editing ? buildDraft(draft, expiry, revision) : null;
  const mayApprove = viewing?.state === "draft" && viewing.drafter_id !== actorId;
  const action = prepared?.action ?? (body ? { kind: "draft" as const, body }
    : mayApprove && confirmed && viewing ? { kind: "publish" as const, item: viewing } : undefined);
  return (
    <Surface style={{ gap: 8 }}>
      <NKText variant="subtitle">Investment catalogue</NKText>
      <Button variant="secondary" onPress={() => setOpen(true)}>Manage sponsor disclosures</Button>
      {open ? (
        <BottomSheet visible size="full" title={editing ? "Draft an investment disclosure" : viewing?.title ?? "Sponsor catalogue"}
          onClose={goBack} dismissible={!busy && !retryOnly}
          footer={(
            <View style={{ gap: 8 }}>
              {editing || mayApprove ? (
                <Button loading={busy} disabled={busy || !action || code.length !== 6}
                  onPress={() => { if (action) void submit(action); }}>
                  {retryOnly ? "Retry this submission" : editing ? "Save draft" : "Approve publication"}
                </Button>
              ) : null}
              <Button variant="secondary" disabled={busy || retryOnly} onPress={goBack}>{editing || viewing ? "Back" : "Close"}</Button>
            </View>
          )}>
          <View style={{ gap: 12 }}>
            {error ? <InlineAlert tone="danger" message={error} /> : null}
            {editing ? (
              <>
                {fields.map(({ name, label, length }) => (
                  <TextField key={name} label={label} value={draft[name]} maxLength={length}
                    multiline={length === 4000} editable={!busy && !retryOnly}
                    onChangeText={(value) => setDraft((current) => ({ ...current, [name]: value }))} />
                ))}
                <TextField label="Expiry date in Nairobi (YYYY-MM-DD)" value={expiry} maxLength={10}
                  editable={!busy && !retryOnly} onChangeText={setExpiry} />
              </>
            ) : viewing ? (
              <>
                <NKText>{viewing.sponsor_name} · {viewing.provider_name} · Version {viewing.version}</NKText>
                <NKText variant="caption">Expires {viewing.expires_at.slice(0, 10)}</NKText>
                <NKText variant="label">Provider authorization</NKText>
                <NKText selectable>{viewing.provider_authorization_reference} · {viewing.provider_authorization_sha256}</NKText>
                <NKText variant="label">Terms</NKText><NKText>{viewing.terms}</NKText>
                <NKText variant="label">Risks</NKText><NKText>{viewing.risk_disclosure}</NKText>
                {mayApprove ? <OnboardingCheckbox checked={confirmed} disabled={busy || retryOnly}
                  label="I verified provider authorization and approve these exact terms and risks" onChange={setConfirmed} /> : null}
                {viewing.state === "draft" && !mayApprove ? <NKText tone="muted">A different authorized Admin of this sponsor must approve this draft.</NKText> : null}
                {viewing.state === "published" ? <Button variant="secondary" onPress={() => startDraft(viewing)}>Draft a new revision</Button> : null}
              </>
            ) : (
              <>
                {notice ? <InlineAlert tone="success" message={notice} /> : null}
                {loadError ? <InlineAlert tone="danger" message={loadError} /> : null}
                {loading && !page ? <StateCard state="loading" title="Loading sponsor drafts" /> : null}
                {loadError ? <Button variant="secondary" onPress={() => setRefresh((value) => value + 1)}>Retry catalogue</Button> : null}
                {page && !loadError ? <Button onPress={() => startDraft()}>Create a disclosure draft</Button> : null}
                {page?.items.map((item) => (
                  <Surface key={item.draft_id} style={{ gap: 6 }}>
                    <NKText>{item.title} · Version {item.version}</NKText>
                    <NKText tone="muted">{item.state === "draft" ? "Awaiting review" : "Published"}</NKText>
                    <Button variant="secondary" onPress={() => { resetReview(); setViewing(item); }}>Review disclosure</Button>
                  </Surface>
                ))}
                {page?.next_after && !loadError ? <Button variant="secondary" loading={loading} disabled={loading}
                  onPress={() => setCursor(page.next_after ?? undefined)}>Load more drafts</Button> : null}
              </>
            )}
            {editing || mayApprove ? <TOTPInput label="Authenticator code" value={code} onChange={setCode} length={6} disabled={busy} /> : null}
          </View>
        </BottomSheet>
      ) : null}
    </Surface>
  );
}
