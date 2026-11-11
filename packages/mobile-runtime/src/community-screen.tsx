import type {
  AdminCommunityResponse,
  ClientCommunityResponse,
  ClientInvitationListResponse,
  ClientInvitationResponse,
  AdminStaffResponse,
  AdminPeopleResponse,
  AdminApprovalsResponse,
  OrganizationArchiveRequest,
  OrganizationCreateRequest,
  OrganizationUpdateRequest,
  OpenApiOperations,
  ExecutiveOffice,
} from "@undugu/contracts";
import { typography } from "@undugu/design-tokens";
import { useEffect, useRef, useState } from "react";
import { Image, Pressable, Text, TextInput, View } from "react-native";
import {
  MobileButton,
  MobileFeatureState,
  MobileSectionTitle,
  MobileSurface,
  useMobileTheme,
} from "@undugu/ui-kit";
import { ApiError } from "@undugu/api";
import type { MobileBusinessDestination } from "./business-home";
import { createMobileIdempotencyKey } from "./idempotency";
import { useMobileSession } from "./session";

type CommunityTab =
  | "My Community"
  | "Members"
  | "Invitations"
  | "Updates"
  | "Branches"
  | "CBOs"
  | "People"
  | "Staff"
  | "Groups"
  | "Approvals"
  | "Requests"
  | "Group"
  | "Recovery";

const EXECUTIVE_OFFICES = ["chairperson", "secretary", "treasurer"] as const satisfies readonly ExecutiveOffice[];

function officeLabel(office: ExecutiveOffice): string {
  return office.charAt(0).toUpperCase() + office.slice(1);
}

export function MobileCommunityScreen({
  onNavigate,
}: {
  onNavigate: (screen: MobileBusinessDestination) => void;
}) {
  const session = useMobileSession();
  const theme = useMobileTheme();
  const [data, setData] = useState<ClientCommunityResponse | AdminCommunityResponse | null>(null);
  const [tab, setTab] = useState<CommunityTab>(
    session.audience === "client" ? "My Community" : "Branches",
  );
  const [cursor, setCursor] = useState<string | undefined>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState<ClientCommunityResponse | null>(null);
  const generation = useRef(0);
  const isClient = session.audience === "client";

  async function load(nextCursor?: string, search?: string) {
    const ticket = ++generation.current;
    setLoading(true);
    setError(null);
    try {
      const result = await session.readCommunity(nextCursor, 50, search);
      if (ticket !== generation.current || !result) return;
      setData((previous) =>
        nextCursor && previous && "role" in previous && "role" in result
          ? {
              ...result,
              organizations: [...previous.organizations, ...result.organizations],
            }
          : result,
      );
      setPage(
        isClient
          ? (previous) => {
              const current = result as ClientCommunityResponse;
              return nextCursor && previous
                ? { ...current, members: [...previous.members, ...current.members] }
                : current;
            }
          : null,
      );
      setCursor(nextCursor);
    } catch (failure) {
      if (ticket === generation.current)
        setError(failure instanceof Error ? failure.message : "Unable to load community data.");
    } finally {
      if (ticket === generation.current) setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    return () => {
      generation.current++;
    };
  }, [session.services]);

  const clientTabs: CommunityTab[] = ["My Community", "Members", "Invitations", "Updates"];
  const adminTabs = (() => {
    if (!data || !("role" in data)) return ["Organizations", "People", "Invitations"];
    switch (data.role) {
      case "platform_admin":
      case "foundation_admin":
        return ["Branches", "CBOs", "Groups", "People", "Staff", "Invitations", "Recovery"];
      case "branch_admin":
        return ["CBOs", "People", "Invitations", "Staff", "Recovery"];
      case "cbo_admin":
        return ["Groups", "Members", "Invitations", "Approvals", "Recovery"];
      case "group_leader":
        return ["Members", "Invitations", "Requests", "Group"];
    }
  })();
  const tabs = (isClient ? clientTabs : adminTabs) as string[];
  const availableTabKey = tabs.join("|");

  useEffect(() => {
    if (!tabs.includes(tab) && tabs[0]) setTab(tabs[0] as CommunityTab);
  }, [tab, availableTabKey]);

  function label(text: string, muted = false) {
    return (
      <Text style={{ color: muted ? theme.colors.muted : theme.colors.text, fontFamily: typography.fonts.body, lineHeight: 22 }}>
        {text}
      </Text>
    );
  }

  if (loading && !data)
    return <MobileFeatureState kind="loading" title="Loading community" description="Checking your current membership or assigned organization scope." />;
  if (error && !data)
    return <MobileFeatureState kind="error" title="Community could not load" description={error} onRetry={() => void load()} />;

  return (
    <View style={{ gap: 16 }}>
      <View accessibilityRole="tablist" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {tabs.map((item) => (
          <Pressable
            key={item}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === item }}
            onPress={() => {
              setTab(item as CommunityTab);
              if (isClient && item === "Members") void load();
            }}
            style={{ borderRadius: 18, borderWidth: 1, borderColor: tab === item ? theme.colors.primary : theme.colors.border, paddingHorizontal: 14, paddingVertical: 9, backgroundColor: tab === item ? theme.colors.primary : theme.colors.surface }}
          >
            <Text style={{ color: tab === item ? theme.colors.onPrimary : theme.colors.text, fontFamily: typography.fonts.body, fontSize: 13 }}>{item}</Text>
          </Pressable>
        ))}
      </View>

      {error ? <MobileFeatureState kind="error" title="Community refresh failed" description={error} onRetry={() => void load(cursor)} /> : null}
      {isClient && data && "cbo" in data ? (
        <ClientCommunityContent
          data={page ?? data}
          tab={tab}
          label={label}
          load={load}
          readInvitations={session.readClientInvitations}
          respondInvitation={session.respondClientInvitation}
        />
      ) : null}
      {!isClient && data && "role" in data ? (
        <AdminCommunityContent
          data={data}
          tab={tab}
          label={label}
          canInvite={session.state.kind === "business" && session.state.session?.capabilities.includes("invitations.create") === true}
          onInvite={() => onNavigate("invite-member")}
          createOrganization={session.createOrganization}
          updateOrganization={session.updateOrganization}
          archiveOrganization={session.archiveOrganization}
          readStaff={session.readAdminStaff}
          revokeStaff={session.revokeAdminStaff}
          readPeople={session.readAdminPeople}
          endMembership={session.endAdminMembership}
          appointExecutive={session.appointAdminExecutive}
          demoteExecutive={session.demoteAdminExecutive}
          readApprovals={session.readAdminApprovals}
          decideMembership={session.decideAdminMembership}
          decideGroupPlacementRequest={session.decideAdminGroupPlacementRequest}
          readRecoveryQueue={session.readAdminFactorRecoveryQueue}
          readRecoveryEvidence={session.readAdminFactorRecoveryEvidence}
          reviewRecovery={session.reviewAdminFactorRecovery}
          currentUserId={session.state.kind === "business" ? session.state.session?.user_id ?? null : null}
          refresh={() => load()}
          load={load}
        />
      ) : null}
    </View>
  );
}

