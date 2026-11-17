import { ApiError } from "@undugu/api";
import type {
  FinanceOverviewResponse,
  OrganizationKind,
  WorkspaceView,
} from "@undugu/contracts";
import { useEffect, useRef, useState } from "react";
import { AppState, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {
  Button,
  IconButton,
  ToggleGroup,
} from "@uvse/nativekit/components/buttons";
import { MetricCard } from "@uvse/nativekit/components/data-display";
import {
  InlineAlert,
  LoadingScreen,
  StateCard,
} from "@uvse/nativekit/components/feedback";
import {
  OTPInput,
  PasswordField,
  TextField,
} from "@uvse/nativekit/components/inputs";
import { Card, NKText, Surface } from "@uvse/nativekit/components/layouts";
import { useNativeKitTheme } from "@uvse/nativekit/providers";
import { MobileBusinessShell, type MobileTab } from "./business-shell";
import { createMobileIdempotencyKey } from "./idempotency";
import { MobileKycSetup } from "./kyc-setup";
import { useMobileSession } from "./session";

export type MobileBusinessScreenName =
  | MobileTab
  | "notifications"
  | "account"
  | "wallet-pin"
  | "security"
  | "kyc-review"
  | "audit"
  | "invite-member"
  | "workspace-switcher";
export type MobileBusinessDestination =
  MobileBusinessScreenName;

type HomeAction = {
  destination: MobileBusinessScreenName;
  description: string;
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
};

export function MobileWalletPinSecurity() {
  const session = useMobileSession();
  const [code, setCode] = useState("");
  const [oldPin, setOldPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [password, setPassword] = useState("");
  const [reset, setReset] = useState(false);
  const [proved, setProved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{
    text: string;
    tone: "danger" | "success";
  } | null>(null);
  const mounted = useRef(false);
  const generation = useRef(0);
  function erase() {
    setCode("");
    setOldPin("");
    setNewPin("");
    setConfirmation("");
    setPassword("");
    setProved(false);
  }
  useEffect(() => {
    mounted.current = true;
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") {
        generation.current++;
        erase();
        setBusy(false);
      }
    });
    return () => {
      mounted.current = false;
      generation.current++;
      subscription.remove();
    };
  }, []);
  async function run(command: () => Promise<unknown>, success: string) {
    const ticket = ++generation.current;
    setBusy(true);
    setMessage(null);
    try {
      const result = await command();
      if (result && mounted.current && generation.current === ticket)
        setMessage({ text: success, tone: "success" });
    } catch (error) {
      if (mounted.current && generation.current === ticket)
        setMessage({
          text:
            error instanceof ApiError
              ? error.message
              : "Unable to update security. Please retry.",
          tone: "danger",
        });
    } finally {
      if (mounted.current && generation.current === ticket) {
        erase();
        setBusy(false);
      }
    }
  }
  return (
    <View style={{ gap: 16 }}>
      <HomeSectionHeader
        title="Wallet PIN security"
        description="A new authenticator check is required for every PIN change or reset."
      />
      {!proved ? (
        <>
          <OTPInput
            label="Authenticator code for PIN security"
            value={code}
            onChange={(value) =>
              setCode(value.replace(/[^0-9]/g, "").slice(0, 6))
            }
            disabled={busy}
          />
          <Button
            disabled={busy || !/^\d{6}$/.test(code)}
            loading={busy}
            onPress={() => {
              const ticket = ++generation.current;
              setBusy(true);
              setMessage(null);
              void session
                .proveBusinessTotp(code)
                .then((result) => {
                  if (
                    result &&
                    mounted.current &&
                    generation.current === ticket
                  )
                    setProved(true);
                })
                .catch((error) => {
                  if (mounted.current && generation.current === ticket)
                    setMessage({
                      text:
                        error instanceof ApiError
                          ? error.message
                          : "Unable to verify authenticator.",
                      tone: "danger",
                    });
                })
                .finally(() => {
                  if (mounted.current && generation.current === ticket) {
                    setCode("");
                    setBusy(false);
                  }
                });
            }}
          >
            Verify authenticator for PIN security
          </Button>
        </>
      ) : (
        <>
          <Button
            disabled={busy}
            variant="secondary"
            onPress={() => {
              setReset(!reset);
              setOldPin("");
              setPassword("");
            }}
          >
            {reset ? "Use current PIN instead" : "Forgot current PIN"}
          </Button>
          {reset ? (
            <PasswordField
              label="Account password for PIN reset"
              value={password}
              onChangeText={setPassword}
              editable={!busy}
            />
          ) : (
            <TextField
              label="Current Wallet PIN"
              value={oldPin}
              onChangeText={(value) =>
                setOldPin(value.replace(/[^0-9]/g, "").slice(0, 6))
              }
              keyboardType="number-pad"
              maxLength={6}
              secureTextEntry
              editable={!busy}
              autoComplete="off"
            />
          )}
          <TextField
            label="New Wallet PIN"
            value={newPin}
            onChangeText={(value) =>
              setNewPin(value.replace(/[^0-9]/g, "").slice(0, 6))
            }
            keyboardType="number-pad"
            maxLength={6}
            secureTextEntry
            editable={!busy}
            autoComplete="off"
          />
          <TextField
            label="Confirm new Wallet PIN"
            value={confirmation}
            onChangeText={(value) =>
              setConfirmation(value.replace(/[^0-9]/g, "").slice(0, 6))
            }
            keyboardType="number-pad"
            maxLength={6}
            secureTextEntry
            editable={!busy}
            autoComplete="off"
          />
          <Button
            disabled={
              busy ||
              !/^\d{6}$/.test(newPin) ||
              newPin !== confirmation ||
              (reset ? !password : !/^\d{6}$/.test(oldPin))
            }
            loading={busy}
            onPress={() => {
              void run(
                () =>
                  reset
                    ? session.resetWalletPin({
                        password,
                        new_pin: newPin,
                        confirmation,
                      })
                    : session.changeWalletPin({
                        old_pin: oldPin,
                        new_pin: newPin,
                        confirmation,
                      }),
                "Wallet PIN updated. Other sessions were invalidated.",
              );
            }}
          >
            {reset ? "Reset Wallet PIN" : "Change Wallet PIN"}
          </Button>
        </>
      )}
      {message ? (
        <InlineAlert
          tone={message.tone}
          message={message.text}
        />
      ) : null}
    </View>
  );
}

