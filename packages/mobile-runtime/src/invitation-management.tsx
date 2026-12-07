import { ApiError } from "@undugu/api";
import { ChevronLeft, ChevronRight } from "lucide-react-native";
import type {
  CreateInvitationRequest,
  InvitationListResponse,
  OrganizationKind,
  AdminCommunityResponse,
  CommunityOrganizationView,
} from "@undugu/contracts";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert, StateCard } from "@uvse/nativekit/components/feedback";
import { SessionTextField as TextField } from "./session-activity";
import { Card, NKText } from "@uvse/nativekit/components/layouts";
import { BottomSheet } from "@uvse/nativekit/components/overlays";
import { Icon } from "@uvse/nativekit-icons";
import { useNativeKitTheme } from "@uvse/nativekit/providers";
import { createMobileIdempotencyKey } from "./idempotency";
import { useMobileSession } from "./session";

type InvitationRole = CreateInvitationRequest["target_role"];
type ScopedRole =
  | "platform_admin"
  | "foundation_admin"
  | "branch_admin"
  | "cbo_admin"
  | "group_leader";
const roleOptions: ReadonlyArray<{
  value: InvitationRole;
  label: string;
  organizations: readonly OrganizationKind[];
}> = [
  { value: "member", label: "Member", organizations: ["cbo", "group"] },
  {
    value: "foundation_admin",
    label: "Foundation admin",
    organizations: ["foundation"],
  },
  { value: "branch_admin", label: "Branch admin", organizations: ["branch"] },
  { value: "cbo_admin", label: "CBO admin", organizations: ["cbo"] },
  { value: "group_leader", label: "Group leader", organizations: ["group"] },
];

function initialOrganization(organizations: CommunityOrganizationView[]) {
  return (
    organizations.find((organization) =>
      ["group", "cbo"].includes(organization.kind),
    ) ?? organizations[0]
  );
}