function ClientCommunityContent({
  data,
  tab,
  label,
  load,
  readInvitations,
  respondInvitation,
}: {
  data: ClientCommunityResponse;
  tab: CommunityTab;
  label: (text: string, muted?: boolean) => React.ReactNode;
  load: (cursor?: string) => Promise<void>;
  readInvitations: (cursor?: string, limit?: number) => Promise<ClientInvitationListResponse | undefined>;
  respondInvitation: (
    id: string,
    action: "accept" | "decline",
    revision: number,
    key: string,
  ) => Promise<ClientInvitationResponse | undefined>;
}) {
  const [invitations, setInvitations] = useState<ClientInvitationListResponse | null>(null);
  const [invitationsLoading, setInvitationsLoading] = useState(false);
  const [invitationError, setInvitationError] = useState<string | null>(null);
  const [respondingId, setRespondingId] = useState<string | null>(null);
  const [invitationNotice, setInvitationNotice] = useState<string | null>(null);

  async function loadInvitations(cursor?: string) {
    setInvitationsLoading(true);
    setInvitationError(null);
    try {
      const result = await readInvitations(cursor, 50);
      if (!result) return;
      setInvitations((previous) =>
        cursor && previous
          ? { ...result, invitations: [...previous.invitations, ...result.invitations] }
          : result,
      );
    } catch (failure) {
      setInvitationError(failure instanceof Error ? failure.message : "Unable to load invitations.");
    } finally {
      setInvitationsLoading(false);
    }
  }

  useEffect(() => {
    if (tab === "Invitations") void loadInvitations();
  }, [tab]);

  async function respond(id: string, action: "accept" | "decline", revision: number) {
    setRespondingId(id);
    setInvitationNotice(null);
    setInvitationError(null);
    try {
      const result = await respondInvitation(id, action, revision, createMobileIdempotencyKey());
      setInvitationNotice(
        action === "accept"
          ? result?.placement_state === "pending_review"
            ? "Invitation accepted. Your Group placement is waiting for Group Leader review."
            : "Invitation accepted."
          : "Invitation declined.",
      );
      await loadInvitations();
      if (action === "accept") await load();
    } catch (failure) {
      const message = failure instanceof Error ? failure.message : "Unable to respond to this invitation.";
      setInvitationError(message);
      // A 409 means the invitation changed; refresh the authoritative state.
      if (failure instanceof ApiError && failure.status === 409) await loadInvitations();
    } finally {
      setRespondingId(null);
    }
  }

  if (tab === "My Community")
    return (
      <>
        <MobileSectionTitle title="My membership" />
        <MobileSurface>
          {label(data.cbo.name)}
          {label("Community based organization", true)}
          {label(
            data.cbo_executive_office
              ? `Executive · ${officeLabel(data.cbo_executive_office)}`
              : "Member",
            true,
          )}
          {data.cbo.public_contact ? (
            <>
              {label(data.cbo.public_contact.name ?? "Community contact")}
              {data.cbo.public_contact.email ? label(data.cbo.public_contact.email, true) : null}
              {data.cbo.public_contact.phone ? label(data.cbo.public_contact.phone, true) : null}
            </>
          ) : null}
          {data.group ? <>
            {label(data.group.name)}
            {label("My group", true)}
            {label(
              data.group_executive_office
                ? `Executive · ${officeLabel(data.group_executive_office)}`
                : "Member",
              true,
            )}
          </> : label("Not currently in a Group", true)}
          {data.group?.public_contact ? (
            <>
              {label(data.group.public_contact.name ?? "Group contact")}
              {data.group.public_contact.email ? label(data.group.public_contact.email, true) : null}
              {data.group.public_contact.phone ? label(data.group.public_contact.phone, true) : null}
            </>
          ) : null}
        </MobileSurface>
      </>
    );
  if (tab === "Members")
    return (
      <>
        <MobileSectionTitle title="Group members" />
        {data.member_directory_state === "not_in_group" ? (
          <MobileFeatureState kind="empty" title="Not currently in a Group" description="Your CBO membership is active. A Group directory will appear here if you are placed in a Group." />
        ) : data.members.length ? (
          <MobileSurface>
            {data.members.map((member) => <View key={member.membership_id}>{label(member.display_name)}</View>)}
            {data.next_cursor ? <MobileButton label="Load more members" variant="secondary" onPress={() => void load(data.next_cursor ?? undefined)} /> : null}
          </MobileSurface>
        ) : (
          <MobileFeatureState kind="empty" title="No other active members yet" description="Only active members of your own Group appear in this privacy-filtered directory." />
        )}
      </>
    );
  if (tab === "Invitations")
    return (
      <>
        <MobileSectionTitle title="Invitations" />
        {invitationNotice ? <MobileSurface>{label(invitationNotice)}</MobileSurface> : null}
        {invitationError ? <MobileFeatureState kind="error" title="Invitations could not load" description={invitationError} onRetry={() => void loadInvitations()} /> : null}
        {invitationsLoading && !invitations ? <MobileFeatureState kind="loading" title="Loading invitations" description="Checking invitations addressed to your verified email." /> : null}
        {invitations?.invitations.length ? (
          <View style={{ gap: 12 }}>
            {invitations.invitations.map((invitation) => (
              <MobileSurface key={invitation.id}>
                {label(invitation.organization_name)}
                {label(invitation.organization_kind === "group" ? "Group invitation" : "CBO invitation", true)}
                {label(`Expires ${new Date(invitation.expires_at).toLocaleDateString()}`, true)}
                <View style={{ flexDirection: "row", gap: 10 }}>
                  <View style={{ flex: 1 }}><MobileButton label="Accept" loading={respondingId === invitation.id} disabled={respondingId !== null} onPress={() => void respond(invitation.id, "accept", invitation.revision)} /></View>
                  <View style={{ flex: 1 }}><MobileButton label="Decline" variant="secondary" loading={respondingId === invitation.id} disabled={respondingId !== null} onPress={() => void respond(invitation.id, "decline", invitation.revision)} /></View>
                </View>
              </MobileSurface>
            ))}
            {invitations.next_cursor ? <MobileButton label="Load more invitations" variant="secondary" loading={invitationsLoading} onPress={() => void loadInvitations(invitations.next_cursor ?? undefined)} /> : null}
          </View>
        ) : invitations && !invitationError ? (
          <MobileFeatureState kind="empty" title="No invitations right now" description="Invitations addressed to your verified account will appear here." />
        ) : null}
      </>
    );
  return (
    <MobileFeatureState
      kind="unavailable"
      title="Community updates are not available yet"
      description="There is no Client-audience community updates API yet."
    />
  );
}

