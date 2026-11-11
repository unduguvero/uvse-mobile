import { ApiError } from "@undugu/api";
import type {
  CreateInvitationRequest,
  InvitationListResponse,
  OrganizationKind,
  WorkspaceView,
} from "@undugu/contracts";
import { useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import {
  MobileButton,
  MobileFeatureState,
  MobileField,
  MobileHeading,
  MobileLoading,
  MobileNotice,
  MobileSectionTitle,
  MobileSurface,
} from "@undugu/ui-kit";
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

function initialOrganization(workspace: WorkspaceView) {
  return (
    workspace.organizations.find((organization) =>
      ["group", "cbo"].includes(organization.kind),
    ) ?? workspace.organizations[0]
  );
}

export function MobileInvitationManagement() {
  const session = useMobileSession();
  const [workspace, setWorkspace] = useState<WorkspaceView | null>(null);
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
    void session
      .readWorkspace()
      .then((result) => {
        if (!result || !mounted.current || generation.current !== ticket) return;
        setWorkspace(result);
        const first = initialOrganization(result);
        if (first) {
          setOrganizationId(first.id);
          const firstRole = roleOptions.find((option) =>
            option.organizations.includes(first.kind),
          );
          if (firstRole) setRole(firstRole.value);
        } else {
          setLoading(false);
        }
      })
      .catch((failure: unknown) => {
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

  const selectedOrganization = workspace?.organizations.find(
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
      <MobileFeatureState
        kind="unavailable"
        title="Invitation management is not available for this account"
        description="Use an Admin workspace with invitation creation access."
      />
    );

  if (!workspace && loading)
    return (
      <MobileLoading label="Loading invitation scopes" />
    );

  if (workspace && workspace.organizations.length === 0)
    return (
      <MobileFeatureState
        kind="empty"
        title="Create an organization first"
        description="Create the organization scope on Home before inviting members or staff."
      />
    );

  return (
    <View className="gap-4">
      <MobileHeading
        title="Invite a member or staff administrator"
        subtitle="Invitations are scoped to an organization and sent by the FastAPI service."
      />
      <MobileSectionTitle title="Organization scope" />
      {workspace?.organizations.map((organization) => (
        <MobileButton
          key={organization.id}
          label={organization.name}
          accessibilityLabel={organization.name}
          disabled={busy}
          variant={organization.id === organizationId ? "primary" : "secondary"}
          onPress={() => {
            const nextRole = roleOptions.find((option) =>
              option.organizations.includes(organization.kind),
            );
            setRole(nextRole?.value ?? "member");
            setOrganizationId(organization.id);
          }}
        />
      ))}
      <MobileField
        label="Invitee email address"
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        textContentType="emailAddress"
        value={email}
        onChangeText={setEmail}
        editable={!busy}
      />
      <MobileSectionTitle title="Invitation role" />
      <View className="flex-row flex-wrap gap-2">
        {availableRoles.map((option) => (
          <MobileButton
            key={option.value}
            label={option.label}
            disabled={busy}
            variant={option.value === role ? "primary" : "secondary"}
            onPress={() => setRole(option.value)}
          />
        ))}
      </View>
      <MobileButton
        label="Create invitation"
        disabled={
          busy ||
          !selectedOrganization ||
          !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
        }
        loading={busy}
        onPress={() => {
          void createInvitation();
        }}
      />
      {notice ? <MobileNotice tone="success" message={notice} /> : null}
      {error ? <MobileNotice tone="error" message={error} /> : null}
      <MobileSectionTitle title="Invitations" />
      {loading ? (
        <MobileFeatureState
          kind="loading"
          title="Loading invitations"
          description="Checking invitation status in this organization scope."
        />
      ) : invitations.length === 0 ? (
        <MobileFeatureState
          kind="empty"
          title="No invitations yet"
          description="New invitations for the selected organization will appear here."
        />
      ) : (
        invitations.map((invitation) => (
          <MobileSurface key={invitation.id}>
            <Text className="text-base font-bold text-blindForest dark:text-ivory">
              {invitation.recipient_email}
            </Text>
            <Text className="text-sm text-basaltBlack dark:text-ivory">
              {`${invitation.target_role.replaceAll("_", " ")} · ${invitation.state.replaceAll("_", " ")}`}
            </Text>
            <Text className="text-sm text-basaltBlack dark:text-ivory">
              {`Delivery: ${invitation.delivery?.state.replaceAll("_", " ") ?? "not queued"}`}
            </Text>
            {invitation.state === "pending" ? (
              <View className="flex-row gap-2">
                <MobileButton
                  label="Resend"
                  variant="secondary"
                  disabled={busy || invitationActionId !== null}
                  loading={invitationActionId === invitation.id}
                  onPress={() => void changeInvitation(invitation.id, "resend")}
                />
                <MobileButton
                  label="Revoke"
                  variant="secondary"
                  disabled={busy || invitationActionId !== null}
                  onPress={() => void changeInvitation(invitation.id, "revoke")}
                />
              </View>
            ) : null}
          </MobileSurface>
        ))
      )}
      <MobileNotice message="Invitation proofs are sent privately by email and are never shown in this app." />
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