export function MobileInvitationManagement() {
  const session = useMobileSession();
  const theme = useNativeKitTheme();
  const [organizations, setOrganizations] = useState<CommunityOrganizationView[]>([]);
  const [organizationId, setOrganizationId] = useState("");
  const [role, setRole] = useState<InvitationRole>("member");
  const [email, setEmail] = useState("");
  const [invitations, setInvitations] = useState<
    InvitationListResponse["invitations"]
  >([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [invitationActionId, setInvitationActionId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [creationOpen, setCreationOpen] = useState(false);
  const [creationStep, setCreationStep] = useState<1 | 2>(1);
  const mounted = useRef(false);
  const generation = useRef(0);
  const creationIntent = useRef<{ body: string; key: string } | null>(null);
  const authorized =
    session.audience === "admin" &&
    session.state.kind === "business" &&
    session.state.audience === "admin" &&
    session.state.session?.capabilities.includes("invitations.create") === true;

  useEffect(() => {
    mounted.current = true;
    const ticket = ++generation.current;
    if (!authorized) {
      setLoading(false);
      return () => {
        mounted.current = false;
        generation.current++;
      };
    }
    void (async () => {
      const byId = new Map<string, CommunityOrganizationView>();
      let cursor: string | undefined;
      const seenCursors = new Set<string>();
      do {
        const result = await session.readCommunity(cursor, 100);
        if (!result || !mounted.current || generation.current !== ticket) return;
        if (!("role" in result))
          throw new Error("The Admin community response is unavailable.");
        const community = result as AdminCommunityResponse;
        if (community.scope) byId.set(community.scope.id, community.scope);
        for (const organization of community.organizations)
          byId.set(organization.id, organization);
        cursor = community.next_cursor ?? undefined;
        if (cursor && seenCursors.has(cursor))
          throw new Error("The assigned organization list returned a repeated cursor.");
        if (cursor) seenCursors.add(cursor);
      } while (cursor);
      if (!mounted.current || generation.current !== ticket) return;
      const loadedOrganizations = [...byId.values()];
      setOrganizations(loadedOrganizations);
      const first = initialOrganization(loadedOrganizations);
      if (first) {
        setOrganizationId(first.id);
        const firstRole = roleOptions.find((option) =>
          option.organizations.includes(first.kind),
        );
        if (firstRole) setRole(firstRole.value);
      } else {
        setLoading(false);
      }
    })().catch((failure: unknown) => {
      if (!mounted.current || generation.current !== ticket) return;
      setError(
        failure instanceof ApiError
          ? failure.message
          : "Unable to load invitation scopes. Please retry.",
      );
      setLoading(false);
    });
    return () => {
      mounted.current = false;
      generation.current++;
    };
  }, [authorized, session.services]);

  async function loadInvitations(scopeId: string) {
    const ticket = ++generation.current;
    setLoading(true);
    setError(null);
    try {
      const result = await session.readAdminInvitations(scopeId);
      if (result && mounted.current && generation.current === ticket)
        setInvitations(result.invitations);
    } catch (failure) {
      if (mounted.current && generation.current === ticket)
        setError(
          failure instanceof ApiError
            ? failure.message
            : "Unable to load invitations for this organization.",
        );
    } finally {
      if (mounted.current && generation.current === ticket) setLoading(false);
    }
  }

  useEffect(() => {
    if (organizationId && authorized) void loadInvitations(organizationId);
  }, [organizationId, authorized, session.services]);

  const selectedOrganization = organizations.find(
    (organization) => organization.id === organizationId,
  );
  const availableRoles = selectedOrganization
    ? roleOptions.filter((option) =>
        option.organizations.includes(selectedOrganization.kind) &&
        canInviteTarget(
          session.state.kind === "business"
            ? (session.state.session?.role as ScopedRole | undefined)
            : undefined,
          option.value,
        ),
      )
    : [];

  async function createInvitation() {
    const recipient = email.trim();
    if (
      !authorized ||
      !organizationId ||
      !recipient.includes("@") ||
      busy
    )
      return;
    const body: CreateInvitationRequest = {
      recipient_email: recipient,
      target_role: role,
      organization_id: organizationId,
      expires_in_hours: 72,
    };
    const serialized = JSON.stringify(body);
    if (creationIntent.current?.body !== serialized)
      creationIntent.current = {
        body: serialized,
        key: createMobileIdempotencyKey(),
      };
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const invitation = await session.createAdminInvitation(
        body,
        creationIntent.current.key,
      );
      if (!invitation || !mounted.current) return;
      creationIntent.current = null;
      setEmail("");
      setCreationOpen(false);
      setCreationStep(1);
      setNotice(`Invitation queued for ${invitation.recipient_email}.`);
      await loadInvitations(organizationId);
    } catch (failure) {
      if (mounted.current)
        setError(
          failure instanceof ApiError
            ? failure.message
            : "Unable to create the invitation. Retry to safely check its status.",
        );
    } finally {
      if (mounted.current) setBusy(false);
    }
  }

  async function changeInvitation(invitationId: string, action: "resend" | "revoke") {
    if (invitationActionId || busy) return;
    setInvitationActionId(invitationId);
    setError(null);
    setNotice(null);
    try {
      await session.changeAdminInvitation(
        invitationId,
        action,
        createMobileIdempotencyKey(),
      );
      setNotice(action === "resend" ? "Invitation delivery queued." : "Invitation revoked.");
      if (organizationId) await loadInvitations(organizationId);
    } catch (failure) {
      setError(
        failure instanceof ApiError
          ? failure.message
          : "Unable to update this invitation. Refresh and try again.",
      );
    } finally {
      setInvitationActionId(null);
    }
  }

  if (!authorized)
    return (
      <StateCard
        state="unauthorized"
        title="Invitation management is not available for this account"
        message="Use an Admin workspace with invitation creation access."
      />
    );

  if (organizations.length === 0 && loading)
    return (
      <StateCard
        state="loading"
        title="Loading invitation scopes"
        message="Checking your assigned organization scopes."
      />
    );

  if (organizations.length === 0 && !loading && !error)
    return (
      <StateCard
        state="empty"
        title="Create an organization first"
        message="Create the organization scope on Home before inviting members or staff."
      />
    );

  return (
    <View style={{ gap: 20 }}>
      <View style={{ gap: 8 }}>
        <NKText accessibilityRole="header" variant="title">
          Invite a member or staff administrator
        </NKText>
        <NKText tone="muted">
          Invitations are scoped to an organization and sent by the FastAPI service.
        </NKText>
      </View>
      {error ? <InlineAlert tone="danger" message={error} /> : null}
      {notice ? <InlineAlert tone="success" message={notice} /> : null}
      <View style={{ gap: 8 }}>
        <NKText accessibilityRole="header" variant="heading">
          Organization scope
        </NKText>
        {organizations.map((organization) => (
          <Button
            key={organization.id}
            disabled={busy}
            fullWidth
            variant={organization.id === organizationId ? "primary" : "secondary"}
            accessibilityState={{ selected: organization.id === organizationId }}
            onPress={() => {
              const nextRole = roleOptions.find((option) =>
                option.organizations.includes(organization.kind),
              );
              setRole(nextRole?.value ?? "member");
              setOrganizationId(organization.id);
            }}
          >
            {organization.name}
          </Button>
        ))}
      </View>
      <Button
        fullWidth
        disabled={busy || !selectedOrganization}
        onPress={() => {
          setError(null);
          setCreationStep(1);
          setCreationOpen(true);
        }}
      >
        New invitation
      </Button>
      <NKText accessibilityRole="header" variant="heading">
        Invitations
      </NKText>
      {loading ? (
        <StateCard
          state="loading"
          title="Loading invitations"
          message="Checking invitation status in this organization scope."
        />
      ) : invitations.length === 0 ? (
        <StateCard
          state="empty"
          title="No invitations yet"
          message="New invitations for the selected organization will appear here."
        />
      ) : (
        invitations.map((invitation) => (
          <Card key={invitation.id} padding="md" variant="outlined">
            <View style={{ gap: 8 }}>
              <NKText variant="label">{invitation.recipient_email}</NKText>
              <NKText tone="muted">
                {`${invitation.target_role.replaceAll("_", " ")} · ${invitation.state.replaceAll("_", " ")}`}
              </NKText>
              <NKText variant="caption" tone="muted">
                {`Delivery: ${invitation.delivery?.state.replaceAll("_", " ") ?? "not queued"}`}
              </NKText>
              {invitation.state === "pending" ? (
                <View style={{ flexDirection: "row", gap: 8 }}>
                  <Button
                    variant="secondary"
                    disabled={busy || invitationActionId !== null}
                    loading={invitationActionId === invitation.id}
                    onPress={() => void changeInvitation(invitation.id, "resend")}
                  >
                    Resend
                  </Button>
                  <Button
                    variant="secondary"
                    disabled={busy || invitationActionId !== null}
                    onPress={() => void changeInvitation(invitation.id, "revoke")}
                  >
                    Revoke
                  </Button>
                </View>
              ) : null}
            </View>
          </Card>
        ))
      )}
      <InlineAlert
        tone="info"
        message="Invitation proofs are sent privately by email and are never shown in this app."
      />
      <BottomSheet
        visible={creationOpen}
        title="Create invitation"
        onClose={() => {
          if (busy) return;
          setCreationOpen(false);
          setCreationStep(1);
        }}
        size="large"
        dismissible={!busy}
        footer={(
          <View style={{ flexDirection: "row", gap: 8 }}>
            {creationStep === 2 ? (
              <View style={{ flex: 1 }}>
                <Button
                  fullWidth
                  variant="secondary"
                  disabled={busy}
                  leading={<Icon component={ChevronLeft} color={theme.colors.primary} size={16} />}
                  onPress={() => setCreationStep(1)}
                >Back</Button>
              </View>
            ) : null}
            <View style={{ flex: 2 }}>
              <Button
                fullWidth
                disabled={
                  busy ||
                  !selectedOrganization ||
                  (creationStep === 1 && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) ||
                  (creationStep === 2 && !availableRoles.some((option) => option.value === role))
                }
                loading={busy}
                trailing={creationStep === 1 ? <Icon component={ChevronRight} color={theme.colors.onPrimary} size={16} /> : undefined}
                onPress={() => {
                  if (creationStep === 1) setCreationStep(2);
                  else void createInvitation();
                }}
              >{creationStep === 1 ? "Next" : "Create invitation"}</Button>
            </View>
          </View>
        )}
      >
        <View style={{ gap: 12 }}>
          <NKText variant="caption" tone="muted">{`Step ${creationStep} of 2 · ${creationStep === 1 ? "Invitee" : "Role"}`}</NKText>
          {selectedOrganization ? (
            <NKText variant="body" tone="muted">{`Organization: ${selectedOrganization.name}`}</NKText>
          ) : null}
          {creationStep === 1 ? (
            <TextField
              label="Invitee email address"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              textContentType="emailAddress"
              value={email}
              onChangeText={setEmail}
              editable={!busy}
            />
          ) : (
            <View style={{ gap: 8 }}>
              <NKText accessibilityRole="header" variant="label">Invitation role</NKText>
              {availableRoles.map((option) => (
                <Button
                  key={option.value}
                  disabled={busy}
                  fullWidth
                  variant={option.value === role ? "primary" : "secondary"}
                  accessibilityState={{ selected: option.value === role }}
                  onPress={() => setRole(option.value)}
                >{option.label}</Button>
              ))}
            </View>
          )}
        </View>
      </BottomSheet>
    </View>
  );
}

function canInviteTarget(role: ScopedRole | undefined, target: InvitationRole) {
  const targets: Record<ScopedRole, readonly InvitationRole[]> = {
    platform_admin: [
      "foundation_admin",
      "branch_admin",
      "cbo_admin",
      "group_leader",
      "member",
    ],
    foundation_admin: [
      "foundation_admin",
      "branch_admin",
      "cbo_admin",
      "group_leader",
      "member",
    ],
    branch_admin: ["cbo_admin", "group_leader", "member"],
    cbo_admin: ["group_leader", "member"],
    group_leader: ["member"],
  };
  return role !== undefined && targets[role].includes(target);
}