function AdminCommunityContent({
  data,
  tab,
  label,
  canInvite,
  onInvite,
  createOrganization,
  updateOrganization,
  archiveOrganization,
  readStaff,
  revokeStaff,
  readPeople,
  endMembership: endMembershipApi,
  appointExecutive,
  demoteExecutive,
  readApprovals,
  decideMembership: decideMembershipApi,
  decideGroupPlacementRequest,
  readRecoveryQueue,
  readRecoveryEvidence,
  reviewRecovery,
  currentUserId,
  refresh,
  load,
}: {
  data: AdminCommunityResponse;
  tab: string;
  label: (text: string, muted?: boolean) => React.ReactNode;
  canInvite: boolean;
  onInvite: () => void;
  createOrganization: (
    body: OrganizationCreateRequest,
    key: string,
  ) => Promise<unknown>;
  updateOrganization: (
    organizationId: string,
    body: OrganizationUpdateRequest,
    key: string,
  ) => Promise<unknown>;
  archiveOrganization: (
    organizationId: string,
    body: OrganizationArchiveRequest,
    key: string,
  ) => Promise<unknown>;
  readStaff: (
    organizationId: string,
    cursor?: string,
    limit?: number,
  ) => Promise<AdminStaffResponse | undefined>;
  revokeStaff: (
    assignmentId: string,
    expectedVersion: number,
    key: string,
  ) => Promise<unknown>;
  readPeople: (
    organizationId: string,
    cursor?: string,
    limit?: number,
  ) => Promise<AdminPeopleResponse | undefined>;
  endMembership: (
    membershipId: string,
    expectedVersion: number,
    key: string,
  ) => Promise<unknown>;
  appointExecutive: (
    organizationId: string,
    membershipId: string,
    office: ExecutiveOffice,
    expectedVersion: number | null,
    key: string,
  ) => Promise<unknown>;
  demoteExecutive: (appointmentId: string, expectedVersion: number, key: string) => Promise<unknown>;
  readApprovals: (
    organizationId: string,
    cursor?: string,
    limit?: number,
    placementCursor?: string,
  ) => Promise<AdminApprovalsResponse | undefined>;
  decideMembership: (
    membershipId: string,
    decision: "approve" | "reject",
    expectedVersion: number,
    key: string,
  ) => Promise<unknown>;
  decideGroupPlacementRequest: (
    requestId: string,
    decision: "approve" | "reject",
    expectedVersion: number,
    key: string,
  ) => Promise<unknown>;
  readRecoveryQueue: (
    organizationId: string,
  ) => Promise<OpenApiOperations["/api/v1/admin/factor-recovery/pending"]["get"]["responses"]["200"] | undefined>;
  readRecoveryEvidence: (
    caseId: string,
  ) => Promise<{ data: ArrayBuffer; mediaType: "image/jpeg" | "image/png" } | undefined>;
  reviewRecovery: (
    caseId: string,
    body: OpenApiOperations["/api/v1/admin/factor-recovery/{case_id}/review"]["post"]["requestBody"],
  ) => Promise<OpenApiOperations["/api/v1/admin/factor-recovery/{case_id}/review"]["post"]["responses"]["200"] | undefined>;
  currentUserId: string | null;
  refresh: () => Promise<void>;
  load: (cursor?: string, search?: string) => Promise<void>;
}) {
  const theme = useMobileTheme();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [contactName, setContactName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [contactPublic, setContactPublic] = useState(false);
  const [creation, setCreation] = useState<{ kind: string; parentId: string | null } | null>(null);
  const [createName, setCreateName] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [staffOrganizationId, setStaffOrganizationId] = useState(
    data.scope?.id ?? data.organizations[0]?.id ?? null,
  );
  const [staffPage, setStaffPage] = useState<AdminStaffResponse | null>(null);
  const [staffBusy, setStaffBusy] = useState(false);
  const [staffFailure, setStaffFailure] = useState<string | null>(null);
  const [revokingAssignment, setRevokingAssignment] = useState<string | null>(null);
  const [peopleOrganizationId, setPeopleOrganizationId] = useState(
    data.scope?.id ?? data.organizations[0]?.id ?? null,
  );
  const [peoplePage, setPeoplePage] = useState<AdminPeopleResponse | null>(null);
  const [peopleBusy, setPeopleBusy] = useState(false);
  const [peopleFailure, setPeopleFailure] = useState<string | null>(null);
  const [endingMembership, setEndingMembership] = useState<string | null>(null);
  const [changingExecutive, setChangingExecutive] = useState<string | null>(null);
  const [executiveFailure, setExecutiveFailure] = useState<string | null>(null);
  const [executiveNotice, setExecutiveNotice] = useState<string | null>(null);
  const [pendingExecutiveChange, setPendingExecutiveChange] = useState<{
    membershipId: string;
    appointmentId: string | null;
    office: ExecutiveOffice | null;
    version: number | null;
  } | null>(null);
  const [pendingMembershipEnd, setPendingMembershipEnd] = useState<{
    membershipId: string;
    version: number;
  } | null>(null);
  const [approvalPage, setApprovalPage] = useState<AdminApprovalsResponse | null>(null);
  const [approvalBusy, setApprovalBusy] = useState(false);
  const [approvalFailure, setApprovalFailure] = useState<string | null>(null);
  const [approvalNotice, setApprovalNotice] = useState<string | null>(null);
  const [pendingMembershipDecision, setPendingMembershipDecision] = useState<{
    targetType: "membership" | "placement_request";
    targetId: string;
    displayName: string;
    decision: "approve" | "reject";
    version: number;
  } | null>(null);
  const approvalOrganizationId = data.scope?.id ?? null;
  const [recoveryOrganizationId, setRecoveryOrganizationId] = useState(
    data.scope?.id ?? data.organizations[0]?.id ?? null,
  );
  const [recoveryQueue, setRecoveryQueue] = useState<OpenApiOperations["/api/v1/admin/factor-recovery/pending"]["get"]["responses"]["200"] | null>(null);
  const [recoveryBusy, setRecoveryBusy] = useState(false);
  const [recoveryFailure, setRecoveryFailure] = useState<string | null>(null);
  const [recoveryNotice, setRecoveryNotice] = useState<string | null>(null);
  const [recoveryImage, setRecoveryImage] = useState<{ caseId: string; uri: string } | null>(null);
  const [reviewingRecovery, setReviewingRecovery] = useState<string | null>(null);
  const [pendingRecoveryDecision, setPendingRecoveryDecision] = useState<{
    caseId: string;
    version: number;
    decision: "approved" | "rejected";
  } | null>(null);
  const selected = data.organizations.find((item) => item.id === selectedId) ?? null;
  const peopleOrganization = data.organizations.find((item) => item.id === peopleOrganizationId) ?? null;
  const canManageExecutives =
    (data.role === "cbo_admin" && peopleOrganization?.kind === "cbo") ||
    (data.role === "group_leader" && peopleOrganization?.kind === "group");

  useEffect(() => {
    if (!staffOrganizationId)
      setStaffOrganizationId(data.scope?.id ?? data.organizations[0]?.id ?? null);
  }, [data.scope?.id, data.organizations, staffOrganizationId]);

  useEffect(() => {
    if (!peopleOrganizationId)
      setPeopleOrganizationId(data.scope?.id ?? data.organizations[0]?.id ?? null);
  }, [data.scope?.id, data.organizations, peopleOrganizationId]);

  useEffect(() => {
    if (!recoveryOrganizationId)
      setRecoveryOrganizationId(data.scope?.id ?? data.organizations[0]?.id ?? null);
  }, [data.scope?.id, data.organizations, recoveryOrganizationId]);

  async function loadRecoveryQueue() {
    if (!recoveryOrganizationId) return;
    setRecoveryBusy(true);
    setRecoveryFailure(null);
    try {
      const result = await readRecoveryQueue(recoveryOrganizationId);
      if (result) setRecoveryQueue(result);
    } catch (failure) {
      setRecoveryFailure(failure instanceof Error ? failure.message : "Recovery queue could not load.");
    } finally {
      setRecoveryBusy(false);
    }
  }

  async function viewRecoveryEvidence(caseId: string) {
    setRecoveryBusy(true);
    setRecoveryFailure(null);
    setRecoveryImage(null);
    try {
      const result = await readRecoveryEvidence(caseId);
      if (!result) throw new Error("Photo ID evidence is unavailable.");
      setRecoveryImage({ caseId, uri: imageAsDataUri(result.data, result.mediaType) });
    } catch (failure) {
      setRecoveryFailure(failure instanceof Error ? failure.message : "Photo ID evidence could not load.");
    } finally {
      setRecoveryBusy(false);
    }
  }

  async function decideRecovery() {
    if (!pendingRecoveryDecision || recoveryImage?.caseId !== pendingRecoveryDecision.caseId) return;
    setReviewingRecovery(pendingRecoveryDecision.caseId);
    setRecoveryFailure(null);
    try {
      await reviewRecovery(pendingRecoveryDecision.caseId, {
        expected_version: pendingRecoveryDecision.version,
        decision: pendingRecoveryDecision.decision,
        reason_code: pendingRecoveryDecision.decision === "approved"
          ? "identity_document_verified"
          : "identity_document_invalid",
      });
      setRecoveryNotice(pendingRecoveryDecision.decision === "approved" ? "Recovery approved. A one-time proof was sent to the verified email." : "Recovery rejected. The decision is recorded.");
      setPendingRecoveryDecision(null);
      setRecoveryImage(null);
      await loadRecoveryQueue();
    } catch (failure) {
      setRecoveryFailure(failure instanceof Error ? failure.message : "Recovery decision could not be saved.");
    } finally {
      setReviewingRecovery(null);
    }
  }

  async function loadStaff(cursor?: string) {
    if (!staffOrganizationId) return;
    setStaffBusy(true);
    setStaffFailure(null);
    try {
      const result = await readStaff(staffOrganizationId, cursor, 50);
      if (!result) return;
      setStaffPage((previous) =>
        cursor && previous
          ? { ...result, assignments: [...previous.assignments, ...result.assignments] }
          : result,
      );
    } catch (error) {
      setStaffFailure(error instanceof Error ? error.message : "Unable to load staff assignments.");
    } finally {
      setStaffBusy(false);
    }
  }

  async function loadPeople(cursor?: string) {
    if (!peopleOrganizationId) return;
    setPeopleBusy(true);
    setPeopleFailure(null);
    try {
      const result = await readPeople(peopleOrganizationId, cursor, 50);
      if (!result) return;
      setPeoplePage((previous) =>
        cursor && previous
          ? { ...result, memberships: [...previous.memberships, ...result.memberships] }
          : result,
      );
    } catch (error) {
      setPeopleFailure(error instanceof Error ? error.message : "Unable to load scoped people.");
    } finally {
      setPeopleBusy(false);
    }
  }

  async function loadApprovals(cursor?: string, placementCursor?: string) {
    if (!approvalOrganizationId) return;
    setApprovalBusy(true);
    setApprovalFailure(null);
    try {
      const result = await readApprovals(approvalOrganizationId, cursor, 50, placementCursor);
      if (result)
        setApprovalPage((previous) =>
          (cursor || placementCursor) && previous
            ? {
                ...result,
                memberships: cursor
                  ? [...previous.memberships, ...result.memberships]
                  : previous.memberships,
                next_cursor: cursor ? result.next_cursor : previous.next_cursor,
                placement_requests: placementCursor
                  ? [
                      ...(previous.placement_requests ?? []),
                      ...(result.placement_requests ?? []),
                    ]
                  : previous.placement_requests,
                next_placement_request_cursor: placementCursor
                  ? result.next_placement_request_cursor
                  : previous.next_placement_request_cursor,
              }
            : result,
        );
    } catch (error) {
      setApprovalFailure(error instanceof Error ? error.message : "Membership approvals could not load.");
    } finally {
      setApprovalBusy(false);
    }
  }

  async function decideMembership() {
    if (!pendingMembershipDecision) return;
    setApprovalBusy(true);
    setApprovalFailure(null);
    try {
      if (pendingMembershipDecision.targetType === "placement_request") {
        await decideGroupPlacementRequest(
          pendingMembershipDecision.targetId,
          pendingMembershipDecision.decision,
          pendingMembershipDecision.version,
          createMobileIdempotencyKey(),
        );
      } else {
        await decideMembershipApi(
          pendingMembershipDecision.targetId,
          pendingMembershipDecision.decision,
          pendingMembershipDecision.version,
          createMobileIdempotencyKey(),
        );
      }
      const subject =
        pendingMembershipDecision.targetType === "placement_request"
          ? "Group placement"
          : "Membership";
      setApprovalNotice(
        `${subject} ${pendingMembershipDecision.decision === "approve" ? "approved" : "rejected"} and saved.`,
      );
      setPendingMembershipDecision(null);
      setApprovalPage(null);
      await loadApprovals();
    } catch (error) {
      setApprovalFailure(error instanceof Error ? error.message : "Membership decision could not be saved.");
    } finally {
      setApprovalBusy(false);
    }
  }

  async function endMembership(membershipId: string, version: number) {
    setEndingMembership(membershipId);
    setPeopleFailure(null);
    try {
      await endMembershipApi(membershipId, version, createMobileIdempotencyKey());
      setPendingMembershipEnd(null);
      await loadPeople();
    } catch (error) {
      setPeopleFailure(error instanceof Error ? error.message : "Unable to end this membership.");
    } finally {
      setEndingMembership(null);
    }
  }

  async function changeExecutiveOffice(
    membershipId: string,
    office: ExecutiveOffice,
    expectedVersion: number | null,
  ) {
    if (!peopleOrganizationId) return;
    setChangingExecutive(membershipId);
    setExecutiveFailure(null);
    setExecutiveNotice(null);
    try {
      await appointExecutive(
        peopleOrganizationId,
        membershipId,
        office,
        expectedVersion,
        createMobileIdempotencyKey(),
      );
      setExecutiveNotice(`${officeLabel(office)} appointment saved.`);
      setPendingExecutiveChange(null);
      await loadPeople();
    } catch (error) {
      setExecutiveFailure(error instanceof Error ? error.message : "Executive appointment could not be saved.");
    } finally {
      setChangingExecutive(null);
    }
  }

  async function demoteExecutiveAppointment(
    membershipId: string,
    appointmentId: string,
    version: number,
  ) {
    setChangingExecutive(membershipId);
    setExecutiveFailure(null);
    setExecutiveNotice(null);
    try {
      await demoteExecutive(appointmentId, version, createMobileIdempotencyKey());
      setExecutiveNotice("Executive office removed. The member remains an ordinary member.");
      setPendingExecutiveChange(null);
      await loadPeople();
    } catch (error) {
      setExecutiveFailure(error instanceof Error ? error.message : "Executive office could not be removed.");
    } finally {
      setChangingExecutive(null);
    }
  }

  async function confirmExecutiveChange() {
    if (!pendingExecutiveChange) return;
    if (pendingExecutiveChange.office) {
      await changeExecutiveOffice(
        pendingExecutiveChange.membershipId,
        pendingExecutiveChange.office,
        pendingExecutiveChange.version,
      );
      return;
    }
    if (pendingExecutiveChange.appointmentId && pendingExecutiveChange.version !== null) {
      await demoteExecutiveAppointment(
        pendingExecutiveChange.membershipId,
        pendingExecutiveChange.appointmentId,
        pendingExecutiveChange.version,
      );
    }
  }

  useEffect(() => {
    if (tab === "Staff") {
      setStaffPage(null);
      void loadStaff();
    }
  }, [tab, staffOrganizationId]);

  useEffect(() => {
    if (tab === "Recovery") {
      setRecoveryQueue(null);
      setRecoveryImage(null);
      setPendingRecoveryDecision(null);
      void loadRecoveryQueue();
    } else {
      setRecoveryImage(null);
      setPendingRecoveryDecision(null);
    }
  }, [tab, recoveryOrganizationId]);

  useEffect(() => {
    if (tab === "People" || tab === "Members") {
      setPeoplePage(null);
      void loadPeople();
    }
  }, [tab, peopleOrganizationId]);

  useEffect(() => {
    if (tab === "Approvals" || tab === "Requests") {
      setApprovalPage(null);
      setPendingMembershipDecision(null);
      setApprovalNotice(null);
      void loadApprovals();
    }
  }, [tab, approvalOrganizationId]);

  function canRevoke(role: string) {
    if (data.role === "platform_admin" || data.role === "foundation_admin") return true;
    if (data.role === "branch_admin") return role === "cbo_admin" || role === "group_leader";
    if (data.role === "cbo_admin") return role === "group_leader";
    return false;
  }

  async function revokeAssignment(assignmentId: string, version: number) {
    setRevokingAssignment(assignmentId);
    setStaffFailure(null);
    try {
      await revokeStaff(assignmentId, version, createMobileIdempotencyKey());
      await loadStaff();
    } catch (error) {
      setStaffFailure(error instanceof Error ? error.message : "Unable to revoke this assignment.");
    } finally {
      setRevokingAssignment(null);
    }
  }

  function setOrganization(item: (typeof data.organizations)[number]) {
    setSelectedId(item.id);
    setName(item.name);
    setContactName(item.contact_name ?? "");
    setContactEmail(item.contact_email ?? "");
    setContactPhone(item.contact_phone ?? "");
    setContactPublic(item.contact_public);
    setNotice(null);
    setFailure(null);
  }

  function canEdit(item: (typeof data.organizations)[number]) {
    if (data.role === "platform_admin" || data.role === "foundation_admin")
      return item.kind === "branch" || item.kind === "cbo" || item.kind === "group";
    if (data.role === "branch_admin") return item.kind === "cbo";
    if (data.role === "cbo_admin" || data.role === "group_leader")
      return item.kind === "group";
    return false;
  }

  function canArchive(item: (typeof data.organizations)[number]) {
    return canEdit(item) && data.role !== "group_leader";
  }

  function childKind(parentKind: string | null) {
    if (parentKind === "foundation") return "branch";
    if (parentKind === "branch") return "cbo";
    if (parentKind === "cbo") return "group";
    return null;
  }

  function canCreateUnder(parentKind: string | null) {
    if (data.role === "platform_admin") return parentKind === null;
    if (data.role === "foundation_admin")
      return ["foundation", "branch", "cbo"].includes(parentKind ?? "");
    if (data.role === "branch_admin") return parentKind === "branch";
    if (data.role === "cbo_admin") return parentKind === "cbo";
    return false;
  }

  function childButton(parentId: string | null, parentKind: string | null) {
    const kind = childKind(parentKind);
    if (!kind || !canCreateUnder(parentKind)) return null;
    if (data.role === "platform_admin" && data.organizations.some((item) => item.kind === "foundation"))
      return null;
    return (
      <MobileButton
        label={`Add ${kind}`}
        variant="secondary"
        loading={busy}
        onPress={() => {
          setCreation({ kind, parentId });
          setCreateName("");
          setNotice(null);
          setFailure(null);
        }}
      />
    );
  }

  async function createChild() {
    if (!creation || !createName.trim()) return;
    setBusy(true);
    setNotice(null);
    setFailure(null);
    try {
      const body: OrganizationCreateRequest = {
        kind: creation.kind as OrganizationCreateRequest["kind"],
        name: createName.trim(),
        parent_id: creation.parentId,
      };
      await createOrganization(body, createMobileIdempotencyKey());
      setNotice(`${creation.kind} created.`);
      setCreation(null);
      await refresh();
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "Unable to create this organization.");
    } finally {
      setBusy(false);
    }
  }

  async function saveOrganization() {
    if (!selected) return;
    setBusy(true);
    setNotice(null);
    setFailure(null);
    try {
      const body: OrganizationUpdateRequest = {
        expected_version: selected.version,
        name,
        contact_name: contactName.trim() || null,
        contact_email: contactEmail.trim() || null,
        contact_phone: contactPhone.trim() || null,
        contact_public: contactPublic,
      };
      await updateOrganization(selected.id, body, createMobileIdempotencyKey());
      setNotice("Organization details saved.");
      await refresh();
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "Unable to save organization details.");
    } finally {
      setBusy(false);
    }
  }

  async function archiveSelected() {
    if (!selected) return;
    setBusy(true);
    setNotice(null);
    setFailure(null);
    try {
      const body: OrganizationArchiveRequest = { expected_version: selected.version };
      await archiveOrganization(selected.id, body, createMobileIdempotencyKey());
      setSelectedId(null);
      setNotice("Organization archived.");
      await refresh();
    } catch (error) {
      const blockers =
        error instanceof ApiError &&
        typeof error.payload === "object" && error.payload !== null &&
        "error" in error.payload && typeof error.payload.error === "object" &&
        error.payload.error !== null && "blockers" in error.payload.error &&
        Array.isArray(error.payload.error.blockers)
          ? error.payload.error.blockers.filter((item): item is string => typeof item === "string")
          : [];
      setFailure(
        blockers.length
          ? `Archive blocked: ${blockers.map((item) => item.replaceAll("_", " ")).join(", ")}. Resolve these relationships or use the approved lifecycle process.`
          : error instanceof Error
            ? error.message
            : "Unable to archive this organization.",
      );
    } finally {
      setBusy(false);
    }
  }

  const isOrganizationTab = ["Organizations", "Branches", "CBOs", "Groups", "Group"].includes(tab);
  if (isOrganizationTab) {
    const kind = tab === "Branches" ? "branch" : tab === "CBOs" ? "cbo" : tab === "Groups" || tab === "Group" ? "group" : undefined;
    const rows = data.organizations.filter((organization) => !kind || organization.kind === kind);
    return (
      <>
        <MobileSectionTitle title={data.scope ? `${data.scope.name} · ${data.role.replaceAll("_", " ")}` : "Platform administration"} />
        {notice ? <MobileSurface>{label(notice)}</MobileSurface> : null}
        {failure ? <MobileFeatureState kind="error" title="Organization action needs attention" description={failure} /> : null}
        <TextInput
          value={search}
          onChangeText={setSearch}
          onSubmitEditing={() => void load(undefined, search)}
          placeholder="Search organizations"
          returnKeyType="search"
          placeholderTextColor={theme.colors.muted}
          style={{ color: theme.colors.text, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 12, padding: 12 }}
        />
        {rows.length ? (
          <View style={{ gap: 12 }}>
            {rows.map((organization) => (
              <MobileSurface key={organization.id}>
                <Pressable accessibilityRole="button" onPress={() => setOrganization(organization)}>
                  {label(organization.name)}
                  {label(`${organization.kind.replaceAll("_", " ")} · ${organization.state}`, true)}
                </Pressable>
                {childButton(organization.id, organization.kind)}
              </MobileSurface>
            ))}
          </View>
        ) : <MobileFeatureState kind="empty" title="No organizations in this scope" description="No active descendant organizations are available to this assignment." />}
        {(!data.scope || !rows.some((item) => item.id === data.scope?.id))
          ? childButton(data.scope?.id ?? null, data.scope?.kind ?? null)
          : null}
        {creation ? (
          <MobileSurface>
            <MobileSectionTitle title={`Add ${creation.kind}`} />
            <TextInput value={createName} onChangeText={setCreateName} placeholder={`${creation.kind} name`} placeholderTextColor={theme.colors.muted} style={{ color: theme.colors.text, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 12, padding: 12 }} />
            <MobileButton label="Save organization" loading={busy} disabled={!createName.trim()} onPress={() => void createChild()} />
            <MobileButton label="Cancel" variant="secondary" disabled={busy} onPress={() => setCreation(null)} />
          </MobileSurface>
        ) : null}
        {selected && canEdit(selected) ? (
          <MobileSurface>
            <MobileSectionTitle title={`Edit ${selected.kind}`} />
            <TextInput value={name} onChangeText={setName} placeholder="Organization name" placeholderTextColor={theme.colors.muted} style={{ color: theme.colors.text, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 12, padding: 12 }} />
            <TextInput value={contactName} onChangeText={setContactName} placeholder="Contact name" placeholderTextColor={theme.colors.muted} style={{ color: theme.colors.text, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 12, padding: 12 }} />
            <TextInput value={contactEmail} onChangeText={setContactEmail} placeholder="Contact email" autoCapitalize="none" keyboardType="email-address" placeholderTextColor={theme.colors.muted} style={{ color: theme.colors.text, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 12, padding: 12 }} />
            <TextInput value={contactPhone} onChangeText={setContactPhone} placeholder="Contact phone" keyboardType="phone-pad" placeholderTextColor={theme.colors.muted} style={{ color: theme.colors.text, borderColor: theme.colors.border, borderWidth: 1, borderRadius: 12, padding: 12 }} />
            <Pressable accessibilityRole="button" accessibilityState={{ checked: contactPublic }} onPress={() => setContactPublic((value) => !value)}>
              {label(contactPublic ? "✓ Contact details are public to members" : "○ Contact details are private", true)}
            </Pressable>
            <MobileButton label="Save changes" loading={busy} onPress={() => void saveOrganization()} />
            {canArchive(selected) ? (
              <MobileButton label="Archive organization" variant="secondary" loading={busy} onPress={() => void archiveSelected()} />
            ) : null}
          </MobileSurface>
        ) : null}
        {canInvite ? <MobileButton label="Manage invitations" variant="secondary" onPress={onInvite} /> : null}
        {data.next_cursor ? <MobileButton label="Load more organizations" variant="secondary" onPress={() => void load(data.next_cursor ?? undefined, search || undefined)} /> : null}
      </>
    );
  }
  if (tab === "Invitations" && canInvite)
    return <MobileButton label="Open invitation management" variant="secondary" onPress={onInvite} />;
  if (tab === "People" || tab === "Members")
    return (
      <>
        <MobileSectionTitle title={tab === "Members" ? "Group members" : "People and memberships"} />
        {peopleFailure ? <MobileFeatureState kind="error" title="People could not load" description={peopleFailure} onRetry={() => void loadPeople()} /> : null}
        {executiveNotice ? <MobileSurface>{label(executiveNotice)}</MobileSurface> : null}
        {executiveFailure ? <MobileFeatureState kind="error" title="Executive update failed" description={executiveFailure} /> : null}
        {data.organizations.length ? (
          <View accessibilityRole="tablist" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {data.organizations.map((organization) => (
              <Pressable
                key={organization.id}
                accessibilityRole="tab"
                accessibilityState={{ selected: peopleOrganizationId === organization.id }}
                onPress={() => {
                  setPeopleOrganizationId(organization.id);
                  setPeoplePage(null);
                }}
                style={{ borderRadius: 18, borderWidth: 1, borderColor: peopleOrganizationId === organization.id ? theme.colors.primary : theme.colors.border, paddingHorizontal: 12, paddingVertical: 8 }}
              >
                {label(organization.name)}
              </Pressable>
            ))}
          </View>
        ) : null}
        {peopleBusy && !peoplePage ? <MobileFeatureState kind="loading" title="Loading people" description="Reading membership records in the selected authorized organization scope." /> : null}
        {peoplePage?.memberships.length ? (
          <View style={{ gap: 12 }}>
            {peoplePage.memberships.map((membership) => (
              <MobileSurface key={membership.membership_id}>
                {label(membership.display_name)}
                {label(`${membership.state} · ${membership.organization_name}`, true)}
                {membership.executive_office ? (
                  label(`Executive · ${officeLabel(membership.executive_office)}`, true)
                ) : null}
                {canManageExecutives && membership.state === "active" ? (
                  <View style={{ gap: 8 }}>
                    <Text style={{ color: theme.colors.muted, fontFamily: typography.fonts.body }}>
                      {membership.executive_office ? "Change executive office" : "Assign an executive office"}
                    </Text>
                    {EXECUTIVE_OFFICES.filter((office) => office !== membership.executive_office).map((office) => (
                      <MobileButton
                        key={office}
                        label={`${membership.executive_office ? "Make" : "Appoint"} ${officeLabel(office)}`}
                        variant="secondary"
                        loading={changingExecutive === membership.membership_id}
                        disabled={changingExecutive !== null}
                        onPress={() => setPendingExecutiveChange({
                          membershipId: membership.membership_id,
                          appointmentId: membership.executive_appointment_id,
                          office,
                          version: membership.executive_version,
                        })}
                      />
                    ))}
                    {membership.executive_appointment_id && membership.executive_version ? (
                      <MobileButton
                        label="Demote to ordinary member"
                        variant="secondary"
                        loading={changingExecutive === membership.membership_id}
                        disabled={changingExecutive !== null}
                        onPress={() => setPendingExecutiveChange({
                          membershipId: membership.membership_id,
                          appointmentId: membership.executive_appointment_id,
                          office: null,
                          version: membership.executive_version,
                        })}
                      />
                    ) : null}
                    {pendingExecutiveChange?.membershipId === membership.membership_id ? (
                      <View style={{ gap: 8 }}>
                        {label(
                          pendingExecutiveChange.office
                            ? `Confirm appointing this member as ${officeLabel(pendingExecutiveChange.office)}.`
                            : "Confirm demotion to ordinary member. The membership stays active.",
                          true,
                        )}
                        <MobileButton
                          label={pendingExecutiveChange.office ? "Confirm appointment" : "Confirm demotion"}
                          loading={changingExecutive === membership.membership_id}
                          disabled={changingExecutive !== null}
                          onPress={() => void confirmExecutiveChange()}
                        />
                        <MobileButton
                          label="Cancel"
                          variant="secondary"
                          disabled={changingExecutive !== null}
                          onPress={() => setPendingExecutiveChange(null)}
                        />
                      </View>
                    ) : null}
                  </View>
                ) : null}
                {data.role !== "group_leader" && membership.state !== "revoked" ? (
                  <MobileButton
                    label="End membership"
                    variant="secondary"
                    loading={endingMembership === membership.membership_id}
                    disabled={endingMembership !== null}
                    onPress={() => setPendingMembershipEnd({ membershipId: membership.membership_id, version: membership.version })}
                  />
                ) : null}
                {pendingMembershipEnd?.membershipId === membership.membership_id ? (
                  <View style={{ gap: 8 }}>
                    {label("This ends the current CBO membership and removes any Group placement.", true)}
                    <MobileButton
                      label="Confirm end membership"
                      loading={endingMembership === membership.membership_id}
                      disabled={endingMembership !== null}
                      onPress={() => void endMembership(membership.membership_id, pendingMembershipEnd.version)}
                    />
                    <MobileButton
                      label="Cancel"
                      variant="secondary"
                      disabled={endingMembership !== null}
                      onPress={() => setPendingMembershipEnd(null)}
                    />
                  </View>
                ) : null}
              </MobileSurface>
            ))}
            {peoplePage.next_cursor ? <MobileButton label="Load more people" variant="secondary" loading={peopleBusy} onPress={() => void loadPeople(peoplePage.next_cursor ?? undefined)} /> : null}
          </View>
        ) : peoplePage ? (
          <MobileFeatureState kind="empty" title="No people in this scope" description="No membership records are visible in this selected organization." />
        ) : null}
      </>
    );
  if (tab === "Approvals" || tab === "Requests")
    return (
      <>
        <MobileSectionTitle title={tab === "Requests" ? "Group placement requests" : "Membership approvals"} />
        {approvalNotice ? <MobileSurface>{label(approvalNotice)}</MobileSurface> : null}
        {approvalFailure ? <MobileFeatureState kind="error" title="Approvals could not load" description={approvalFailure} onRetry={() => void loadApprovals()} /> : null}
        {approvalBusy && !approvalPage ? <MobileFeatureState kind="loading" title="Loading requests" description="Checking pending memberships in this assigned scope." /> : null}
        {approvalPage?.memberships.length || approvalPage?.placement_requests?.length ? (
          <View style={{ gap: 12 }}>
            {approvalPage.memberships.map((membership) => (
              <MobileSurface key={membership.membership_id}>
                {label(membership.display_name)}
                {label(`${membership.decision_type === "cbo_admission" ? "CBO admission" : "Group placement"} · ${membership.organization_name}`, true)}
                {pendingMembershipDecision?.targetType === "membership" && pendingMembershipDecision.targetId === membership.membership_id ? (
                  <View style={{ gap: 8 }}>
                    {label(
                      pendingMembershipDecision.decision === "approve"
                        ? "Confirm this membership decision. It will be recorded in the audit trail."
                        : "Confirm rejection. The pending membership will be closed and recorded.",
                      true,
                    )}
                    <MobileButton
                      label={pendingMembershipDecision.decision === "approve" ? "Confirm approval" : "Confirm rejection"}
                      loading={approvalBusy}
                      disabled={approvalBusy}
                      onPress={() => void decideMembership()}
                    />
                    <MobileButton
                      label="Cancel"
                      variant="secondary"
                      disabled={approvalBusy}
                      onPress={() => setPendingMembershipDecision(null)}
                    />
                  </View>
                ) : (
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <MobileButton
                      label="Approve"
                      disabled={approvalBusy}
                      onPress={() => setPendingMembershipDecision({ targetType: "membership", targetId: membership.membership_id, displayName: membership.display_name, decision: "approve", version: membership.version })}
                    />
                    <MobileButton
                      label="Reject"
                      variant="secondary"
                      disabled={approvalBusy}
                      onPress={() => setPendingMembershipDecision({ targetType: "membership", targetId: membership.membership_id, displayName: membership.display_name, decision: "reject", version: membership.version })}
                    />
                  </View>
                )}
              </MobileSurface>
            ))}
            {(approvalPage.placement_requests ?? []).map((placement) => (
              <MobileSurface key={placement.request_id}>
                {label(placement.display_name)}
                {label(`Group placement request · ${placement.organization_name}`, true)}
                {pendingMembershipDecision?.targetType === "placement_request" && pendingMembershipDecision.targetId === placement.request_id ? (
                  <View style={{ gap: 8 }}>
                    {label(
                      pendingMembershipDecision.decision === "approve"
                        ? "Confirm this Group placement. The member will be added to this Group and the decision audited."
                        : "Confirm rejection. The member will remain a direct CBO member and the decision will be audited.",
                      true,
                    )}
                    <MobileButton
                      label={pendingMembershipDecision.decision === "approve" ? "Confirm approval" : "Confirm rejection"}
                      loading={approvalBusy}
                      disabled={approvalBusy}
                      onPress={() => void decideMembership()}
                    />
                    <MobileButton
                      label="Cancel"
                      variant="secondary"
                      disabled={approvalBusy}
                      onPress={() => setPendingMembershipDecision(null)}
                    />
                  </View>
                ) : (
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <MobileButton
                      label="Approve"
                      disabled={approvalBusy}
                      onPress={() => setPendingMembershipDecision({ targetType: "placement_request", targetId: placement.request_id, displayName: placement.display_name, decision: "approve", version: placement.version })}
                    />
                    <MobileButton
                      label="Reject"
                      variant="secondary"
                      disabled={approvalBusy}
                      onPress={() => setPendingMembershipDecision({ targetType: "placement_request", targetId: placement.request_id, displayName: placement.display_name, decision: "reject", version: placement.version })}
                    />
                  </View>
                )}
              </MobileSurface>
            ))}
            {approvalPage.next_cursor ? <MobileButton label="Load more requests" variant="secondary" loading={approvalBusy} onPress={() => void loadApprovals(approvalPage.next_cursor ?? undefined)} /> : null}
            {approvalPage.next_placement_request_cursor ? <MobileButton label="Load more Group placement requests" variant="secondary" loading={approvalBusy} onPress={() => void loadApprovals(undefined, approvalPage.next_placement_request_cursor ?? undefined)} /> : null}
          </View>
        ) : approvalPage ? (
          <MobileFeatureState kind="empty" title="No pending requests" description="New membership requests in this assigned organization will appear here." />
        ) : null}
      </>
    );
  if (tab === "Staff")
    return (
      <>
        <MobileSectionTitle title="Staff assignments" />
        {staffFailure ? <MobileFeatureState kind="error" title="Staff could not load" description={staffFailure} onRetry={() => void loadStaff()} /> : null}
        {data.organizations.length ? (
          <View accessibilityRole="tablist" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {data.organizations.map((organization) => (
              <Pressable
                key={organization.id}
                accessibilityRole="tab"
                accessibilityState={{ selected: staffOrganizationId === organization.id }}
                onPress={() => {
                  setStaffOrganizationId(organization.id);
                  setStaffPage(null);
                }}
                style={{ borderRadius: 18, borderWidth: 1, borderColor: staffOrganizationId === organization.id ? theme.colors.primary : theme.colors.border, paddingHorizontal: 12, paddingVertical: 8 }}
              >
                {label(organization.name)}
              </Pressable>
            ))}
          </View>
        ) : null}
        {staffBusy && !staffPage ? <MobileFeatureState kind="loading" title="Loading staff" description="Checking assignments in the selected authorized descendant scope." /> : null}
        {staffPage?.assignments.length ? (
          <View style={{ gap: 12 }}>
            {staffPage.assignments.map((assignment) => (
              <MobileSurface key={assignment.assignment_id}>
                {label(assignment.display_name)}
                {label(assignment.email, true)}
                {label(`${assignment.role.replaceAll("_", " ")} · ${assignment.state}`, true)}
                {label(assignment.organization_name, true)}
                {assignment.expires_at ? label(`Expires ${new Date(assignment.expires_at).toLocaleDateString()}`, true) : null}
                {canRevoke(assignment.role) && assignment.state !== "revoked" && assignment.user_id !== currentUserId ? (
                  <MobileButton label="Revoke assignment" variant="secondary" loading={revokingAssignment === assignment.assignment_id} disabled={revokingAssignment !== null} onPress={() => void revokeAssignment(assignment.assignment_id, assignment.version)} />
                ) : null}
              </MobileSurface>
            ))}
            {staffPage.next_cursor ? <MobileButton label="Load more staff" variant="secondary" loading={staffBusy} onPress={() => void loadStaff(staffPage.next_cursor ?? undefined)} /> : null}
          </View>
        ) : staffPage ? (
          <MobileFeatureState kind="empty" title="No staff assignments" description="No staff assignments are visible in this selected scope." />
        ) : null}
        {canInvite ? <MobileButton label="Invite staff or members" variant="secondary" onPress={onInvite} /> : null}
      </>
    );
  if (tab === "Recovery")
    return (
      <>
        <MobileSectionTitle title="Photo ID recovery review" />
        {recoveryNotice ? <MobileSurface>{label(recoveryNotice)}</MobileSurface> : null}
        {recoveryFailure ? <MobileFeatureState kind="error" title="Recovery review failed" description={recoveryFailure} onRetry={() => void loadRecoveryQueue()} /> : null}
        {data.organizations.length ? (
          <View accessibilityRole="tablist" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {data.organizations.map((organization) => (
              <Pressable
                key={organization.id}
                accessibilityRole="tab"
                accessibilityState={{ selected: recoveryOrganizationId === organization.id }}
                onPress={() => {
                  setRecoveryOrganizationId(organization.id);
                  setRecoveryImage(null);
                  setPendingRecoveryDecision(null);
                }}
                style={{ borderRadius: 18, borderWidth: 1, borderColor: recoveryOrganizationId === organization.id ? theme.colors.primary : theme.colors.border, paddingHorizontal: 12, paddingVertical: 8 }}
              >
                {label(organization.name)}
              </Pressable>
            ))}
          </View>
        ) : null}
        {recoveryBusy && !recoveryQueue ? <MobileFeatureState kind="loading" title="Loading recovery cases" description="Checking cases in the selected authorized scope." /> : null}
        {recoveryQueue?.cases.length ? (
          <View style={{ gap: 12 }}>
            {recoveryQueue.cases.map((item) => (
              <MobileSurface key={item.case_id}>
                {label(`${item.audience === "client" ? "Client" : "Admin"} account recovery`)}
                {label(`Submitted ${new Date(item.submitted_at).toLocaleString()}`, true)}
                {label(`Case ${item.case_id}`, true)}
                <MobileButton label={recoveryImage?.caseId === item.case_id ? "Photo ID opened" : "View photo ID"} variant="secondary" loading={recoveryBusy} onPress={() => void viewRecoveryEvidence(item.case_id)} />
                {recoveryImage?.caseId === item.case_id ? (
                  <>
                    <Image accessibilityLabel="Photo ID submitted for recovery review" source={{ uri: recoveryImage.uri }} resizeMode="contain" style={{ width: "100%", height: 280, backgroundColor: theme.colors.surfaceRaised }} />
                    {pendingRecoveryDecision?.caseId === item.case_id ? (
                      <>
                        {label(`Confirm ${pendingRecoveryDecision.decision === "approved" ? "approval" : "rejection"}. This decision is permanent and sends a setup proof only after approval.`, true)}
                        <MobileButton label={`Confirm ${pendingRecoveryDecision.decision}`} loading={reviewingRecovery === item.case_id} disabled={reviewingRecovery !== null} onPress={() => void decideRecovery()} />
                        <MobileButton label="Cancel" variant="secondary" disabled={reviewingRecovery !== null} onPress={() => setPendingRecoveryDecision(null)} />
                      </>
                    ) : (
                      <View style={{ flexDirection: "row", gap: 10 }}>
                        <View style={{ flex: 1 }}><MobileButton label="Approve" disabled={reviewingRecovery !== null} onPress={() => setPendingRecoveryDecision({ caseId: item.case_id, version: item.version, decision: "approved" })} /></View>
                        <View style={{ flex: 1 }}><MobileButton label="Reject" variant="secondary" disabled={reviewingRecovery !== null} onPress={() => setPendingRecoveryDecision({ caseId: item.case_id, version: item.version, decision: "rejected" })} /></View>
                      </View>
                    )}
                  </>
                ) : null}
              </MobileSurface>
            ))}
          </View>
        ) : recoveryQueue && !recoveryFailure ? (
          <MobileFeatureState kind="empty" title="No cases awaiting review" description="No photo ID recovery cases are waiting in this selected scope." />
        ) : null}
      </>
    );
  return (
    <MobileFeatureState
      kind="unavailable"
      title={`${tab} is not available yet`}
      description="This FastAPI release does not yet provide the scoped people, membership lifecycle, approval, or staff operations required for this view. No changes can be made here."
    />
  );
}

function imageAsDataUri(data: ArrayBuffer, mediaType: string): string {
  const bytes = new Uint8Array(data);
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000)
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  return `data:${mediaType};base64,${globalThis.btoa(binary)}`;
}
