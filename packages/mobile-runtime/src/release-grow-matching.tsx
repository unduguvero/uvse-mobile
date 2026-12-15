import { ApiError } from "@undugu/api";
import type { MatchingClaimPage, MatchingClaimView, MatchingGrantView, MatchingMilestoneView } from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert, StateCard } from "@uvse/nativekit/components/feedback";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { BottomSheet } from "@uvse/nativekit/components/overlays";
import { useEffect, useMemo, useState } from "react";
import { View } from "react-native";
import { GrowMatchingClaimForm } from "./grow-matching-claim-form";
import { formatGrowKes } from "./grow-money";
import { useMobileSession } from "./session";

type EnrolledProgram = { program_id: string; title: string };

function localDate(value: string) {
  const parsed = new Date(value);
  return Number.isNaN(parsed.valueOf()) ? "Date unavailable" : parsed.toLocaleDateString();
}

function title(value: string) {
  return value.replace(/[_-]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function ClientGrowMatching() {
  const { audience, state } = useMobileSession();
  const session = state.kind === "business" ? state.session : null;
  if (audience !== "client" || !session?.membership_id) return null;
  return <ClientGrowMatchingAccess key={`${session.session_id}:${session.membership_id}`} />;
}

function ClientGrowMatchingAccess() {
  const { services } = useMobileSession();
  const [open, setOpen] = useState(false);
  const [programs, setPrograms] = useState<EnrolledProgram[]>([]);
  const [selectedProgramId, setSelectedProgramId] = useState<string>();
  const [milestones, setMilestones] = useState<MatchingMilestoneView[]>();
  const [claimDraft, setClaimDraft] = useState<string>();
  const [submittedClaim, setSubmittedClaim] = useState<MatchingClaimView>();
  const [listLoading, setListLoading] = useState(false);
  const [milestoneLoading, setMilestoneLoading] = useState(false);
  const [reload, setReload] = useState(0);
  const [error, setError] = useState<string>();

  const selectedProgram = useMemo(
    () => programs.find((program) => program.program_id === selectedProgramId),
    [programs, selectedProgramId],
  );

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setListLoading(true);
    setError(undefined);
    void Promise.all([
      services.growPrograms.readCatalogue(controller.signal),
      services.growPrograms.readEnrollments(controller.signal),
    ]).then(([catalogue, enrollments]) => {
      if (controller.signal.aborted) return;
      const titles = new Map(catalogue.items.map((item) => [item.program_id, item.title]));
      setPrograms(enrollments.items
        .filter((item) => item.state === "enrolled")
        .map((item) => ({ program_id: item.program_id, title: titles.get(item.program_id) ?? item.title })));
    }).catch(() => {
      if (!controller.signal.aborted) setError("Your enrolled Grow programmes could not be confirmed.");
    }).finally(() => {
      if (!controller.signal.aborted) setListLoading(false);
    });
    return () => controller.abort();
  }, [open, reload, services.growPrograms]);

  useEffect(() => {
    if (!open || !selectedProgramId) {
      setMilestones(undefined);
      return;
    }
    const controller = new AbortController();
    setMilestoneLoading(true);
    setMilestones(undefined);
    setClaimDraft(undefined);
    setSubmittedClaim(undefined);
    setError(undefined);
    void services.growMatching.readClientMilestones(selectedProgramId, controller.signal).then((result) => {
      if (!controller.signal.aborted) setMilestones(result);
    }).catch(() => {
      if (!controller.signal.aborted) setError("Published matching milestones for this enrolled programme could not be loaded.");
    }).finally(() => {
      if (!controller.signal.aborted) setMilestoneLoading(false);
    });
    return () => controller.abort();
  }, [open, selectedProgramId, services.growMatching]);

  function openPanel() {
    setPrograms([]);
    setSelectedProgramId(undefined);
    setMilestones(undefined);
    setClaimDraft(undefined);
    setSubmittedClaim(undefined);
    setError(undefined);
    setOpen(true);
  }

  function closePanel() {
    setOpen(false);
    setSelectedProgramId(undefined);
    setMilestones(undefined);
    setError(undefined);
  }

  return (
    <Surface style={{ gap: 8 }}>
      <NKText variant="label">Grow matching milestones</NKText>
      <NKText tone="muted">Check the matching terms published for your enrolled Grow programmes.</NKText>
      <Button variant="secondary" onPress={openPanel}>View matching milestones</Button>
      {open ? (
        <BottomSheet visible size="large" title={selectedProgram?.title ?? "Grow matching milestones"}
          onClose={closePanel} dismissible={!listLoading && !milestoneLoading}
          footer={<Button variant="secondary" disabled={listLoading || milestoneLoading}
            onPress={() => {
              if (selectedProgramId) {
                setSelectedProgramId(undefined);
                setClaimDraft(undefined);
                setSubmittedClaim(undefined);
              } else closePanel();
            }}>
            {selectedProgramId ? "Back to programmes" : "Close"}
          </Button>}>
          <View style={{ gap: 10 }}>
            {error ? <InlineAlert tone="danger" message={error} /> : null}
            {selectedProgram ? (
              <>
                {milestoneLoading ? <StateCard state="loading" title="Loading published milestones" /> : null}
                {submittedClaim ? (
                  <InlineAlert tone="success" message="Your expense claim was submitted for independent CBO verification." />
                ) : null}
                {!milestoneLoading && milestones?.length === 0 ? <StateCard state="empty" title="No matching milestones for this programme" /> : null}
                {milestones?.map((item) => (
                  <Surface key={item.milestone_id} style={{ gap: 6 }}>
                    <NKText variant="label">{title(item.code)}</NKText>
                    <NKText>Matching window: {localDate(item.opens_at)} to {localDate(item.closes_at)}</NKText>
                    <NKText>Match cap: {(item.cap_bps / 100).toString()}% of verified eligible expenses</NKText>
                    <NKText>Maximum award: {formatGrowKes(String(item.maximum_award_minor))}</NKText>
                    {claimDraft === item.milestone_id ? (
                      <GrowMatchingClaimForm key={item.terms_sha256} milestone={item}
                        onSubmitted={(claim) => { setSubmittedClaim(claim); setClaimDraft(undefined); }} />
                    ) : !claimDraft && submittedClaim?.milestone_id !== item.milestone_id &&
                      Date.parse(item.opens_at) <= Date.now() && Date.now() < Date.parse(item.closes_at) ? (
                      <Button variant="secondary" onPress={() => setClaimDraft(item.milestone_id)}>Start expense claim</Button>
                    ) : null}
                  </Surface>
                ))}
                <OwnMatchingClaims key={`${selectedProgram.program_id}:${submittedClaim?.claim_id ?? ""}`}
                  programId={selectedProgram.program_id} milestones={milestones ?? []} />
              </>
            ) : (
              <>
                {listLoading ? <StateCard state="loading" title="Loading enrolled programmes" /> : null}
                {!listLoading && programs.length === 0 ? <StateCard state="empty" title="No enrolled Grow programmes" /> : null}
                {programs.map((program) => (
                  <Surface key={program.program_id} style={{ gap: 6 }}>
                    <NKText variant="label">{program.title}</NKText>
                    <Button variant="secondary" disabled={listLoading}
                      onPress={() => setSelectedProgramId(program.program_id)}>View programme milestones</Button>
                  </Surface>
                ))}
                {error ? <Button variant="secondary" disabled={listLoading}
                  onPress={() => setReload((value) => value + 1)}>Retry</Button> : null}
              </>
            )}
          </View>
        </BottomSheet>
      ) : null}
    </Surface>
  );
}