export function MobileBusinessHome({
  onNavigate,
}: {
  onNavigate?: (screen: MobileBusinessScreenName) => void;
} = {}) {
  const { state, audience } = useMobileSession();
  if (
    state.kind !== "business" ||
    state.audience !== audience ||
    state.session?.audience !== audience
  )
    return <LoadingScreen title="Checking authorized session" />;
  return (
    <BusinessHomeContent
      key={`${audience}:${state.session.session_id}:${state.session.user_id}`}
      onNavigate={onNavigate}
    />
  );
}

function BusinessHomeContent({
  onNavigate,
}: {
  onNavigate?: (screen: MobileBusinessScreenName) => void;
}) {
  const session = useMobileSession();
  const theme = useNativeKitTheme();
  const [workspace, setWorkspace] = useState<WorkspaceView | null>(null);
  const [financeOverview, setFinanceOverview] =
    useState<FinanceOverviewResponse | null>(null);
  const [financeLoading, setFinanceLoading] = useState(false);
  const [financeUnavailable, setFinanceUnavailable] = useState(false);
  const [financeRetry, setFinanceRetry] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showKyc, setShowKyc] = useState(false);
  const [showSecurity, setShowSecurity] = useState(false);
  const [kind, setKind] = useState<OrganizationKind>("foundation");
  const [name, setName] = useState("");
  const [parent, setParent] = useState<string | null>(null);
  const mounted = useRef(false);
  const operation = useRef(0);
  const financeOperation = useRef(0);
  const financeReader = useRef(session.readFinance);
  const creationIntent = useRef<{ payload: string; key: string } | null>(null);
  const currentWorkspace = useRef<WorkspaceView | null>(null);
  const user =
    session.state.kind === "business"
      ? session.state.session?.user_id
      : undefined;
  const sessionId =
    session.state.kind === "business"
      ? session.state.session?.session_id
      : undefined;
  useEffect(() => {
    financeReader.current = session.readFinance;
  }, [session.readFinance]);
  async function load() {
    const ticket = ++operation.current;
    setError(null);
    try {
      const result = await session.readWorkspace();
      if (result && mounted.current && operation.current === ticket) {
        if (!workspace) {
          const initialKind: Record<string, OrganizationKind> = {
            platform_admin: "foundation",
            foundation_admin: "branch",
            branch_admin: "cbo",
            cbo_admin: "group",
          };
          setKind(initialKind[result.session.role] ?? "group");
          setParent(result.session.organization_id);
        }
        currentWorkspace.current = result;
        setWorkspace(result);
      }
    } catch (failure) {
      if (mounted.current && operation.current === ticket)
        setError(
          failure instanceof ApiError
            ? failure.message
            : "Unable to load the workspace. Please retry.",
        );
    }
  }
  useEffect(() => {
    mounted.current = true;
    void load();
    return () => {
      mounted.current = false;
      currentWorkspace.current = null;
      operation.current++;
    };
  }, [user, session.services]);
  const financeRole = workspace?.session.role;
  const financeOrganizationId =
    session.audience === "admin" &&
    (financeRole === "cbo_admin" || financeRole === "group_leader")
      ? workspace?.session.organization_id ?? undefined
      : undefined;
  const canReadHomeFinance =
    session.audience === "client" || Boolean(financeOrganizationId);
  useEffect(() => {
    const ticket = ++financeOperation.current;
    if (!workspace || !sessionId || !canReadHomeFinance) {
      setFinanceOverview(null);
      setFinanceUnavailable(false);
      setFinanceLoading(false);
      return () => {
        financeOperation.current++;
      };
    }
    let active = true;
    setFinanceLoading(true);
    setFinanceUnavailable(false);
    void financeReader.current(
      session.audience === "admin" ? financeOrganizationId : undefined,
      undefined,
      3,
    )
      .then((result) => {
        if (active && ticket === financeOperation.current && result) {
          setFinanceOverview(result);
        }
      })
      .catch(() => {
        if (active && ticket === financeOperation.current) {
          setFinanceOverview(null);
          setFinanceUnavailable(true);
        }
      })
      .finally(() => {
        if (active && ticket === financeOperation.current)
          setFinanceLoading(false);
      });
    return () => {
      active = false;
      financeOperation.current++;
    };
  }, [
    canReadHomeFinance,
    financeOrganizationId,
    financeRetry,
    session.audience,
    session.services,
    sessionId,
    workspace,
  ]);
  const parentKind: Record<OrganizationKind, OrganizationKind | null> = {
    foundation: null,
    branch: "foundation",
    cbo: "branch",
    group: "cbo",
  };
  const canCreate =
    session.audience === "admin" &&
    workspace?.session.capabilities.includes("organizations.create");
  const availableKinds = (
    ["foundation", "branch", "cbo", "group"] as const
  ).filter(
    (value) =>
      canCreate &&
      (value === "foundation"
        ? workspace?.session.role === "platform_admin"
        : workspace?.organizations.some(
            (org) => org.kind === parentKind[value],
          )),
  );
  const validSelection =
    availableKinds.includes(kind) &&
    (kind === "foundation" ||
      workspace?.organizations.some(
        (org) => org.id === parent && org.kind === parentKind[kind],
      ));
  const adminCapabilities = workspace?.session.capabilities ?? [];
  const homeActions: HomeAction[] =
    session.audience === "client"
      ? [
          {
            label: "Send",
            description: "Open the supported transfer flow.",
            destination: "finance",
            icon: "arrow-up-outline",
          },
          {
            label: "Withdraw",
            description: "Review withdrawal options.",
            destination: "finance",
            icon: "arrow-down-outline",
          },
          {
            label: "My goals",
            description: "View your goals and contributions.",
            destination: "grow",
            icon: "trending-up-outline",
          },
          {
            label: "My group",
            description: "Open your community workspace.",
            destination: "community",
            icon: "people-outline",
          },
        ]
      : [
          ...(adminCapabilities.includes("organizations.read")
            ? [
                {
                  label: "People and groups",
                  description: "Browse your authorized community.",
                  destination: "community" as const,
                  icon: "people-outline" as const,
                },
              ]
            : []),
          ...(adminCapabilities.includes("invitations.create")
            ? [
                {
                  label: "Invite staff",
                  description: "Create an authorized staff invitation.",
                  destination: "invite-member" as const,
                  icon: "mail-outline" as const,
                },
              ]
            : []),
          ...(financeRole === "cbo_admin" || financeRole === "group_leader"
            ? [
                {
                  label: "Finance approvals",
                  description: "Review requests in your assigned scope.",
                  destination: "finance" as const,
                  icon: "checkmark-circle-outline" as const,
                },
              ]
            : []),
          ...(adminCapabilities.includes("kyc.review")
            ? [
                {
                  label: "KYC review",
                  description: "Review assigned identity cases.",
                  destination: "kyc-review" as const,
                  icon: "shield-checkmark-outline" as const,
                },
              ]
            : []),
        ];
  const clientFirstName = workspace?.profile?.first_name?.trim();
  async function create() {
    if (
      !mounted.current ||
      !workspace ||
      currentWorkspace.current !== workspace ||
      busy ||
      !name.trim() ||
      !validSelection
    )
      return;
    const payload = {
      kind,
      name: name.trim(),
      parent_id: kind === "foundation" ? null : parent,
    };
    const serialized = JSON.stringify(payload);
    if (creationIntent.current?.payload !== serialized)
      creationIntent.current = {
        payload: serialized,
        key: createMobileIdempotencyKey(),
      };
    setBusy(true);
    setError(null);
    const ticket = operation.current;
    try {
      const result = await session.createOrganization(
        payload,
        creationIntent.current.key,
      );
      if (!result || !mounted.current || operation.current !== ticket) return;
      creationIntent.current = null;
      setName("");
      setParent(result.id);
      const next: Partial<Record<OrganizationKind, OrganizationKind>> = {
        foundation: "branch",
        branch: "cbo",
        cbo: "group",
      };
      if (next[kind]) setKind(next[kind]!);
      await load();
    } catch (failure) {
      if (mounted.current && operation.current === ticket)
        setError(
          failure instanceof ApiError
            ? failure.message
            : "Unable to create organization. Retry with the same details.",
        );
    } finally {
      if (mounted.current) setBusy(false);
    }
  }
  if (session.state.kind !== "business")
    return <LoadingScreen title="Checking authorized session" />;
  return (
    <MobileBusinessShell
      activeTab="home"
      audience={session.audience}
      headerAccessory={
        <IconButton
          accessibilityLabel="Open notifications"
          icon={<Ionicons color={theme.colors.primary} name="notifications-outline" size={20} />}
          onPress={onNavigate ? () => onNavigate("notifications") : undefined}
          variant="ghost"
        />
      }
      onNavigate={onNavigate}
      title={
        session.audience === "client"
          ? clientFirstName
            ? `Welcome back, ${clientFirstName}`
            : "Welcome back"
          : "Workspace overview"
      }
      subtitle={
        session.audience === "client"
          ? "Your personal account and community in one place."
          : "Manage your organization within your assigned role and workspace."
      }
    >
      {workspace ? (
        <>
          <Card tone="success" padding="lg">
            <View style={{ gap: 12 }}>
              {session.audience === "client" ? (
                <>
                  <NKText variant="label" tone="success">
                    Available wallet balance
                  </NKText>
                  <NKText variant="display">
                    {financeOverview
                      ? formatHomeKes(financeOverview.wallet.available_minor)
                      : financeUnavailable
                        ? "Balance unavailable"
                        : "Loading balance"}
                  </NKText>
                  <NKText variant="caption" tone="muted">
                    Personal wallet
                  </NKText>
                  <NKText variant="label">
                    {workspace.session.organization_name ?? "Member account"}
                  </NKText>
                </>
              ) : (
                <>
                  <NKText variant="label" tone="success">
                    Current workspace
                  </NKText>
                  <NKText variant="title">
                    {workspace.session.organization_name ?? "Platform administration"}
                  </NKText>
                  <NKText variant="caption" tone="muted">
                    {workspace.session.role.replaceAll("_", " ")}
                  </NKText>
                  <NKText variant="label">
                    {`${workspace.organizations.length} ${workspace.organizations.length === 1 ? "organization" : "organizations"} in this workspace`}
                  </NKText>
                </>
              )}
            </View>
          </Card>

          {canReadHomeFinance ? (
            <View style={{ gap: 12 }}>
              <HomeSectionTitle
                title={session.audience === "client" ? "Your money" : "Organization finances"}
              />
              {financeOverview ? (
                <View style={{ gap: 12 }}>
                  {session.audience === "admin" ? (
                    <MetricCard
                      label="Available balance"
                      value={formatHomeKes(financeOverview.wallet.available_minor)}
                    />
                  ) : null}
                  <NKText variant="caption" tone="muted">
                    Past {financeOverview.metrics.period_days} days
                  </NKText>
                  <View style={{ flexDirection: "row", gap: 12 }}>
                    <View style={{ flex: 1 }}>
                      <MetricCard
                        label="Money in"
                        value={`+ ${formatHomeKes(financeOverview.metrics.inflow_minor)}`}
                        helper="Received"
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <MetricCard
                        label="Money out"
                        value={`− ${formatHomeKes(financeOverview.metrics.outflow_minor)}`}
                        helper="Spent"
                      />
                    </View>
                  </View>
                  <Surface padding="md">
                    <View style={{ flexDirection: "row", gap: 16 }}>
                      <View style={{ flex: 1, gap: 4 }}>
                        <NKText variant="caption" tone="muted">
                          Posted
                        </NKText>
                        <NKText variant="label">
                          {formatHomeKes(financeOverview.wallet.posted_minor)}
                        </NKText>
                        <NKText variant="caption" tone="muted">
                          Cleared funds
                        </NKText>
                      </View>
                      <View style={{ flex: 1, gap: 4 }}>
                        <NKText variant="caption" tone="muted">
                          Reserved
                        </NKText>
                        <NKText variant="label">
                          {formatHomeKes(financeOverview.wallet.held_minor)}
                        </NKText>
                        <NKText variant="caption" tone="muted">
                          Held for pending requests
                        </NKText>
                      </View>
                    </View>
                  </Surface>
                </View>
              ) : financeUnavailable ? (
                <StateCard
                  state="error"
                  title="Finance summary unavailable"
                  message="Your wallet summary could not be loaded. Try again."
                  actionLabel="Retry finance summary"
                  onAction={() => setFinanceRetry((current) => current + 1)}
                />
              ) : financeLoading ? (
                <StateCard
                  state="loading"
                  title="Loading finance summary"
                  message="Fetching your authorized wallet summary."
                />
              ) : (
                <StateCard
                  state="empty"
                  title="No wallet available"
                  message="Your authorized wallet summary will appear here when available."
                />
              )}
            </View>
          ) : null}

          <View style={{ gap: 12 }}>
            <HomeSectionTitle
              title={session.audience === "client" ? "Quick access" : "Quick actions"}
            />
            <HomeActionGrid actions={homeActions} onNavigate={onNavigate} />
          </View>

          {canReadHomeFinance && financeOverview ? (
            <View style={{ gap: 12 }}>
              <HomeSectionTitle title="Recent activity" />
              {financeOverview.items.length ? (
                <View style={{ gap: 8 }}>
                  {financeOverview.items.slice(0, 3).map((item) => (
                    <Card key={item.entry_id} variant="flat" padding="md">
                      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
                        <View style={{ flex: 1, gap: 2 }}>
                          <NKText variant="label">
                            {item.operation.replaceAll(".", " ").replaceAll("_", " ")}
                          </NKText>
                          <NKText variant="caption" tone="muted">
                            {item.direction === "credit" ? "Money in" : "Money out"}
                          </NKText>
                        </View>
                        <NKText variant="label">
                          {item.direction === "credit" ? "+" : "−"}{formatHomeKes(item.amount_minor)}
                        </NKText>
                      </View>
                    </Card>
                  ))}
                </View>
              ) : (
                <StateCard
                  state="empty"
                  title="No recent activity"
                  message="Posted wallet activity will appear here."
                />
              )}
              <Button
                fullWidth
                variant="secondary"
                onPress={() => onNavigate?.("finance")}
              >
                View all finance activity
              </Button>
            </View>
          ) : null}

          <View style={{ gap: 12 }}>
            <HomeSectionTitle
              title={session.audience === "client" ? "Your community" : "Organizations in your scope"}
            />
            <Surface padding="md">
              {workspace.organizations.length ? (
                workspace.organizations.map((org) => (
                  <View key={org.id} style={{ paddingVertical: 6 }}>
                    <NKText variant="label">{org.name}</NKText>
                    <NKText variant="caption" tone="muted">{org.kind}</NKText>
                  </View>
                ))
              ) : (
                <NKText tone="muted">No organizations are available in this workspace.</NKText>
              )}
            </Surface>
          </View>

          <View style={{ gap: 12 }}>
            <HomeSectionTitle title="Account security" />
            <InlineAlert
              tone="info"
              message={`Identity documents: ${workspace.kyc.status.replaceAll("_", " ")} (optional)`}
            />
            <Button fullWidth variant="secondary" onPress={() => setShowKyc(!showKyc)}>
              {showKyc ? "Hide identity documents" : "Manage identity documents"}
            </Button>
            {showKyc ? <MobileKycSetup key={user} /> : null}
            <Button fullWidth variant="secondary" onPress={() => setShowSecurity(!showSecurity)}>
              {showSecurity ? "Hide PIN security" : "Wallet PIN security"}
            </Button>
            {showSecurity ? <MobileWalletPinSecurity key={user} /> : null}
          </View>

          {canCreate ? (
            availableKinds.length ? (
              <View style={{ gap: 12 }}>
                <HomeSectionHeader
                  title="Create organization"
                  description="Create the next level in your authorized hierarchy."
                />
                <ToggleGroup
                  label="Organization type"
                  items={availableKinds.map((value) => ({
                    id: value,
                    label: value,
                  }))}
                  value={kind}
                  variant="soft"
                  onChange={(value) => {
                    const selectedKind = availableKinds.find((entry) => entry === value);
                    if (selectedKind) {
                      setKind(selectedKind);
                      setParent(null);
                    }
                  }}
                />
                <TextField
                  label="Organization name"
                  value={name}
                  onChangeText={setName}
                  editable={!busy}
                  maxLength={160}
                />
                {parentKind[kind] !== null ? (
                  <View style={{ gap: 8 }}>
                    <ToggleGroup
                      label="Parent organization"
                      items={workspace.organizations
                        .filter((org) => org.kind === parentKind[kind])
                        .map((org) => ({
                          id: org.id,
                          label: org.name,
                        }))}
                      value={parent ?? ""}
                      orientation="vertical"
                      variant="soft"
                      fullWidth
                      disabled={busy}
                      onChange={setParent}
                    />
                  </View>
                ) : null}
                <Button
                  disabled={busy || !name.trim() || !validSelection}
                  loading={busy}
                  onPress={() => {
                    void create();
                  }}
                >
                  Create organization
                </Button>
              </View>
            ) : (
              <InlineAlert
                tone="info"
                message="No organization types are available in this workspace. Reload to check your current scope."
              />
            )
          ) : null}
        </>
      ) : null}
      {(error ?? session.error) ? (
        <InlineAlert tone="danger" message={error ?? session.error ?? ""} />
      ) : null}
      <Button
        fullWidth
        disabled={busy}
        variant="secondary"
        onPress={() => {
          void load();
        }}
      >
        Reload workspace
      </Button>
    </MobileBusinessShell>
  );
}

