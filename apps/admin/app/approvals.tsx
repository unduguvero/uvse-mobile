import { MobileButton, MobileHeading, MobileMembershipApprovalCard, MobileNotice, MobileScreen } from "@undugu/ui-kit";
import { useMobileSession } from "@undugu/mobile-runtime";
import type { AdminMobileMembershipCandidateSchema } from "@undugu/contracts";
import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";

export default function AdminMembershipApprovalsScreen() {
  const { loadMembershipCandidates, approveMembershipCandidate, state } =
    useMobileSession();
  const [candidates, setCandidates] = useState<
    AdminMobileMembershipCandidateSchema[]
  >([]);
  const [isLoading, setIsLoading] = useState(false);
  const [busyProfileId, setBusyProfileId] = useState<string | null>(null);
  const [candidateCount, setCandidateCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [failedPage, setFailedPage] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async (page = 1) => {
    setError(null);
    setIsLoading(true);
    try {
      const response = await loadMembershipCandidates(undefined, page);
      setCandidates((current) =>
        page === 1 ? response.results : [...current, ...response.results],
      );
      setCandidateCount(response.count);
      setCurrentPage(response.page);
      setFailedPage(null);
    } catch (requestError) {
      setFailedPage(page);
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Eligible applications could not be loaded. Retry.",
      );
    } finally {
      setIsLoading(false);
    }
  }, [loadMembershipCandidates]);

  useEffect(() => {
    if (state.kind === "admin") {
      void load();
    } else if (state.kind === "signed_out") {
      router.replace("/login");
    }
  }, [load, state.kind]);

  async function approve(candidate: AdminMobileMembershipCandidateSchema) {
    setError(null);
    setNotice(null);
    setBusyProfileId(candidate.profile_id);
    try {
      await approveMembershipCandidate(
        candidate.profile_id,
        candidate.invitation_correlation_id,
        candidate.invitation_scope_type === "group"
          ? candidate.invitation_scope_id
          : undefined,
        candidate.referrer_profile_id,
      );
      setNotice(`Membership approved for ${candidate.display_name}.`);
      await load();
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Approval could not be confirmed. Retry to safely recover the result.",
      );
    } finally {
      setBusyProfileId(null);
    }
  }

  const canApprove =
    state.kind === "admin" &&
    state.workspace.assignments.some(
      (assignment) =>
        assignment.assignment_id === state.selectedAssignmentId &&
        assignment.scope_type === "cbo" &&
        assignment.role === "cbo_admin",
    );
  const hasMoreCandidates = candidates.length < candidateCount;

  return (
    <MobileScreen>
      <MobileHeading
        subtitle="Only invitees who completed onboarding for this authorized CBO are listed."
        title="Member applications"
      />
      <MobileButton
        label="Back to workspaces"
        onPress={() => router.replace("/workspace")}
        variant="secondary"
      />
      {error ? <MobileNotice message={error} tone="error" /> : null}
      {notice ? <MobileNotice message={notice} tone="success" /> : null}
      {!canApprove ? (
        <MobileNotice
          message="Select an authorized CBO Admin workspace before reviewing applications."
          tone="info"
        />
      ) : null}
      {canApprove && isLoading ? (
        <MobileNotice message="Loading eligible applications…" />
      ) : null}
      {canApprove && !isLoading && !error && candidates.length === 0 ? (
        <MobileNotice message="There are no completed Member applications waiting for approval." />
      ) : null}
      {canApprove
        ? candidates.map((candidate) => (
            <MobileMembershipApprovalCard
              busy={busyProfileId === candidate.profile_id}
              disabled={
                busyProfileId !== null &&
                busyProfileId !== candidate.profile_id
              }
              displayName={candidate.display_name}
              key={candidate.profile_id}
              invitationScopeType={
                candidate.invitation_scope_type === "group" ? "group" : "cbo"
              }
              onApprove={() => void approve(candidate)}
            />
          ))
        : null}
      {canApprove && (failedPage !== null || hasMoreCandidates) ? (
        <MobileButton
          label={failedPage !== null ? "Retry loading applications" : "Load more applications"}
          loading={isLoading}
          onPress={() => void load(failedPage ?? currentPage + 1)}
          variant="secondary"
        />
      ) : null}
    </MobileScreen>
  );
}
