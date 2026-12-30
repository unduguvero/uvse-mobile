import type {
  AdminCommunityResponse,
  ClientCommunityResponse,
  ClientInvitationListResponse,
  ClientInvitationResponse,
  AdminStaffResponse,
  AdminPeopleResponse,
  AdminApprovalsResponse,
  NotificationInboxResponse,
  NotificationReadResponse,
  OrganizationArchiveRequest,
  OrganizationCreateRequest,
  OrganizationUpdateRequest,
  OpenApiOperations,
  ExecutiveOffice,
} from "@undugu/contracts";
import { ChevronLeft, ChevronRight, UserRound } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { Image, View } from "react-native";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert, StateCard } from "@uvse/nativekit/components/feedback";
import {
  SelectField,
  SwitchField,
  type Choice,
} from "@uvse/nativekit/components/inputs";
import { Card, NKText, Surface } from "@uvse/nativekit/components/layouts";
import { Tabs } from "@uvse/nativekit/components/navigation";
import { BottomSheet } from "@uvse/nativekit/components/overlays";
import { PersonCard } from "@uvse/nativekit/components/people";
import { Icon } from "@uvse/nativekit-icons";
import { useNativeKitTheme } from "@uvse/nativekit/providers";
import { ApiError } from "@undugu/api";
import type { MobileBusinessDestination } from "./business-home";
import { getAdminPeoplePlacementNames } from "./community-membership-display";
import { createMobileIdempotencyKey } from "./idempotency";
import { useMobileSession } from "./session";
import { SessionTextField as TextField } from "./session-activity";

type CommunityTab =
  | "My Community"
  | "Members"
  | "Invitations"
  | "Updates"
  | "Foundations"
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
type StaffRoleChangeBody = OpenApiOperations["/api/v1/admin/community/staff/{assignment_id}/role-change"]["post"]["requestBody"];

function officeLabel(office: ExecutiveOffice): string {
  return office.charAt(0).toUpperCase() + office.slice(1);
}

function CommunityButton({
  label,
  loading = false,
  disabled = false,
  onPress,
  variant = "primary",
}: {
  label: string;
  loading?: boolean;
  disabled?: boolean;
  onPress: () => void;
  variant?: "primary" | "secondary";
}) {
  return (
    <Button
      disabled={disabled}
      loading={loading}
      fullWidth
      onPress={onPress}
      variant={variant}
    >
      {label}
    </Button>
  );
}

function CommunityCard({ children }: { children: React.ReactNode }) {
  return (
    <Card variant="outlined" padding="md" style={{ gap: 12 }}>
      {children}
    </Card>
  );
}

function CommunityHeading({ title }: { title: string }) {
  return (
    <NKText accessibilityRole="header" variant="heading">
      {title}
    </NKText>
  );
}

function CommunityState({
  kind,
  title,
  description,
  onRetry,
}: {
  kind: "loading" | "empty" | "error" | "unavailable";
  title: string;
  description: string;
  onRetry?: () => void;
}) {
  if (kind === "unavailable")
    return <InlineAlert tone="info" title={title} message={description} />;
  return (
    <StateCard
      state={kind}
      title={title}
      message={description}
      actionLabel={onRetry ? "Try again" : undefined}
      onAction={onRetry}
    />
  );
}

export function MobileCommunityScreen({
  onNavigate,
}: {
  onNavigate: (screen: MobileBusinessDestination) => void;
}) {
  const session = useMobileSession();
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

  const label = (text: string, muted = false) => (
    <NKText tone={muted ? "muted" : "default"}>{text}</NKText>
  );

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

  const clientTabs: CommunityTab[] = ["My Community", "Members", "Invitations"];
  const adminTabs = (() => {
    if (!data || !("role" in data)) return ["Organizations", "People", "Invitations"];
    switch (data.role) {
      case "platform_admin":
        return [
          "Foundations",
          "Branches",
          "CBOs",
          "Groups",
          "People",
          "Staff",
          "Invitations",
          "Recovery",
        ];
      case "foundation_admin":
        return ["Branches", "CBOs", "Groups", "People", "Staff", "Invitations", "Approvals", "Recovery"];
      case "branch_admin":
        return ["CBOs", "People", "Invitations", "Staff", "Approvals", "Recovery"];
      case "cbo_admin":
        return ["Groups", "Members", "Staff", "Invitations", "Approvals", "Recovery"];
      case "group_leader":
        return ["Members", "Invitations", "Requests", "Group"];
    }
  })();
  const tabs = (isClient ? clientTabs : adminTabs) as string[];
  const availableTabKey = tabs.join("|");

  useEffect(() => {
    if (!tabs.includes(tab) && !(isClient && tab === "Updates") && tabs[0]) setTab(tabs[0] as CommunityTab);
  }, [tab, availableTabKey]);

  if (loading && !data)
    return <CommunityState kind="loading" title="Loading community" description="Checking your current membership or assigned organization scope." />;
  if (error && !data)
    return <CommunityState kind="error" title="Community could not load" description={error} onRetry={() => void load()} />;

  return (
    <View style={{ gap: 16 }}>
      <Tabs
        items={tabs.map((item) => ({ key: item, label: item }))}
        value={isClient && tab === "Updates" ? "My Community" : tab}
        variant="capsule"
        size="sm"
        onChange={(item) => {
          setTab(item as CommunityTab);
          if (isClient && item === "Members") void load();
        }}
      />

      {error ? <CommunityState kind="error" title="Community refresh failed" description={error} onRetry={() => void load(cursor)} /> : null}
      {isClient && data && "cbo" in data ? (
        <ClientCommunityContent
          data={page ?? data}
          tab={tab}
          activeOrganizationId={session.state.kind === "business" ? session.state.session?.organization_id ?? null : null}
          onSwitchWorkspace={() => onNavigate("workspace-switcher")}
          onUpdates={() => setTab("Updates")}
          onMembership={() => setTab("My Community")}
          label={label}
          load={load}
          readInvitations={session.readClientInvitations}
          respondInvitation={session.respondClientInvitation}
          readNotifications={session.readNotifications}
          markNotificationRead={session.markNotificationRead}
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
          changeStaffRole={session.changeAdminStaffRole}
          readPeople={session.readAdminPeople}
          endMembership={session.endAdminMembership}
          suspendMembership={session.suspendAdminMembership}
          reactivateMembership={session.reactivateAdminMembership}
          canManageGroupTransfers={session.state.kind === "business" && session.state.session?.capabilities.includes("memberships.manage") === true}
          createGroupTransfer={session.createAdminGroupTransfer}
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
          loading={loading}
        />
      ) : null}
    </View>
  );
}

