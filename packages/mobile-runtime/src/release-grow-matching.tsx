import type { MatchingMilestoneView } from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert, StateCard } from "@uvse/nativekit/components/feedback";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { BottomSheet } from "@uvse/nativekit/components/overlays";
import { useEffect, useMemo, useState } from "react";
import { View } from "react-native";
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

/** Published Client matching milestone terms. Claim and grant status are not discoverable in this API. */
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
            onPress={() => selectedProgramId ? setSelectedProgramId(undefined) : closePanel()}>
            {selectedProgramId ? "Back to programmes" : "Close"}
          </Button>}>
          <View style={{ gap: 10 }}>
            <NKText>A published milestone is not an approved grant. This API does not list your expenditure claims or grant payouts, so this view cannot confirm a claim or matching payment.</NKText>
            {error ? <InlineAlert tone="danger" message={error} /> : null}
            {selectedProgram ? (
              <>
                {milestoneLoading ? <StateCard state="loading" title="Loading published milestones" /> : null}
                {!milestoneLoading && milestones?.length === 0 ? <StateCard state="empty" title="No matching milestones for this programme" /> : null}
                {milestones?.map((item) => (
                  <Surface key={item.milestone_id} style={{ gap: 6 }}>
                    <NKText variant="label">{title(item.code)}</NKText>
                    <NKText>Matching window: {localDate(item.opens_at)} to {localDate(item.closes_at)}</NKText>
                    <NKText>Match cap: {(item.cap_bps / 100).toString()}% of verified eligible expenses</NKText>
                    <NKText>Maximum award: {formatGrowKes(String(item.maximum_award_minor))}</NKText>
                  </Surface>
                ))}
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