const claimStatus = {
  submitted: "Awaiting CBO verification",
  verified: "Eligible expenses verified",
  declined: "Declined",
} as const;

function OwnMatchingClaims({ programId, milestones }: { programId: string; milestones: MatchingMilestoneView[] }) {
  const { services } = useMobileSession();
  const api = services.growMatching;
  const [opened, setOpened] = useState(false);
  const [cursor, setCursor] = useState<string>();
  const [page, setPage] = useState<MatchingClaimPage>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!opened) return;
    const controller = new AbortController();
    setBusy(true);
    setFailed(false);
    setPage(undefined);
    void api.readClientClaims(programId, cursor, controller.signal).then((result) => {
      if (!controller.signal.aborted) setPage(result);
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    }).finally(() => {
      if (!controller.signal.aborted) setBusy(false);
    });
    return () => controller.abort();
  }, [api, attempt, cursor, opened, programId]);

  return (
    <Surface style={{ gap: 8 }}>
      <NKText variant="subtitle">Your matching claims</NKText>
      {opened ? null : <Button variant="secondary" onPress={() => setOpened(true)}>View your claims</Button>}
      {busy ? <StateCard state="loading" title="Loading your claims" /> : null}
      {failed ? (
        <>
          <InlineAlert tone="warning" message="Matching claim history could not be loaded in this membership." />
          <Button variant="secondary" onPress={() => setAttempt((value) => value + 1)}>Retry claims</Button>
        </>
      ) : null}
      {page?.items.length === 0 ? <StateCard state="empty" title="No matching claims on this page" /> : null}
      {page?.items.map((item) => {
        const milestone = milestones.find((candidate) => candidate.milestone_id === item.milestone_id);
        return (
          <Surface key={item.claim_id} style={{ gap: 6 }}>
            <NKText variant="label">{milestone ? title(milestone.code) : "Matching claim"}</NKText>
            <NKText>{claimStatus[item.state]}</NKText>
            <NKText>Submitted {localDate(item.submitted_at)} · {formatGrowKes(item.expense_minor)} in expenses</NKText>
            {item.eligible_minor === null ? null : <NKText>Verified expenses · {formatGrowKes(item.eligible_minor)}</NKText>}
            {item.maximum_match_minor === null ? null : <NKText>Potential match · {formatGrowKes(item.maximum_match_minor)}</NKText>}
            {item.state === "verified" ? <MatchingGrantStatus programId={programId} claimId={item.claim_id} /> : null}
          </Surface>
        );
      })}
      {page?.next_after && page.next_after !== cursor ? (
        <Button variant="secondary" disabled={busy} onPress={() => setCursor(page.next_after ?? undefined)}>Next claims page</Button>
      ) : null}
      {cursor ? (
        <Button variant="secondary" disabled={busy} onPress={() => setCursor(undefined)}>First claims page</Button>
      ) : null}
    </Surface>
  );
}