function ClientCommunityContent({
  activeOrganizationId,
  data,
  tab,
  label,
  onSwitchWorkspace,
  onUpdates,
  onMembership,
  load,
  readInvitations,
  respondInvitation,
  readNotifications,
  markNotificationRead,
}: {
  activeOrganizationId: string | null;
  data: ClientCommunityResponse;
  tab: CommunityTab;
  label: (text: string, muted?: boolean) => React.ReactNode;
  load: (cursor?: string, search?: string) => Promise<void>;
  onSwitchWorkspace: () => void;
  onUpdates: () => void;
  onMembership: () => void;
  readInvitations: (cursor?: string, limit?: number) => Promise<ClientInvitationListResponse | undefined>;
  respondInvitation: (
    id: string,
    action: "accept" | "decline",
    revision: number,
    key: string,
  ) => Promise<ClientInvitationResponse | undefined>;
  readNotifications: (limit?: number) => Promise<NotificationInboxResponse | undefined>;
  markNotificationRead: (notificationId: string) => Promise<NotificationReadResponse | undefined>;
}) {
  const theme = useNativeKitTheme();
  const [memberSearch, setMemberSearch] = useState("");
  const [invitations, setInvitations] = useState<ClientInvitationListResponse | null>(null);
  const [invitationsLoading, setInvitationsLoading] = useState(false);
  const [invitationError, setInvitationError] = useState<string | null>(null);
  const [respondingId, setRespondingId] = useState<string | null>(null);
  const [invitationNotice, setInvitationNotice] = useState<string | null>(null);
  const [updates, setUpdates] = useState<NotificationInboxResponse["items"]>([]);
  const [updatesLoading, setUpdatesLoading] = useState(false);
  const [updatesError, setUpdatesError] = useState<string | null>(null);
  const [updatingNotificationId, setUpdatingNotificationId] = useState<string | null>(null);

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

  async function loadUpdates() {
    setUpdatesLoading(true);
    setUpdatesError(null);
    try {
      const result = await readNotifications(100);
      setUpdates(result?.items.filter((item) => item.category === "organization") ?? []);
    } catch (failure) {
      setUpdatesError(failure instanceof Error ? failure.message : "Community updates could not load.");
    } finally {
      setUpdatesLoading(false);
    }
  }

  useEffect(() => {
    if (tab === "Updates") void loadUpdates();
  }, [tab]);

  async function markUpdateRead(notificationId: string) {
    setUpdatingNotificationId(notificationId);
    setUpdatesError(null);
    try {
      const result = await markNotificationRead(notificationId);
      if (!result) throw new Error("The update read state could not be confirmed.");
      setUpdates((current) => current.map((item) =>
        item.id === notificationId ? { ...item, read_at: result.read_at } : item,
      ));
    } catch (failure) {
      setUpdatesError(failure instanceof Error ? failure.message : "The update could not be marked as read.");
    } finally {
      setUpdatingNotificationId(null);
    }
  }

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

  if (tab === "My Community") {
    const memberships = [{ organization: data.cbo, office: data.cbo_executive_office }];
    if (data.group) memberships.push({ organization: data.group, office: data.group_executive_office });
    return (
      <>
        <CommunityHeading title="My membership" />
        {memberships.map(({ organization, office }) => {
          const active = organization.id === activeOrganizationId;
          return (
            <Surface key={organization.id} style={{ gap: 10, borderWidth: active ? 2 : 1, borderColor: active ? theme.colors.primary : theme.colors.border }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <NKText variant="subtitle">{organization.name}</NKText>
                  <NKText variant="caption" tone="muted">{organization.kind === "group" ? "My group" : "Community based organization"}</NKText>
                </View>
                <NKText variant="label" style={{ color: theme.colors.primary }}>{office ? `Executive · ${officeLabel(office)}` : "Member"}</NKText>
              </View>
              {organization.public_contact ? (
                <View style={{ gap: 3 }}>
                  {label(organization.public_contact.name ?? "Community contact")}
                  {organization.public_contact.email ? label(organization.public_contact.email, true) : null}
                  {organization.public_contact.phone ? label(organization.public_contact.phone, true) : null}
                </View>
              ) : null}
              <View style={{ borderTopWidth: 1, borderColor: theme.colors.border, paddingTop: 8, alignItems: "flex-end" }}>
                {active ? <NKText variant="label" style={{ color: theme.colors.primary }}>Active workspace</NKText> : (
                  <Button variant="ghost" size="sm" onPress={onSwitchWorkspace}>Switch workspace</Button>
                )}
              </View>
            </Surface>
          );
        })}
        {!data.group ? label("Not currently in a Group", true) : null}
        <Button variant="secondary" onPress={onUpdates}>Community updates</Button>
      </>
    );
  }
  if (tab === "Members")
    return (
      <>
        <CommunityHeading title={data.group ? `${data.group.name} members` : "Group members"} />
        {data.member_directory_state !== "not_in_group" ? (
          <TextField label="Search members" placeholder="Search members by name" value={memberSearch} onChangeText={setMemberSearch} onSubmitEditing={() => void load(undefined, memberSearch.trim() || undefined)} returnKeyType="search" />
        ) : null}
        {data.member_directory_state === "not_in_group" ? (
          <CommunityState kind="empty" title="Not currently in a Group" description="Your CBO membership is active. A Group directory will appear here if you are placed in a Group." />
        ) : data.members.length ? (
          <View style={{ gap: 10 }}>
            {data.members.map((member) => (
              <PersonCard
                key={member.membership_id}
                person={{
                  id: member.membership_id,
                  name: member.display_name,
                  subtitle: "Active Group member",
                  roleLabel: "Member",
                }}
              />
            ))}
            {data.next_cursor ? <CommunityButton label="Load more members" variant="secondary" onPress={() => void load(data.next_cursor ?? undefined, memberSearch.trim() || undefined)} /> : null}
          </View>
        ) : (
          <CommunityState kind="empty" title="No other active members yet" description="Only active members of your own Group appear in this privacy-filtered directory." />
        )}
      </>
    );
  if (tab === "Invitations")
    return (
      <>
        <CommunityHeading title="Invitations" />
        {invitationNotice ? <CommunityCard>{label(invitationNotice)}</CommunityCard> : null}
        {invitationError ? <CommunityState kind="error" title="Invitations could not load" description={invitationError} onRetry={() => void loadInvitations()} /> : null}
        {invitationsLoading && !invitations ? <CommunityState kind="loading" title="Loading invitations" description="Checking invitations addressed to your verified email." /> : null}
        {invitations?.invitations.length ? (
          <View style={{ gap: 12 }}>
            {invitations.invitations.map((invitation) => (
              <CommunityCard key={invitation.id}>
                {label(invitation.organization_name)}
                {label(invitation.organization_kind === "group" ? "Group invitation" : "CBO invitation", true)}
                {label(`Expires ${new Date(invitation.expires_at).toLocaleDateString()}`, true)}
                <View style={{ flexDirection: "row", gap: 10 }}>
                  <View style={{ flex: 1 }}><CommunityButton label="Accept" loading={respondingId === invitation.id} disabled={respondingId !== null} onPress={() => void respond(invitation.id, "accept", invitation.revision)} /></View>
                  <View style={{ flex: 1 }}><CommunityButton label="Decline" variant="secondary" loading={respondingId === invitation.id} disabled={respondingId !== null} onPress={() => void respond(invitation.id, "decline", invitation.revision)} /></View>
                </View>
              </CommunityCard>
            ))}
            {invitations.next_cursor ? <CommunityButton label="Load more invitations" variant="secondary" loading={invitationsLoading} onPress={() => void loadInvitations(invitations.next_cursor ?? undefined)} /> : null}
          </View>
        ) : invitations && !invitationError ? (
          <CommunityState kind="empty" title="No invitations right now" description="Invitations addressed to your verified account will appear here." />
        ) : null}
      </>
    );
  if (tab === "Updates")
    return (
      <>
        <Button variant="ghost" onPress={onMembership}>Back to my community</Button>
        <CommunityHeading title="Community updates" />
        {updatesError ? <CommunityState kind="error" title="Updates could not load" description={updatesError} onRetry={() => void loadUpdates()} /> : null}
        {updatesLoading && !updates.length ? <CommunityState kind="loading" title="Loading updates" description="Checking membership and workspace changes for your account." /> : null}
        {updates.length ? (
          <View style={{ gap: 12 }}>
            {updates.map((item) => (
              <CommunityCard key={item.id}>
                {label(item.title)}
                {label(item.message, true)}
                {label(new Date(item.created_at).toLocaleString(), true)}
                {item.read_at ? label("Read", true) : (
                  <CommunityButton
                    label="Mark update as read"
                    variant="secondary"
                    loading={updatingNotificationId === item.id}
                    disabled={updatingNotificationId !== null}
                    onPress={() => void markUpdateRead(item.id)}
                  />
                )}
              </CommunityCard>
            ))}
          </View>
        ) : !updatesLoading && !updatesError ? (
          <CommunityState kind="empty" title="No community updates yet" description="Membership and workspace changes for your account will appear here." />
        ) : null}
      </>
    );
  return (
    <CommunityState kind="empty" title="No community updates yet" description="Membership and workspace changes for your account will appear here." />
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
  changeStaffRole,
  readPeople,
  endMembership: endMembershipApi,
  suspendMembership,
  reactivateMembership,
  canManageGroupTransfers,
  createGroupTransfer,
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
  loading,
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
  changeStaffRole: (
    assignmentId: string,
    expectedVersion: number,
    organizationId: string,
    role: OpenApiOperations["/api/v1/admin/community/staff/{assignment_id}/role-change"]["post"]["requestBody"]["role"],
    key: string,
  ) => Promise<unknown>;
  readPeople: (
    organizationId: string,
    cursor?: string,
    limit?: number,
    search?: string,
  ) => Promise<AdminPeopleResponse | undefined>;
  endMembership: (
    membershipId: string,
    expectedVersion: number,
    key: string,
  ) => Promise<unknown>;
  suspendMembership: (
    membershipId: string,
    expectedVersion: number,
    key: string,
  ) => Promise<unknown>;
  reactivateMembership: (
    membershipId: string,
    expectedVersion: number,
    key: string,
  ) => Promise<unknown>;
  canManageGroupTransfers: boolean;
  createGroupTransfer: (
    membershipId: string,
    destinationGroupId: string,
    expectedVersion: number,
    key: string,
  ) => Promise<OpenApiOperations["/api/v1/admin/community/people/{membership_id}/group-transfers"]["post"]["responses"]["201"] | undefined>;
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
  loading: boolean;
}) {
  const theme = useNativeKitTheme();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [contactName, setContactName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [contactPublic, setContactPublic] = useState(false);
  const [creation, setCreation] = useState<{ kind: string; parentId: string | null } | null>(null);
  const [creationOpen, setCreationOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editStep, setEditStep] = useState<1 | 2>(1);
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
  const [staffNotice, setStaffNotice] = useState<string | null>(null);
  const [revokingAssignment, setRevokingAssignment] = useState<string | null>(null);
  const [roleChangeDraft, setRoleChangeDraft] = useState<{
    assignment: AdminStaffResponse["assignments"][number];
    organizationId: string | null;
  } | null>(null);
  const [roleChangeBusy, setRoleChangeBusy] = useState(false);
  const [roleChangeFailure, setRoleChangeFailure] = useState<string | null>(null);
  const [peopleOrganizationId, setPeopleOrganizationId] = useState(
    data.scope?.id ?? data.organizations[0]?.id ?? null,
  );
  const [peoplePage, setPeoplePage] = useState<AdminPeopleResponse | null>(null);
  const [peopleBusy, setPeopleBusy] = useState(false);
  const [peopleFailure, setPeopleFailure] = useState<string | null>(null);
  const [selectedPersonId, setSelectedPersonId] = useState<string | null>(null);
  const peopleRequestGeneration = useRef(0);
  const activePeopleOrganization = useRef(peopleOrganizationId);
  const [peopleSearch, setPeopleSearch] = useState("");
  const [peopleAppliedSearch, setPeopleAppliedSearch] = useState("");
  const [endingMembership, setEndingMembership] = useState<string | null>(null);
  const [changingMembershipLifecycle, setChangingMembershipLifecycle] = useState<string | null>(null);
  const [membershipLifecycleFailure, setMembershipLifecycleFailure] = useState<string | null>(null);
  const [membershipLifecycleNotice, setMembershipLifecycleNotice] = useState<string | null>(null);
  const [groupTransferDraft, setGroupTransferDraft] = useState<{
    membership: AdminPeopleResponse["memberships"][number];
    organizationId: string;
    destinationGroupId: string | null;
  } | null>(null);
  const [groupTransferBusy, setGroupTransferBusy] = useState(false);
  const [groupTransferFailure, setGroupTransferFailure] = useState<string | null>(null);
  const [groupTransferNotice, setGroupTransferNotice] = useState<{
    organizationId: string;
    message: string;
  } | null>(null);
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
  const [pendingMembershipLifecycle, setPendingMembershipLifecycle] = useState<{
    membershipId: string;
    version: number;
    action: "suspend" | "reactivate";
  } | null>(null);
  const [approvalPage, setApprovalPage] = useState<AdminApprovalsResponse | null>(null);
  const [approvalBusy, setApprovalBusy] = useState(false);
  const [approvalFailure, setApprovalFailure] = useState<string | null>(null);
  const [approvalNotice, setApprovalNotice] = useState<string | null>(null);
  const [approvalOrganizationId, setApprovalOrganizationId] = useState<string | null>(() =>
    data.scope?.kind === "cbo" || data.scope?.kind === "group"
      ? data.scope.id
      : null,
  );
  const [pendingMembershipDecision, setPendingMembershipDecision] = useState<{
    targetType: "membership" | "placement_request";
    targetId: string;
    displayName: string;
    decision: "approve" | "reject";
    version: number;
  } | null>(null);
  const approvalOrganizationKind =
    data.role === "group_leader" ? "group" : "cbo";
  const approvalOrganizationOptions = [
    ...(data.scope?.kind === approvalOrganizationKind ? [data.scope] : []),
    ...data.organizations.filter(
      (organization) =>
        organization.state === "active" &&
        organization.kind === approvalOrganizationKind,
    ),
  ].filter(
    (organization, index, all) =>
      all.findIndex((candidate) => candidate.id === organization.id) === index,
  );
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
  const peopleOrganization = [
    ...(data.scope ? [data.scope] : []),
    ...data.organizations,
  ].find((item) => item.id === peopleOrganizationId) ?? null;
  const scopedPeoplePage = peoplePage?.organization_id === peopleOrganizationId ? peoplePage : null;
  const selectedPerson = scopedPeoplePage?.memberships.find(
    (membership) => membership.membership_id === selectedPersonId,
  ) ?? null;
  const selectedPersonPlacement = selectedPerson
    ? getAdminPeoplePlacementNames(selectedPerson)
    : null;
  const personActionBusy = selectedPerson !== null && (
    endingMembership === selectedPerson.membership_id ||
    changingMembershipLifecycle === selectedPerson.membership_id ||
    changingExecutive === selectedPerson.membership_id
  );
  const transferDestinationOptions: Choice[] = groupTransferDraft
    ? data.organizations
        .filter((organization) =>
          organization.kind === "group" &&
          organization.state === "active" &&
          organization.parent_id === groupTransferDraft.membership.cbo_id &&
          organization.id !== groupTransferDraft.membership.group_id,
        )
        .map((organization) => ({ value: organization.id, label: organization.name }))
    : [];
  const canManageExecutives =
    (data.role === "cbo_admin" && peopleOrganization?.kind === "cbo") ||
    (data.role === "group_leader" && peopleOrganization?.kind === "group");
  const canTransferSelectedPerson = Boolean(
    selectedPerson &&
    canManageGroupTransfers &&
    data.role !== "group_leader" &&
    peopleOrganization?.kind === "cbo" &&
    peopleOrganization.id === selectedPerson.cbo_id &&
    selectedPerson.state === "active" &&
    selectedPerson.group_id !== null,
  );
  const hasSelectedPersonUpdates = Boolean(
    selectedPerson && (
      (canManageExecutives && selectedPerson.state === "active") ||
      canTransferSelectedPerson ||
      (data.role !== "group_leader" && selectedPerson.state !== "revoked")
    ),
  );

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

  useEffect(() => {
    const scopedIds = approvalOrganizationOptions.map((organization) => organization.id);
    setApprovalOrganizationId((current) =>
      current && scopedIds.includes(current) ? current : scopedIds[0] ?? null,
    );
  }, [data.scope?.id, data.scope?.kind, data.organizations]);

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

  async function loadPeople(cursor?: string, search = peopleAppliedSearch) {
    const organizationId = peopleOrganizationId;
    if (!organizationId || organizationId !== activePeopleOrganization.current) return;
    const ticket = ++peopleRequestGeneration.current;
    setPeopleBusy(true);
    setPeopleFailure(null);
    try {
      const result = await readPeople(organizationId, cursor, 50, search || undefined);
      if (ticket !== peopleRequestGeneration.current || !result || result.organization_id !== organizationId) return;
      setPeoplePage((previous) =>
        cursor && previous
          ? { ...result, memberships: [...previous.memberships, ...result.memberships] }
          : result,
      );
    } catch (error) {
      if (ticket === peopleRequestGeneration.current)
        setPeopleFailure(error instanceof Error ? error.message : "Unable to load scoped people.");
    } finally {
      if (ticket === peopleRequestGeneration.current) setPeopleBusy(false);
    }
  }

  function searchPeople() {
    const search = peopleSearch.trim();
    peopleRequestGeneration.current++;
    setSelectedPersonId(null);
    setPendingMembershipEnd(null);
    setPendingMembershipLifecycle(null);
    setPendingExecutiveChange(null);
    setPeopleAppliedSearch(search);
    setPeoplePage(null);
    void loadPeople(undefined, search);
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

  async function changeMembershipLifecycle(
    membershipId: string,
    version: number,
    action: "suspend" | "reactivate",
  ) {
    setChangingMembershipLifecycle(membershipId);
    setMembershipLifecycleFailure(null);
    setMembershipLifecycleNotice(null);
    try {
      const operation = action === "suspend" ? suspendMembership : reactivateMembership;
      await operation(membershipId, version, createMobileIdempotencyKey());
      setPendingMembershipLifecycle(null);
      setMembershipLifecycleNotice(
        action === "suspend"
          ? "Membership suspended. Access is blocked and current sessions are closed; financial obligations remain in place."
          : "Membership reactivated. The member must sign in again to regain access.",
      );
      await loadPeople();
    } catch (error) {
      setMembershipLifecycleFailure(
        error instanceof Error ? error.message : "Unable to update this membership.",
      );
    } finally {
      setChangingMembershipLifecycle(null);
    }
  }

  async function submitGroupTransfer() {
    if (
      !groupTransferDraft?.destinationGroupId ||
      groupTransferDraft.organizationId !== activePeopleOrganization.current
    ) return;
    const destination = data.organizations.find(
      (organization) => organization.id === groupTransferDraft.destinationGroupId,
    );
    if (!destination) {
      setGroupTransferFailure("Choose an active Group in this member's CBO.");
      return;
    }
    const { membership, organizationId } = groupTransferDraft;
    setGroupTransferBusy(true);
    setGroupTransferFailure(null);
    setGroupTransferNotice(null);
    try {
      const result = await createGroupTransfer(
        membership.membership_id,
        destination.id,
        membership.version,
        createMobileIdempotencyKey(),
      );
      if (!result) throw new Error("The transfer request could not be confirmed. Retry from People.");
      setGroupTransferDraft(null);
      setGroupTransferNotice({
        organizationId,
        message: `Transfer request sent to ${destination.name} for Group Leader review. ${membership.display_name} remains in ${membership.organization_name} until approval.`,
      });
      await loadPeople();
    } catch (error) {
      setGroupTransferFailure(error instanceof Error ? error.message : "The Group transfer request could not be saved.");
    } finally {
      setGroupTransferBusy(false);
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
    activePeopleOrganization.current = peopleOrganizationId;
    if (tab === "People" || tab === "Members") {
      setPeoplePage(null);
      void loadPeople();
    } else {
      peopleRequestGeneration.current++;
      setSelectedPersonId(null);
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

  function canGrant(role: StaffRoleChangeBody["role"]) {
    if (data.role === "platform_admin" || data.role === "foundation_admin") return true;
    if (data.role === "branch_admin") return role === "cbo_admin" || role === "group_leader";
    if (data.role === "cbo_admin") return role === "group_leader";
    return false;
  }

  function roleForOrganizationKind(kind: string): StaffRoleChangeBody["role"] | null {
    switch (kind) {
      case "foundation": return "foundation_admin";
      case "branch": return "branch_admin";
      case "cbo": return "cbo_admin";
      case "group": return "group_leader";
      default: return null;
    }
  }

  function staffRoleChangeOptions(
    assignment: AdminStaffResponse["assignments"][number],
  ): Choice[] {
    const now = Date.now();
    const startsAt = Date.parse(assignment.starts_at);
    const expiresAt = assignment.expires_at === null ? null : Date.parse(assignment.expires_at);
    if (
      assignment.state !== "active" ||
      !Number.isFinite(startsAt) ||
      startsAt > now ||
      (expiresAt !== null && (!Number.isFinite(expiresAt) || expiresAt <= now)) ||
      assignment.user_id === currentUserId ||
      !canRevoke(assignment.role)
    ) return [];
    const organizations = [
      ...(data.scope ? [data.scope] : []),
      ...data.organizations,
    ].filter((organization, index, all) =>
      all.findIndex((candidate) => candidate.id === organization.id) === index,
    );
    return organizations.flatMap((organization) => {
      if (organization.state !== "active") return [];
      const role = roleForOrganizationKind(organization.kind);
      if (!role || !canGrant(role)) return [];
      if (organization.id === assignment.organization_id && role === assignment.role) return [];
      return [{
        value: organization.id,
        label: `${organization.name} · ${role.replaceAll("_", " ")}`,
        description: `${organization.kind.replaceAll("_", " ")} workspace`,
      }];
    });
  }

  function openStaffRoleChange(assignment: AdminStaffResponse["assignments"][number]) {
    const options = staffRoleChangeOptions(assignment);
    if (!options.length) return;
    setRoleChangeFailure(null);
    setRoleChangeDraft({ assignment, organizationId: null });
  }

  async function submitStaffRoleChange() {
    if (!roleChangeDraft?.organizationId) return;
    const destination = [
      ...(data.scope ? [data.scope] : []),
      ...data.organizations,
    ].find((organization) => organization.id === roleChangeDraft.organizationId);
    const role = destination ? roleForOrganizationKind(destination.kind) : null;
    if (!destination || destination.state !== "active" || !role || !canGrant(role)) {
      setRoleChangeFailure("Choose an authorized active workspace for this assignment.");
      return;
    }
    setRoleChangeBusy(true);
    setRoleChangeFailure(null);
    try {
      await changeStaffRole(
        roleChangeDraft.assignment.assignment_id,
        roleChangeDraft.assignment.version,
        destination.id,
        role,
        createMobileIdempotencyKey(),
      );
      const name = roleChangeDraft.assignment.display_name;
      setRoleChangeDraft(null);
      setStaffNotice(`${name}'s assignment was updated.`);
      await loadStaff();
    } catch (error) {
      setRoleChangeFailure(error instanceof Error ? error.message : "Unable to change this assignment.");
    } finally {
      setRoleChangeBusy(false);
    }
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
    if (canEdit(item)) {
      setEditStep(1);
      setEditOpen(true);
    }
  }

  function canEdit(item: (typeof data.organizations)[number]) {
    if (data.role === "platform_admin")
      return (
        item.kind === "foundation" ||
        item.kind === "branch" ||
        item.kind === "cbo" ||
        item.kind === "group"
      );
    if (data.role === "foundation_admin")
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
    if (parentKind === null) return "foundation";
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
    return (
      <CommunityButton
        label={`Add ${kind}`}
        variant="secondary"
        loading={busy}
        onPress={() => {
          setCreation({ kind, parentId });
          setCreationOpen(true);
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
      setCreationOpen(false);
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
      setEditOpen(false);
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

  const isOrganizationTab = [
    "Organizations",
    "Foundations",
    "Branches",
    "CBOs",
    "Groups",
    "Group",
  ].includes(tab);
  if (isOrganizationTab) {
    const kind =
      tab === "Foundations"
        ? "foundation"
        : tab === "Branches"
          ? "branch"
          : tab === "CBOs"
            ? "cbo"
            : tab === "Groups" || tab === "Group"
              ? "group"
              : undefined;
    const rows = data.organizations.filter((organization) => !kind || organization.kind === kind);
    return (
      <>
        <CommunityHeading title={data.scope ? `${data.scope.name} · ${data.role.replaceAll("_", " ")}` : "Platform administration"} />
        {notice ? <CommunityCard>{label(notice)}</CommunityCard> : null}
        {failure ? <CommunityState kind="error" title="Organization action needs attention" description={failure} /> : null}
        <TextField
          label="Search organizations"
          value={search}
          onChangeText={setSearch}
          onSubmitEditing={() => void load(undefined, search)}
          placeholder="Search organizations"
          returnKeyType="search"
        />
        {rows.length ? (
          <View style={{ gap: 12 }}>
            {rows.map((organization) => (
              <View key={organization.id} style={{ gap: 12 }}>
                <Card
                  variant="interactive"
                  padding="md"
                  onPress={() => setOrganization(organization)}
                >
                  {label(organization.name)}
                  {label(`${organization.kind.replaceAll("_", " ")} · ${organization.state}`, true)}
                </Card>
                {childButton(organization.id, organization.kind)}
              </View>
            ))}
          </View>
        ) : <CommunityState kind="empty" title="No organizations in this scope" description="No active descendant organizations are available to this assignment." />}
        {(!data.scope || !rows.some((item) => item.id === data.scope?.id))
          ? childButton(data.scope?.id ?? null, data.scope?.kind ?? null)
          : null}
        {canInvite ? <CommunityButton label="Manage invitations" variant="secondary" onPress={onInvite} /> : null}
        {data.next_cursor ? <CommunityButton label="Load more organizations" variant="secondary" onPress={() => void load(data.next_cursor ?? undefined, search || undefined)} /> : null}
        <BottomSheet
          visible={creationOpen}
          title={creation ? `Add ${creation.kind}` : "Add organization"}
          onClose={() => {
            if (busy) return;
            setCreation(null);
            setCreationOpen(false);
          }}
          size="half"
          dismissible={!busy}
          footer={(
            <Button
              fullWidth
              loading={busy}
              disabled={busy || !createName.trim()}
              onPress={() => void createChild()}
            >Save organization</Button>
          )}
        >
          <View style={{ gap: 12 }}>
            {failure ? <InlineAlert tone="danger" message={failure} /> : null}
            <TextField label="Organization name" value={createName} onChangeText={setCreateName} placeholder={`${creation?.kind ?? "Organization"} name`} editable={!busy} />
          </View>
        </BottomSheet>
        <BottomSheet
          visible={editOpen}
          title={selected ? `Edit ${selected.kind}` : "Edit organization"}
          onClose={() => {
            if (busy) return;
            setEditOpen(false);
            setEditStep(1);
          }}
          size="large"
          dismissible={!busy}
          footer={(
            <View style={{ flexDirection: "row", gap: 8 }}>
              {editStep === 2 ? (
                <View style={{ flex: 1 }}>
                  <Button fullWidth variant="secondary" disabled={busy} leading={<Icon component={ChevronLeft} color={theme.colors.primary} size={16} />} onPress={() => setEditStep(1)}>Back</Button>
                </View>
              ) : null}
              <View style={{ flex: 2 }}>
                <Button
                  fullWidth
                  loading={busy}
                  disabled={busy || (editStep === 1 && !name.trim())}
                  trailing={editStep === 1 ? <Icon component={ChevronRight} color={theme.colors.onPrimary} size={16} /> : undefined}
                  onPress={() => {
                    if (editStep === 1) setEditStep(2);
                    else void saveOrganization();
                  }}
                >{editStep === 1 ? "Next" : "Save changes"}</Button>
              </View>
            </View>
          )}
        >
          <View style={{ gap: 12 }}>
            <NKText variant="caption" tone="muted">{`Step ${editStep} of 2 · ${editStep === 1 ? "Organization" : "Contact details"}`}</NKText>
            {failure ? <InlineAlert tone="danger" message={failure} /> : null}
            {editStep === 1 ? (
              <>
                <TextField label="Organization name" value={name} onChangeText={setName} placeholder="Organization name" editable={!busy} />
                <TextField label="Contact name" value={contactName} onChangeText={setContactName} placeholder="Contact name" editable={!busy} />
              </>
            ) : (
              <>
                <TextField label="Contact email" value={contactEmail} onChangeText={setContactEmail} placeholder="Contact email" autoCapitalize="none" keyboardType="email-address" editable={!busy} />
                <TextField label="Contact phone" value={contactPhone} onChangeText={setContactPhone} placeholder="Contact phone" keyboardType="phone-pad" editable={!busy} />
                <SwitchField
                  label="Show contact details to members"
                  description="Members can see the contact details on their Community screen."
                  value={contactPublic}
                  onValueChange={setContactPublic}
                  disabled={busy}
                />
                {selected && canArchive(selected) ? (
                  <Button variant="secondary" loading={busy} disabled={busy} onPress={() => void archiveSelected()}>Archive organization</Button>
                ) : null}
              </>
            )}
          </View>
        </BottomSheet>
      </>
    );
  }
  if (tab === "Invitations" && canInvite)
    return <CommunityButton label="Open invitation management" variant="secondary" onPress={onInvite} />;
  if (tab === "People" || tab === "Members")
    return (
      <>
        <CommunityHeading title={tab === "Members" ? "Group members" : "People and memberships"} />
        {peopleFailure ? <CommunityState kind="error" title="People could not load" description={peopleFailure} onRetry={() => void loadPeople()} /> : null}
        {membershipLifecycleFailure ? <CommunityState kind="error" title="Membership access could not change" description={membershipLifecycleFailure} /> : null}
        {membershipLifecycleNotice ? <CommunityCard>{label(membershipLifecycleNotice)}</CommunityCard> : null}
        {groupTransferNotice?.organizationId === peopleOrganizationId ? (
          <CommunityCard>{label(groupTransferNotice.message)}</CommunityCard>
        ) : null}
        {executiveNotice ? <CommunityCard>{label(executiveNotice)}</CommunityCard> : null}
        {executiveFailure ? <CommunityState kind="error" title="Executive update failed" description={executiveFailure} /> : null}
        {data.organizations.length ? (
          <Tabs
            items={data.organizations.map((organization) => ({
              key: organization.id,
              label: organization.name,
            }))}
            value={peopleOrganizationId ?? ""}
            variant="capsule"
            size="sm"
            onChange={(organizationId) => {
              if (organizationId === peopleOrganizationId) return;
              activePeopleOrganization.current = organizationId;
              peopleRequestGeneration.current++;
              setSelectedPersonId(null);
              setPendingMembershipEnd(null);
              setPendingMembershipLifecycle(null);
              setPendingExecutiveChange(null);
              setPeopleOrganizationId(organizationId);
              setPeoplePage(null);
            }}
          />
        ) : null}
        <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
          <View style={{ flex: 1 }}>
            <TextField
              label="Search people"
              placeholder="Member name"
              value={peopleSearch}
              onChangeText={setPeopleSearch}
              autoCapitalize="words"
              autoCorrect={false}
              returnKeyType="search"
              onSubmitEditing={searchPeople}
              editable={!peopleBusy}
            />
          </View>
          <Button
            variant="secondary"
            loading={peopleBusy}
            disabled={peopleBusy}
            style={{ alignSelf: "stretch" }}
            onPress={searchPeople}
          >
            Search
          </Button>
        </View>
        {peopleBusy && !scopedPeoplePage ? <CommunityState kind="loading" title="Loading people" description="Reading membership records in the selected authorized organization scope." /> : null}
        {scopedPeoplePage?.memberships.length ? (
          <View style={{ gap: 12 }}>
            {scopedPeoplePage.memberships.map((membership) => (
              <Card
                key={membership.membership_id}
                variant="interactive"
                padding="md"
                accessibilityRole="button"
                accessibilityLabel={`Open details for ${membership.display_name}`}
                accessibilityHint={`${membership.executive_office ? `Executive, ${officeLabel(membership.executive_office)}` : "Member"}; ${membership.state} membership in ${membership.organization_name}. View details and available updates.`}
                testID={`admin-person-row-${membership.membership_id}`}
                onPress={() => {
                  setPendingMembershipEnd(null);
                  setPendingMembershipLifecycle(null);
                  setPendingExecutiveChange(null);
                  setPeopleFailure(null);
                  setMembershipLifecycleFailure(null);
                  setMembershipLifecycleNotice(null);
                  setExecutiveFailure(null);
                  setExecutiveNotice(null);
                  setSelectedPersonId(membership.membership_id);
                }}
                style={{ gap: 12 }}
              >
                <View style={{ alignSelf: "flex-start", borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, backgroundColor: theme.colors.inset }}>
                  <NKText variant="label" style={{ color: theme.colors.primary }}>
                    {membership.executive_office
                      ? `Executive · ${officeLabel(membership.executive_office)}`
                      : "Member"}
                  </NKText>
                </View>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                  <View style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: theme.colors.inset }}>
                    <Icon component={UserRound} color={theme.colors.primary} size={20} />
                  </View>
                  <View style={{ flex: 1, gap: 4 }}>
                    <NKText variant="label">{membership.display_name}</NKText>
                    <NKText tone="muted">{`${membership.state} · ${membership.organization_name}`}</NKText>
                  </View>
                  <Icon component={ChevronRight} color={theme.colors.muted} size={18} />
                </View>
              </Card>
            ))}
            {scopedPeoplePage.next_cursor ? <CommunityButton label="Load more people" variant="secondary" loading={peopleBusy} onPress={() => void loadPeople(scopedPeoplePage.next_cursor ?? undefined)} /> : null}
          </View>
        ) : scopedPeoplePage ? (
          <CommunityState
            kind="empty"
            title={peopleAppliedSearch ? "No matching people" : "No people in this scope"}
            description={peopleAppliedSearch
              ? "No member names match this search in the selected organization."
              : "No membership records are visible in this selected organization."}
          />
        ) : null}
        <BottomSheet
          visible={selectedPerson !== null && (tab === "People" || tab === "Members")}
          title="Membership details"
          onClose={() => {
            if (personActionBusy) return;
            setSelectedPersonId(null);
            setPendingMembershipEnd(null);
            setPendingMembershipLifecycle(null);
            setPendingExecutiveChange(null);
          }}
          size="large"
          dismissible={!personActionBusy}
        >
          {selectedPerson ? (
            <View style={{ gap: 16 }}>
              <View style={{ gap: 4 }}>
                <NKText variant="heading">{selectedPerson.display_name}</NKText>
                <View style={{ alignSelf: "flex-start", borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, backgroundColor: theme.colors.inset }}>
                  <NKText variant="label" style={{ color: theme.colors.primary }}>
                    {selectedPerson.executive_office
                      ? `Executive · ${officeLabel(selectedPerson.executive_office)}`
                      : "Member"}
                  </NKText>
                </View>
                <CommunityHeading title="Membership details" />
              </View>
              {peopleFailure ? <CommunityState kind="error" title="Membership update failed" description={peopleFailure} /> : null}
              {membershipLifecycleFailure ? <CommunityState kind="error" title="Membership access could not change" description={membershipLifecycleFailure} /> : null}
              {membershipLifecycleNotice ? <CommunityCard>{label(membershipLifecycleNotice)}</CommunityCard> : null}
              {executiveNotice ? <CommunityCard>{label(executiveNotice)}</CommunityCard> : null}
              {executiveFailure ? <CommunityState kind="error" title="Executive update failed" description={executiveFailure} /> : null}
              <CommunityCard>
                <View style={{ gap: 12 }}>
                  <View style={{ gap: 4 }}>
                    <NKText variant="caption" tone="muted">Membership ID</NKText>
                    <NKText>{selectedPerson.membership_id}</NKText>
                  </View>
                  <View style={{ gap: 4 }}>
                    <NKText variant="caption" tone="muted">Status</NKText>
                    <NKText>{selectedPerson.state}</NKText>
                  </View>
                  <View style={{ gap: 4 }}>
                    <NKText variant="caption" tone="muted">CBO</NKText>
                    <NKText>{selectedPersonPlacement?.cboName ?? "CBO name unavailable"}</NKText>
                  </View>
                  <View style={{ gap: 4 }}>
                    <NKText variant="caption" tone="muted">Group</NKText>
                    <NKText>{selectedPersonPlacement?.groupName ?? "No Group placement"}</NKText>
                  </View>
                  <View style={{ gap: 4 }}>
                    <NKText variant="caption" tone="muted">Member since</NKText>
                    <NKText>{selectedPerson.starts_at ? new Date(selectedPerson.starts_at).toLocaleDateString() : "Not recorded"}</NKText>
                  </View>
                  <View style={{ gap: 4 }}>
                    <NKText variant="caption" tone="muted">Membership expiry</NKText>
                    <NKText>{selectedPerson.expires_at ? new Date(selectedPerson.expires_at).toLocaleDateString() : "No expiry recorded"}</NKText>
                  </View>
                  <View style={{ gap: 4 }}>
                    <NKText variant="caption" tone="muted">Executive office</NKText>
                    <NKText>{selectedPerson.executive_office ? officeLabel(selectedPerson.executive_office) : "Ordinary member"}</NKText>
                  </View>
                </View>
              </CommunityCard>
              {hasSelectedPersonUpdates ? (
                <CommunityHeading title="Available updates" />
              ) : (
                <NKText tone="muted">No updates are available for this membership in your current role.</NKText>
              )}
              {canManageExecutives && selectedPerson.state === "active" ? (
                  <View style={{ gap: 8 }}>
                    <NKText tone="muted">
                      {selectedPerson.executive_office ? "Change executive office" : "Assign an executive office"}
                    </NKText>
                    {EXECUTIVE_OFFICES.filter((office) => office !== selectedPerson.executive_office).map((office) => (
                      <CommunityButton
                        key={office}
                        label={`${selectedPerson.executive_office ? "Make" : "Appoint"} ${officeLabel(office)}`}
                        variant="secondary"
                        loading={changingExecutive === selectedPerson.membership_id}
                        disabled={changingExecutive !== null}
                        onPress={() => setPendingExecutiveChange({
                          membershipId: selectedPerson.membership_id,
                          appointmentId: selectedPerson.executive_appointment_id,
                          office,
                          version: selectedPerson.executive_version,
                        })}
                      />
                    ))}
                    {selectedPerson.executive_appointment_id && selectedPerson.executive_version ? (
                      <CommunityButton
                        label="Demote to ordinary member"
                        variant="secondary"
                        loading={changingExecutive === selectedPerson.membership_id}
                        disabled={changingExecutive !== null}
                        onPress={() => setPendingExecutiveChange({
                          membershipId: selectedPerson.membership_id,
                          appointmentId: selectedPerson.executive_appointment_id,
                          office: null,
                          version: selectedPerson.executive_version,
                        })}
                      />
                    ) : null}
                    {pendingExecutiveChange?.membershipId === selectedPerson.membership_id ? (
                      <View style={{ gap: 8 }}>
                        {label(
                          pendingExecutiveChange.office
                            ? `Confirm appointing this member as ${officeLabel(pendingExecutiveChange.office)}.`
                            : "Confirm demotion to ordinary member. The membership stays active.",
                          true,
                        )}
                        <CommunityButton
                          label={pendingExecutiveChange.office ? "Confirm appointment" : "Confirm demotion"}
                          loading={changingExecutive === selectedPerson.membership_id}
                          disabled={changingExecutive !== null}
                          onPress={() => void confirmExecutiveChange()}
                        />
                        <CommunityButton
                          label="Cancel"
                          variant="secondary"
                          disabled={changingExecutive !== null}
                          onPress={() => setPendingExecutiveChange(null)}
                        />
                      </View>
                    ) : null}
                  </View>
                ) : null}
                {canTransferSelectedPerson ? (
                  <CommunityButton
                    label="Transfer to another Group"
                    variant="secondary"
                    disabled={groupTransferBusy}
                    onPress={() => {
                      setGroupTransferFailure(null);
                      setSelectedPersonId(null);
                      setGroupTransferDraft({
                        membership: selectedPerson,
                        organizationId: selectedPerson.cbo_id,
                        destinationGroupId: null,
                      });
                    }}
                  />
                ) : null}
                {data.role !== "group_leader" && selectedPerson.state === "active" ? (
                  <CommunityButton
                    label="Suspend membership"
                    variant="secondary"
                    loading={changingMembershipLifecycle === selectedPerson.membership_id}
                    disabled={changingMembershipLifecycle !== null || endingMembership !== null}
                    onPress={() => {
                      setPendingMembershipEnd(null);
                      setPendingMembershipLifecycle({
                        membershipId: selectedPerson.membership_id,
                        version: selectedPerson.version,
                        action: "suspend",
                      });
                    }}
                  />
                ) : null}
                {data.role !== "group_leader" && selectedPerson.state === "suspended" ? (
                  <CommunityButton
                    label="Reactivate membership"
                    variant="secondary"
                    loading={changingMembershipLifecycle === selectedPerson.membership_id}
                    disabled={changingMembershipLifecycle !== null || endingMembership !== null}
                    onPress={() => {
                      setPendingMembershipEnd(null);
                      setPendingMembershipLifecycle({
                        membershipId: selectedPerson.membership_id,
                        version: selectedPerson.version,
                        action: "reactivate",
                      });
                    }}
                  />
                ) : null}
                {data.role !== "group_leader" && selectedPerson.state !== "revoked" ? (
                  <CommunityButton
                    label="End membership"
                    variant="secondary"
                    loading={endingMembership === selectedPerson.membership_id}
                    disabled={endingMembership !== null || changingMembershipLifecycle !== null}
                    onPress={() => {
                      setPendingMembershipLifecycle(null);
                      setPendingMembershipEnd({ membershipId: selectedPerson.membership_id, version: selectedPerson.version });
                    }}
                  />
                ) : null}
                {pendingMembershipLifecycle?.membershipId === selectedPerson.membership_id ? (
                  <View style={{ gap: 8 }}>
                    {label(
                      pendingMembershipLifecycle.action === "suspend"
                        ? "This blocks membership access and closes current sessions. Financial obligations and schedules stay in place."
                        : "This restores membership access. The member must sign in again; old sessions stay closed.",
                      true,
                    )}
                    <CommunityButton
                      label={pendingMembershipLifecycle.action === "suspend" ? "Confirm suspension" : "Confirm reactivation"}
                      loading={changingMembershipLifecycle === selectedPerson.membership_id}
                      disabled={changingMembershipLifecycle !== null}
                      onPress={() => void changeMembershipLifecycle(
                        selectedPerson.membership_id,
                        pendingMembershipLifecycle.version,
                        pendingMembershipLifecycle.action,
                      )}
                    />
                    <CommunityButton
                      label="Cancel"
                      variant="secondary"
                      disabled={changingMembershipLifecycle !== null}
                      onPress={() => setPendingMembershipLifecycle(null)}
                    />
                  </View>
                ) : null}
                {pendingMembershipEnd?.membershipId === selectedPerson.membership_id ? (
                  <View style={{ gap: 8 }}>
                    {label("This ends the current CBO membership and removes any Group placement.", true)}
                    <CommunityButton
                      label="Confirm end membership"
                      loading={endingMembership === selectedPerson.membership_id}
                      disabled={endingMembership !== null}
                      onPress={() => void endMembership(selectedPerson.membership_id, pendingMembershipEnd.version)}
                    />
                    <CommunityButton
                      label="Cancel"
                      variant="secondary"
                      disabled={endingMembership !== null}
                      onPress={() => setPendingMembershipEnd(null)}
                    />
                  </View>
                ) : null}
            </View>
          ) : null}
        </BottomSheet>
        <BottomSheet
          visible={groupTransferDraft !== null}
          title="Transfer member to another Group"
          onClose={() => {
            if (groupTransferBusy) return;
            setGroupTransferDraft(null);
            setGroupTransferFailure(null);
          }}
          size="half"
          dismissible={!groupTransferBusy}
          footer={(
            <View style={{ flexDirection: "row", gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Button
                  fullWidth
                  variant="secondary"
                  disabled={groupTransferBusy}
                  onPress={() => {
                    setGroupTransferDraft(null);
                    setGroupTransferFailure(null);
                  }}
                >Cancel</Button>
              </View>
              <View style={{ flex: 2 }}>
                <Button
                  fullWidth
                  loading={groupTransferBusy}
                  disabled={groupTransferBusy || !groupTransferDraft?.destinationGroupId}
                  onPress={() => void submitGroupTransfer()}
                >Request transfer</Button>
              </View>
            </View>
          )}
        >
          <View style={{ gap: 12 }}>
            {groupTransferFailure ? <InlineAlert tone="danger" message={groupTransferFailure} /> : null}
            {groupTransferDraft ? (
              <>
                <NKText variant="body">
                  {`${groupTransferDraft.membership.display_name} · ${groupTransferDraft.membership.organization_name}`}
                </NKText>
                <SelectField
                  label="Destination Group"
                  options={transferDestinationOptions}
                  value={groupTransferDraft.destinationGroupId}
                  placeholder="Select a Group in this CBO"
                  onChange={(destinationGroupId) => setGroupTransferDraft((current) =>
                    current ? { ...current, destinationGroupId } : current,
                  )}
                  searchable={false}
                  disabled={groupTransferBusy || transferDestinationOptions.length === 0}
                />
                {transferDestinationOptions.length === 0 ? (
                  <InlineAlert tone="info" message="No other active Groups in this CBO are available for transfer." />
                ) : (
                  <InlineAlert tone="info" message="The destination Group Leader must approve. Transfers pause while the member holds a source Group office or an open contribution or MGR commitment." />
                )}
              </>
            ) : null}
          </View>
        </BottomSheet>
      </>
    );
  if (tab === "Approvals" || tab === "Requests")
    return (
      <>
        <CommunityHeading title={tab === "Requests" ? "Group placement requests" : "Membership approvals"} />
        {data.role === "foundation_admin" || data.role === "branch_admin" ? (
          <View style={{ gap: 8 }}>
            {label("Choose an assigned CBO to review pending admissions.", true)}
            {approvalOrganizationOptions.map((organization) => (
              <CommunityButton
                key={organization.id}
                label={`${organization.name} · ${organization.kind}`}
                variant={organization.id === approvalOrganizationId ? "primary" : "secondary"}
                disabled={approvalBusy}
                onPress={() => {
                  setApprovalOrganizationId(organization.id);
                  setApprovalPage(null);
                  setApprovalFailure(null);
                  setApprovalNotice(null);
                }}
              />
            ))}
            {data.next_cursor ? (
              <CommunityButton
                label="Load more approval scopes"
                variant="secondary"
                loading={loading}
                disabled={loading}
                onPress={() => void load(data.next_cursor ?? undefined)}
              />
            ) : null}
            {!approvalOrganizationOptions.length && !data.next_cursor ? (
              <CommunityState
                kind="empty"
                title="No approval scopes available"
                description="Pending admissions become available when an active CBO is assigned below your scope."
              />
            ) : null}
          </View>
        ) : null}
        {!approvalOrganizationId && data.role !== "foundation_admin" && data.role !== "branch_admin" ? (
          <CommunityState
            kind="empty"
            title="No approval scope available"
            description="This session has no active CBO or Group approval scope."
          />
        ) : null}
        {approvalNotice ? <CommunityCard>{label(approvalNotice)}</CommunityCard> : null}
        {approvalFailure ? <CommunityState kind="error" title="Approvals could not load" description={approvalFailure} onRetry={() => void loadApprovals()} /> : null}
        {approvalBusy && !approvalPage ? <CommunityState kind="loading" title="Loading requests" description="Checking pending memberships in this assigned scope." /> : null}
        {approvalPage?.memberships.length || approvalPage?.placement_requests?.length ? (
          <View style={{ gap: 12 }}>
            {approvalPage.memberships.map((membership) => (
              <CommunityCard key={membership.membership_id}>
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
                    <CommunityButton
                      label={pendingMembershipDecision.decision === "approve" ? "Confirm approval" : "Confirm rejection"}
                      loading={approvalBusy}
                      disabled={approvalBusy}
                      onPress={() => void decideMembership()}
                    />
                    <CommunityButton
                      label="Cancel"
                      variant="secondary"
                      disabled={approvalBusy}
                      onPress={() => setPendingMembershipDecision(null)}
                    />
                  </View>
                ) : (
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <CommunityButton
                      label="Approve"
                      disabled={approvalBusy}
                      onPress={() => setPendingMembershipDecision({ targetType: "membership", targetId: membership.membership_id, displayName: membership.display_name, decision: "approve", version: membership.version })}
                    />
                    <CommunityButton
                      label="Reject"
                      variant="secondary"
                      disabled={approvalBusy}
                      onPress={() => setPendingMembershipDecision({ targetType: "membership", targetId: membership.membership_id, displayName: membership.display_name, decision: "reject", version: membership.version })}
                    />
                  </View>
                )}
              </CommunityCard>
            ))}
            {(approvalPage.placement_requests ?? []).map((placement) => (
              <CommunityCard key={placement.request_id}>
                {label(placement.display_name)}
                {label(
                  placement.source_group_id
                    ? `Group transfer · ${placement.source_group_name ?? "Current Group"} → ${placement.organization_name}`
                    : `Group placement request · ${placement.organization_name}`,
                  true,
                )}
                {pendingMembershipDecision?.targetType === "placement_request" && pendingMembershipDecision.targetId === placement.request_id ? (
                  <View style={{ gap: 8 }}>
                    {label(
                      pendingMembershipDecision.decision === "approve"
                        ? placement.source_group_id
                          ? "Confirm this transfer. The member will move from the source Group after approval, and the decision will be audited."
                          : "Confirm this Group placement. The member will be added to this Group and the decision audited."
                        : placement.source_group_id
                          ? "Confirm rejection. The member will remain in the source Group and the decision will be audited."
                          : "Confirm rejection. The member will remain a direct CBO member and the decision will be audited.",
                      true,
                    )}
                    <CommunityButton
                      label={pendingMembershipDecision.decision === "approve" ? "Confirm approval" : "Confirm rejection"}
                      loading={approvalBusy}
                      disabled={approvalBusy}
                      onPress={() => void decideMembership()}
                    />
                    <CommunityButton
                      label="Cancel"
                      variant="secondary"
                      disabled={approvalBusy}
                      onPress={() => setPendingMembershipDecision(null)}
                    />
                  </View>
                ) : (
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    <CommunityButton
                      label="Approve"
                      disabled={approvalBusy}
                      onPress={() => setPendingMembershipDecision({ targetType: "placement_request", targetId: placement.request_id, displayName: placement.display_name, decision: "approve", version: placement.version })}
                    />
                    <CommunityButton
                      label="Reject"
                      variant="secondary"
                      disabled={approvalBusy}
                      onPress={() => setPendingMembershipDecision({ targetType: "placement_request", targetId: placement.request_id, displayName: placement.display_name, decision: "reject", version: placement.version })}
                    />
                  </View>
                )}
              </CommunityCard>
            ))}
            {approvalPage.next_cursor ? <CommunityButton label="Load more requests" variant="secondary" loading={approvalBusy} onPress={() => void loadApprovals(approvalPage.next_cursor ?? undefined)} /> : null}
            {approvalPage.next_placement_request_cursor ? <CommunityButton label="Load more Group placement requests" variant="secondary" loading={approvalBusy} onPress={() => void loadApprovals(undefined, approvalPage.next_placement_request_cursor ?? undefined)} /> : null}
          </View>
        ) : approvalPage ? (
          <CommunityState kind="empty" title="No pending requests" description="New membership requests in this assigned organization will appear here." />
        ) : null}
      </>
    );
  if (tab === "Staff")
    return (
      <>
        <CommunityHeading title="Staff assignments" />
        {staffFailure ? <CommunityState kind="error" title="Staff could not load" description={staffFailure} onRetry={() => void loadStaff()} /> : null}
        {staffNotice ? <CommunityCard>{label(staffNotice)}</CommunityCard> : null}
        {data.organizations.length ? (
          <Tabs
            items={data.organizations.map((organization) => ({
              key: organization.id,
              label: organization.name,
            }))}
            value={staffOrganizationId ?? ""}
            variant="capsule"
            size="sm"
            onChange={(organizationId) => {
              setStaffOrganizationId(organizationId);
              setStaffPage(null);
            }}
          />
        ) : null}
        {staffBusy && !staffPage ? <CommunityState kind="loading" title="Loading staff" description="Checking assignments in the selected authorized descendant scope." /> : null}
        {staffPage?.assignments.length ? (
          <View style={{ gap: 12 }}>
            {staffPage.assignments.map((assignment) => (
              <CommunityCard key={assignment.assignment_id}>
                {label(assignment.display_name)}
                {label(assignment.email, true)}
                {label(`${assignment.role.replaceAll("_", " ")} · ${assignment.state}`, true)}
                {label(assignment.organization_name, true)}
                {assignment.expires_at ? label(`Expires ${new Date(assignment.expires_at).toLocaleDateString()}`, true) : null}
                {canRevoke(assignment.role) && assignment.state !== "revoked" && assignment.user_id !== currentUserId ? (
                  <CommunityButton label="Revoke assignment" variant="secondary" loading={revokingAssignment === assignment.assignment_id} disabled={revokingAssignment !== null} onPress={() => void revokeAssignment(assignment.assignment_id, assignment.version)} />
                ) : null}
                {staffRoleChangeOptions(assignment).length ? (
                  <CommunityButton
                    label="Change role or workspace"
                    variant="secondary"
                    disabled={roleChangeBusy || revokingAssignment !== null}
                    onPress={() => openStaffRoleChange(assignment)}
                  />
                ) : null}
              </CommunityCard>
            ))}
            {staffPage.next_cursor ? <CommunityButton label="Load more staff" variant="secondary" loading={staffBusy} onPress={() => void loadStaff(staffPage.next_cursor ?? undefined)} /> : null}
          </View>
        ) : staffPage ? (
          <CommunityState kind="empty" title="No staff assignments" description="No staff assignments are visible in this selected scope." />
        ) : null}
        {canInvite ? <CommunityButton label="Invite staff or members" variant="secondary" onPress={onInvite} /> : null}
        <BottomSheet
          visible={roleChangeDraft !== null}
          title="Change assignment"
          onClose={() => {
            if (roleChangeBusy) return;
            setRoleChangeDraft(null);
            setRoleChangeFailure(null);
          }}
          size="half"
          dismissible={!roleChangeBusy}
          footer={(
            <View style={{ flexDirection: "row", gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Button
                  fullWidth
                  variant="secondary"
                  disabled={roleChangeBusy}
                  onPress={() => setRoleChangeDraft(null)}
                >Cancel</Button>
              </View>
              <View style={{ flex: 2 }}>
                <Button
                  fullWidth
                  loading={roleChangeBusy}
                  disabled={roleChangeBusy || !roleChangeDraft?.organizationId}
                  onPress={() => void submitStaffRoleChange()}
                >Save assignment</Button>
              </View>
            </View>
          )}
        >
          <View style={{ gap: 12 }}>
            {roleChangeFailure ? <InlineAlert tone="danger" message={roleChangeFailure} /> : null}
            {roleChangeDraft ? (
              <>
                <NKText variant="body">{roleChangeDraft.assignment.display_name}</NKText>
                <NKText variant="caption" tone="muted">
                  The workspace determines the assigned Admin role. This change takes effect immediately.
                </NKText>
                <SelectField
                  label="Workspace and role"
                  options={staffRoleChangeOptions(roleChangeDraft.assignment)}
                  value={roleChangeDraft.organizationId}
                  placeholder="Select a workspace and role"
                  onChange={(organizationId) => setRoleChangeDraft((current) =>
                    current ? { ...current, organizationId } : current,
                  )}
                  searchable={false}
                  disabled={roleChangeBusy}
                />
              </>
            ) : null}
          </View>
        </BottomSheet>
      </>
    );
  if (tab === "Recovery")
    return (
      <>
        <CommunityHeading title="Photo ID recovery review" />
        {recoveryNotice ? <CommunityCard>{label(recoveryNotice)}</CommunityCard> : null}
        {recoveryFailure ? <CommunityState kind="error" title="Recovery review failed" description={recoveryFailure} onRetry={() => void loadRecoveryQueue()} /> : null}
        {data.organizations.length ? (
          <Tabs
            items={data.organizations.map((organization) => ({
              key: organization.id,
              label: organization.name,
            }))}
            value={recoveryOrganizationId ?? ""}
            variant="capsule"
            size="sm"
            onChange={(organizationId) => {
              setRecoveryOrganizationId(organizationId);
              setRecoveryImage(null);
              setPendingRecoveryDecision(null);
            }}
          />
        ) : null}
        {recoveryBusy && !recoveryQueue ? <CommunityState kind="loading" title="Loading recovery cases" description="Checking cases in the selected authorized scope." /> : null}
        {recoveryQueue?.cases.length ? (
          <View style={{ gap: 12 }}>
            {recoveryQueue.cases.map((item) => (
              <CommunityCard key={item.case_id}>
                {label(`${item.audience === "client" ? "Client" : "Admin"} account recovery`)}
                {label(`Submitted ${new Date(item.submitted_at).toLocaleString()}`, true)}
                {label(`Case ${item.case_id}`, true)}
                <CommunityButton label={recoveryImage?.caseId === item.case_id ? "Photo ID opened" : "View photo ID"} variant="secondary" loading={recoveryBusy} onPress={() => void viewRecoveryEvidence(item.case_id)} />
                {recoveryImage?.caseId === item.case_id ? (
                  <>
                    <Image accessibilityLabel="Photo ID submitted for recovery review" source={{ uri: recoveryImage.uri }} resizeMode="contain" style={{ width: "100%", height: 280 }} />
                    {pendingRecoveryDecision?.caseId === item.case_id ? (
                      <>
                        {label(`Confirm ${pendingRecoveryDecision.decision === "approved" ? "approval" : "rejection"}. This decision is permanent and sends a setup proof only after approval.`, true)}
                        <CommunityButton label={`Confirm ${pendingRecoveryDecision.decision}`} loading={reviewingRecovery === item.case_id} disabled={reviewingRecovery !== null} onPress={() => void decideRecovery()} />
                        <CommunityButton label="Cancel" variant="secondary" disabled={reviewingRecovery !== null} onPress={() => setPendingRecoveryDecision(null)} />
                      </>
                    ) : (
                      <View style={{ flexDirection: "row", gap: 10 }}>
                        <View style={{ flex: 1 }}><CommunityButton label="Approve" disabled={reviewingRecovery !== null} onPress={() => setPendingRecoveryDecision({ caseId: item.case_id, version: item.version, decision: "approved" })} /></View>
                        <View style={{ flex: 1 }}><CommunityButton label="Reject" variant="secondary" disabled={reviewingRecovery !== null} onPress={() => setPendingRecoveryDecision({ caseId: item.case_id, version: item.version, decision: "rejected" })} /></View>
                      </View>
                    )}
                  </>
                ) : null}
              </CommunityCard>
            ))}
          </View>
        ) : recoveryQueue && !recoveryFailure ? (
          <CommunityState kind="empty" title="No cases awaiting review" description="No photo ID recovery cases are waiting in this selected scope." />
        ) : null}
      </>
    );
  return (
    <CommunityState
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
