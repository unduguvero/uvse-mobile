import type { MatchingSponsorClaimPage, MatchingSponsorProgramPage } from "@undugu/api";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert, StateCard } from "@uvse/nativekit/components/feedback";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { useEffect, useState } from "react";
import { formatGrowKes } from "./grow-money";
import { GrowMatchingSponsorBudget } from "./grow-matching-sponsor-budget";
import { GrowMatchingSponsorGrant } from "./grow-matching-sponsor-grant";
import { useMobileSession } from "./session";
import { SessionTOTPInput as TOTPInput } from "./session-activity";

type SponsorProgram = MatchingSponsorProgramPage["items"][number];
type SponsorClaim = MatchingSponsorClaimPage["items"][number];

export function GrowMatchingSponsor() {
  const { audience, state } = useMobileSession();
  const selected = state.kind === "business" ? state.session : null;
  if (audience !== "admin" || selected?.audience !== "admin" || !selected.organization_id ||
      !["branch_admin", "foundation_admin"].includes(selected.role) ||
      !selected.capabilities.includes("finance.grow.program_catalogue.manage")) return null;
  return <SponsorPrograms key={`${selected.session_id}:${selected.organization_id}`} />;
}

function SponsorPrograms() {
  const { services, proveBusinessTotp } = useMobileSession();
  const api = services.matchingSponsor;
  const [open, setOpen] = useState(false);
  const [verified, setVerified] = useState(false);
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string>();
  const [cursor, setCursor] = useState<string>();
  const [page, setPage] = useState<MatchingSponsorProgramPage>();
  const [program, setProgram] = useState<SponsorProgram>();
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (!verified || program) return;
    const controller = new AbortController();
    setPage(undefined);
    setBusy(true);
    void api.listPrograms(cursor, controller.signal).then((result) => {
      if (!controller.signal.aborted) setPage(result);
    }).catch(() => {
      if (!controller.signal.aborted) {
        setError("The published programmes could not be confirmed in this sponsor assignment.");
        setBusy(false);
        setVerified(false);
      }
    }).finally(() => {
      if (!controller.signal.aborted) setBusy(false);
    });
    return () => controller.abort();
  }, [api, cursor, program, revision, verified]);

  async function verify() {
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

  return (
    <Surface style={{ gap: 8 }}>
      <NKText variant="subtitle">Sponsored matching grants</NKText>
      {!open ? <Button variant="secondary" onPress={() => setOpen(true)}>Open sponsor programmes</Button> : null}
      {open && !verified ? (
        <>
          <TOTPInput label="Authenticator code" value={code} onChange={setCode} length={6} disabled={busy} />
          <Button loading={busy} disabled={busy || code.length !== 6} onPress={() => void verify()}>Verify sponsorship assignment</Button>
        </>
      ) : null}
      {error ? <InlineAlert tone="danger" message={error} /> : null}
      {verified && busy ? <StateCard state="loading" title="Loading sponsored programmes" /> : null}
      {verified && !program && page?.items.length === 0 ? <StateCard state="empty" title="No published programmes in this sponsor scope" /> : null}
      {verified && !program ? page?.items.map((item) => (
        <Surface key={item.program_id} style={{ gap: 6 }}>
          <NKText variant="label">{item.title}</NKText>
          <Button variant="secondary" onPress={() => setProgram(item)}>View matching grants and budget</Button>
        </Surface>
      )) : null}
      {verified && !program && page?.next_after ? (
        <Button variant="secondary" onPress={() => setCursor(page.next_after ?? undefined)}>Next programmes page</Button>
      ) : null}
      {program && verified ? (
        <>
          <SponsorProgramDetails key={program.program_id} program={program} />
          <Button variant="secondary" onPress={() => { setProgram(undefined); setCursor(undefined); setRevision((value) => value + 1); }}>
            Back to sponsored programmes
          </Button>
        </>
      ) : null}
    </Surface>
  );
}

function SponsorProgramDetails({ program }: { program: SponsorProgram }) {
  const { services } = useMobileSession();
  const api = services.matchingSponsor;
  const [budgetVersion, setBudgetVersion] = useState<string>();
  const [claims, setClaims] = useState<MatchingSponsorClaimPage>();
  const [claim, setClaim] = useState<SponsorClaim>();
  const [cursor, setCursor] = useState<string>();
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();

  useEffect(() => {
    const controller = new AbortController();
    setClaims(undefined);
    setError(undefined);
    setLoading(true);
    void api.listClaims(program.program_id, cursor, controller.signal).then((page) => {
      if (!controller.signal.aborted) setClaims(page);
    }).catch(() => {
      if (!controller.signal.aborted) setError("The verified claims could not be loaded for this sponsor and programme.");
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [api, cursor, program.program_id, revision]);

  function refresh() {
    setCursor(undefined);
    setRevision((value) => value + 1);
  }

  return (
    <Surface style={{ gap: 8 }}>
      <NKText variant="label">{program.title}</NKText>
      <Button variant="secondary" onPress={() => setBudgetVersion(program.published_version_id)}>Manage matching budget</Button>
      {budgetVersion ? (
        <>
          <GrowMatchingSponsorBudget key={budgetVersion} programId={program.program_id}
            versionId={budgetVersion} onChanged={refresh} />
          <Button variant="secondary" onPress={() => { setBudgetVersion(undefined); setClaim(undefined); refresh(); }}>Back to verified claims</Button>
        </>
      ) : claim ? (
        <>
          <GrowMatchingSponsorGrant key={claim.claim_id} claim={claim} onPaid={(result) => {
            setNotice(`Matching grant paid · ${formatGrowKes(result.amount_minor)}`);
            setClaim(undefined);
            refresh();
          }} />
          <Button variant="secondary" onPress={() => setBudgetVersion(claim.version_id)}>Manage this claim’s budget</Button>
          <Button variant="secondary" onPress={() => { setClaim(undefined); refresh(); }}>Back to verified claims</Button>
        </>
      ) : (
        <>
          {loading ? <StateCard state="loading" title="Loading verified matching claims" /> : null}
          {notice ? <InlineAlert tone="success" message={notice} /> : null}
          {error ? <InlineAlert tone="danger" message={error} /> : null}
          {!loading && claims?.items.length === 0 ? <StateCard state="empty" title="No matching claims await sponsorship" /> : null}
          {claims?.items.map((item) => (
            <Surface key={item.claim_id} style={{ gap: 6 }}>
              <NKText>{formatGrowKes(item.eligible_minor)} verified expenses · Claim {item.claim_id.slice(-8)}</NKText>
              <NKText>Grant status · {item.grant_state}</NKText>
              <Button variant="secondary" onPress={() => { setClaim(item); setNotice(undefined); }}>Review verified claim</Button>
            </Surface>
          ))}
          {claims?.next_after ? <Button variant="secondary" onPress={() => setCursor(claims.next_after ?? undefined)}>Next claims page</Button> : null}
          {error ? <Button variant="secondary" onPress={refresh}>Reload verified claims</Button> : null}
        </>
      )}
    </Surface>
  );
}