function MatchingGrantStatus({ programId, claimId }: { programId: string; claimId: string }) {
  const { services } = useMobileSession();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<MatchingGrantView>();
  const [notice, setNotice] = useState<string>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (attempt === 0) return;
    const controller = new AbortController();
    setBusy(true);
    setResult(undefined);
    setNotice(undefined);
    void services.growMatching.readClientGrant(programId, claimId, controller.signal).then((value) => {
      if (!controller.signal.aborted) setResult(value);
    }).catch((failure: unknown) => {
      if (controller.signal.aborted) return;
      setNotice(failure instanceof ApiError && failure.status === 404
        ? "No grant approval is available for this claim."
        : "Your grant status could not be loaded.");
    }).finally(() => {
      if (!controller.signal.aborted) setBusy(false);
    });
    return () => controller.abort();
  }, [attempt, claimId, programId, services.growMatching]);

  return (
    <>
      <Button variant="secondary" loading={busy} disabled={busy} onPress={() => setAttempt((value) => value + 1)}>
        Check grant status
      </Button>
      {notice ? <NKText>{notice}</NKText> : null}
      {result?.state === "posted" && result.posted_at ? (
        <NKText>Grant paid · {formatGrowKes(result.amount_minor)} · {localDate(result.posted_at)}</NKText>
      ) : null}
      {result?.state === "approved" ? <NKText>Grant approved · {formatGrowKes(result.amount_minor)} · Awaiting payment</NKText> : null}
      {result?.state === "expired" ? <NKText>Grant approval expired.</NKText> : null}
    </>
  );
}