function HomeSectionTitle({ title }: { title: string }) {
  return <HomeSectionHeader title={title} />;
}

function HomeActionGrid({
  actions,
  onNavigate,
}: {
  actions: HomeAction[];
  onNavigate?: (screen: MobileBusinessScreenName) => void;
}) {
  const theme = useNativeKitTheme();
  const rows: HomeAction[][] = [];
  for (let index = 0; index < actions.length; index += 2) {
    rows.push(actions.slice(index, index + 2));
  }

  if (!rows.length)
    return (
      <StateCard
        state="empty"
        title="No quick actions for this scope"
        message="Available actions depend on your assigned role and workspace."
      />
    );

  return (
    <View style={{ gap: 12 }}>
      {rows.map((row, index) => (
        <View key={`home-actions-${index}`} style={{ flexDirection: "row", gap: 12 }}>
          {row.map((action) => (
            <View key={action.label} style={{ flex: 1 }}>
              <Card
                accessibilityHint={action.description}
                accessibilityLabel={action.label}
                onPress={
                  onNavigate
                    ? () => onNavigate(action.destination)
                    : undefined
                }
                padding="md"
                variant="interactive"
              >
                <View style={{ gap: 10, minHeight: 92 }}>
                  <Ionicons
                    color={theme.colors.primary}
                    name={action.icon}
                    size={20}
                  />
                  <View style={{ gap: 4 }}>
                    <NKText variant="label">{action.label}</NKText>
                    <NKText variant="caption" tone="muted">
                      {action.description}
                    </NKText>
                  </View>
                </View>
              </Card>
            </View>
          ))}
          {row.length === 1 ? <View style={{ flex: 1 }} /> : null}
        </View>
      ))}
    </View>
  );
}

function HomeSectionHeader({
  description,
  title,
}: {
  description?: string;
  title: string;
}) {
  return (
    <View style={{ gap: 4 }}>
      <NKText accessibilityRole="header" variant="heading">
        {title}
      </NKText>
      {description ? <NKText tone="muted">{description}</NKText> : null}
    </View>
  );
}

function formatHomeKes(value: string): string {
  const amount = BigInt(value);
  const whole = (amount / 100n).toLocaleString("en-KE");
  const fraction = String(amount % 100n).padStart(2, "0");
  return `KES ${whole}.${fraction}`;
}
