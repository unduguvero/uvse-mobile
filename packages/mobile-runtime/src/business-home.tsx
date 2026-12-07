import { ApiError } from "@undugu/api";
import type {
  FinanceOverviewResponse,
  OrganizationKind,
  WorkspaceView,
} from "@undugu/contracts";
import { useEffect, useRef, useState } from "react";
import { AppState, Pressable, ScrollView, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { GradientBackground } from "@uvse/nativekit-charts";
import { PatternBackdrop } from "@uvse/nativekit-patterns";
import {
  Button,
  ToggleGroup,
} from "@uvse/nativekit/components/buttons";
import { MetricCard } from "@uvse/nativekit/components/data-display";
import {
  InlineAlert,
  LoadingScreen,
  StateCard,
} from "@uvse/nativekit/components/feedback";
import {
  SessionPasswordField as PasswordField,
  SessionTextField as TextField,
  SessionTOTPInput as TOTPInput,
} from "./session-activity";
import { Card, NKText, Surface } from "@uvse/nativekit/components/layouts";
import { BottomSheet } from "@uvse/nativekit/components/overlays";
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

export type MobileFinanceAction =
  | "approvals"
  | "deposit"
  | "transfer"
  | "withdrawal";
export type MobileBusinessNavigation = (
  screen: MobileBusinessScreenName,
  options?: { financeAction: MobileFinanceAction },
) => void;

type HomeAction = {
  destination: MobileBusinessScreenName;
  description: string;
  financeAction?: MobileFinanceAction;
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
};

export function MobileWalletPinSecurity({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const session = useMobileSession();
  const theme = useNativeKitTheme();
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
  async function verifyAuthenticator() {
    const ticket = ++generation.current;
    setBusy(true);
    setMessage(null);
    try {
      const result = await session.proveBusinessTotp(code);
      if (result && mounted.current && generation.current === ticket)
        setProved(true);
    } catch (error) {
      if (mounted.current && generation.current === ticket)
        setMessage({
          text: error instanceof ApiError ? error.message : "Unable to verify authenticator.",
          tone: "danger",
        });
    } finally {
      if (mounted.current && generation.current === ticket) {
        setCode("");
        setBusy(false);
      }
    }
  }
  function savePin() {
    void run(
      () => reset
        ? session.resetWalletPin({ password, new_pin: newPin, confirmation })
        : session.changeWalletPin({ old_pin: oldPin, new_pin: newPin, confirmation }),
      "Wallet PIN updated. Other sessions were invalidated.",
    );
  }
  return (
    <BottomSheet
      visible={visible}
      title="Wallet PIN security"
      onClose={() => {
        erase();
        setMessage(null);
        onClose();
      }}
      size="large"
      footer={!proved ? (
        <Button
          fullWidth
          disabled={busy || !/^\d{6}$/.test(code)}
          loading={busy}
          onPress={() => void verifyAuthenticator()}
        >
          Verify authenticator for PIN security
        </Button>
      ) : (
        <Button
          fullWidth
          disabled={
            busy ||
            !/^\d{6}$/.test(newPin) ||
            newPin !== confirmation ||
            (reset ? !password : !/^\d{6}$/.test(oldPin))
          }
          loading={busy}
          onPress={savePin}
        >
          {reset ? "Reset Wallet PIN" : "Change Wallet PIN"}
        </Button>
      )}
    >
      <View style={{ gap: 16 }}>
      {!proved ? (
        <>
          <TOTPInput
            label="Authenticator code for PIN security"
            value={code}
            onChange={(value) =>
              setCode(value.replace(/[^0-9]/g, "").slice(0, 6))
            }
            disabled={busy}
          />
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
            <PasswordField
              label="Current Wallet PIN"
              value={oldPin}
              onChangeText={(value) =>
                setOldPin(value.replace(/[^0-9]/g, "").slice(0, 6))
              }
              keyboardType="number-pad"
              maxLength={6}
              editable={!busy}
              autoComplete="off"
            />
          )}
          <PasswordField
            label="New Wallet PIN"
            value={newPin}
            onChangeText={(value) =>
              setNewPin(value.replace(/[^0-9]/g, "").slice(0, 6))
            }
            keyboardType="number-pad"
            maxLength={6}
            editable={!busy}
            autoComplete="off"
          />
          <PasswordField
            label="Confirm new Wallet PIN"
            value={confirmation}
            onChangeText={(value) =>
              setConfirmation(value.replace(/[^0-9]/g, "").slice(0, 6))
            }
            keyboardType="number-pad"
            maxLength={6}
            editable={!busy}
            autoComplete="off"
          />
        </>
      )}
      {message ? (
        <InlineAlert
          tone={message.tone}
          message={message.text}
        />
      ) : null}
      </View>
    </BottomSheet>
  );
}

export function MobileBusinessHome({
  onNavigate,
}: {
  onNavigate?: MobileBusinessNavigation;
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
  onNavigate?: MobileBusinessNavigation;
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
  const [createOrganizationOpen, setCreateOrganizationOpen] = useState(false);
  const [createOrganizationStep, setCreateOrganizationStep] = useState<1 | 2 | 3>(1);
  const [showBalance, setShowBalance] = useState(true);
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
        const parentKind: Record<OrganizationKind, OrganizationKind | null> = {
          foundation: null,
          branch: "foundation",
          cbo: "branch",
          group: "cbo",
        };
        const defaults: Record<string, OrganizationKind> = {
          platform_admin: "foundation",
          foundation_admin: "branch",
          branch_admin: "cbo",
          cbo_admin: "group",
        };
        const availableKinds = (
          ["foundation", "branch", "cbo", "group"] as const
        ).filter(
          (value) =>
            result.session.capabilities.includes("organizations.create") &&
            (value === "foundation"
              ? result.session.role === "platform_admin"
              : result.organizations.some(
                  (organization) => organization.kind === parentKind[value],
                )),
        );
        const nextKind = availableKinds.includes(kind)
          ? kind
          : availableKinds.includes(defaults[result.session.role] ?? "group")
            ? defaults[result.session.role] ?? "group"
            : availableKinds[0] ?? "group";
        setKind(nextKind);
        setParent((currentParent) => {
          if (nextKind === "foundation") return null;
          const matchingParent = result.organizations.some(
            (organization) =>
              organization.id === currentParent &&
              organization.kind === parentKind[nextKind],
          );
          if (matchingParent) return currentParent;
          return result.organizations.some(
            (organization) =>
              organization.id === result.session.organization_id &&
              organization.kind === parentKind[nextKind],
          )
            ? result.session.organization_id
            : null;
        });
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
            label: "My goals",
            description: "View your goals and contributions.",
            destination: "grow",
            icon: "radio-button-on-outline",
          },
          {
            label: "My group",
            description: "Open your community workspace.",
            destination: "community",
            icon: "people-outline",
          },
          {
            label: "Invitations",
            description: "Review your group invitations.",
            destination: "community",
            icon: "mail-outline",
          },
          {
            label: "Statements",
            description: "Review wallet activity and statements.",
            destination: "finance",
            icon: "document-text-outline",
          },
          {
            label: "Deposit",
            description: "Add money with a secure M-Pesa prompt.",
            destination: "finance",
            financeAction: "deposit",
            icon: "add-outline",
          },
          {
            label: "Send",
            description: "Review and send a wallet transfer.",
            destination: "finance",
            financeAction: "transfer",
            icon: "send-outline",
          },
          {
            label: "Withdraw",
            description: "Review withdrawal details and fees.",
            destination: "finance",
            financeAction: "withdrawal",
            icon: "arrow-up-outline",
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
                  financeAction: "approvals" as const,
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
  const quickAccessActions = homeActions.filter(
    (action) =>
      action.financeAction === undefined || action.financeAction === "approvals",
  );
  const clientFinanceActions = homeActions.filter(
    (action) =>
      action.financeAction !== undefined && action.financeAction !== "approvals",
  );
  const clientFirstName = workspace?.profile?.first_name?.trim();
  const adminFirstName = workspace?.profile?.first_name?.trim();
  const adminWorkspaceKind = workspace?.organizations.find(
    (organization) => organization.id === workspace.session.organization_id,
  )?.kind ?? workspace?.organizations[0]?.kind;
  const adminWorkspaceEyebrow = workspace
    ? `${workspace.session.organization_name?.toUpperCase() ?? "YOUR ORGANIZATION"} · ${adminWorkspaceKind?.toUpperCase() ?? "PLATFORM"} WORKSPACE`
    : "HOME · WORKSPACE";
  const clientProfileName = [
    workspace?.profile?.first_name,
    workspace?.profile?.middle_name,
    workspace?.profile?.last_name,
  ]
    .filter((name): name is string => Boolean(name?.trim()))
    .join(" ");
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
      setCreateOrganizationOpen(false);
      setCreateOrganizationStep(1);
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
      workspaceName={
        workspace?.session.organization_name ??
        session.state.session?.organization_name
      }
      profileName={clientProfileName || undefined}
      onNavigate={onNavigate}
      title={
        session.audience === "client"
          ? `Good morning,\n${clientFirstName || "there"} 👋`
          : `You're making an impact, ${adminFirstName || "there"}.`
      }
      subtitle={
        session.audience === "client"
          ? "Here's what's happening with your money and community."
          : "An at-a-glance view of your people, funds and approvals."
      }
      eyebrow={session.audience === "client" ? clientHomeDateLabel() : adminWorkspaceEyebrow}
    >
      {workspace ? (
        <>
          {session.audience === "client" ? (
            <ClientWalletCard
              balance={financeOverview?.wallet.available_minor}
              financeUnavailable={financeUnavailable}
              onNavigate={onNavigate}
              actions={clientFinanceActions}
              workspaceName={workspace.session.organization_name ?? "Member account"}
            />
          ) : (
            <GradientBackground
              colors={["#194F42", "#123A34"]}
              radius={24}
              style={{ minHeight: 168, padding: 18, overflow: "hidden" }}
            >
              <PatternBackdrop
                pattern="topographic"
                intensity="ambient"
                opacity={0.035}
                colors={["#7FAF9D"]}
                mode="inherit"
                style={{ borderRadius: 24 }}
              />
              <View style={{ gap: 6 }}>
                <NKText
                  variant="label"
                  style={{ color: "#D5E9DD", letterSpacing: 1, textTransform: "uppercase" }}
                >
                  Community overview
                </NKText>
                <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6 }}>
                  <NKText variant="title" style={{ color: "#FFFFFF", fontSize: 34, lineHeight: 40 }}>
                    {workspace.organizations.length}
                  </NKText>
                  <NKText variant="label" style={{ color: "#E5F2EB" }}>
                    {workspace.organizations.length === 1 ? "organization" : "organizations"}
                  </NKText>
                </View>
                <NKText variant="caption" style={{ color: "#D5E9DD" }}>
                  in your authorized scope
                </NKText>
              </View>
            </GradientBackground>
          )}

          {canReadHomeFinance ? (
            <View style={{ gap: 12 }}>
              {session.audience === "admin" ? (
                <HomeSectionTitle title="Organization finances" />
              ) : null}
              {financeOverview ? (
                <View style={{ gap: 12 }}>
                  {session.audience === "admin" ? (
                    <MetricCard
                      label="Available balance"
                      value={formatHomeKes(financeOverview.wallet.available_minor)}
                    />
                  ) : null}
                  <View style={{ flexDirection: "row", gap: 8 }}>
                    {session.audience === "client" ? (
                      <>
                        <HomeFlowMetric
                          label="Money in"
                          value={`+ ${formatHomeKes(financeOverview.metrics.inflow_minor)}`}
                          direction="in"
                        />
                        <HomeFlowMetric
                          label="Money out"
                          value={`− ${formatHomeKes(financeOverview.metrics.outflow_minor)}`}
                          direction="out"
                        />
                      </>
                    ) : (
                      <>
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
                      </>
                    )}
                  </View>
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
            <HomeActionGrid
              actions={quickAccessActions}
              onNavigate={onNavigate}
              compact={session.audience === "client"}
            />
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
            <BottomSheet
              visible={showKyc}
              title="Identity documents"
              onClose={() => setShowKyc(false)}
              size="large"
            >
              <MobileKycSetup
                key={`${user}:${showKyc}`}
                sheetMode
                onClose={() => setShowKyc(false)}
              />
            </BottomSheet>
            <Button fullWidth variant="secondary" onPress={() => setShowSecurity(!showSecurity)}>
              {showSecurity ? "Hide PIN security" : "Wallet PIN security"}
            </Button>
            <MobileWalletPinSecurity
              key={user}
              visible={showSecurity}
              onClose={() => setShowSecurity(false)}
            />
          </View>

          {canCreate ? (
            availableKinds.length ? (
              <View style={{ gap: 12 }}>
                <HomeSectionHeader
                  title="Create organization"
                  description="Create the next level in your authorized hierarchy."
                />
                <Button
                  accessibilityLabel="Open organization creation"
                  accessibilityHint="Choose an organization type and complete the steps to create it."
                  fullWidth
                  variant="secondary"
                  onPress={() => {
                    setError(null);
                    setName("");
                    setCreateOrganizationStep(1);
                    setCreateOrganizationOpen(true);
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
      <BottomSheet
        visible={createOrganizationOpen}
        title="Create organization"
        onClose={() => {
          if (busy) return;
          setCreateOrganizationOpen(false);
          setCreateOrganizationStep(1);
        }}
        dismissible={!busy}
        size="large"
        footer={(
          <View style={{ flexDirection: "row", gap: 8 }}>
            {createOrganizationStep > 1 ? (
              <View style={{ flex: 1 }}>
                <Button
                  fullWidth
                  variant="secondary"
                  disabled={busy}
                  leading={<Ionicons name="chevron-back" size={16} color={theme.colors.primary} />}
                  onPress={() => setCreateOrganizationStep((step) => step === 3 ? 2 : 1)}
                >Back</Button>
              </View>
            ) : null}
            <View style={{ flex: 2 }}>
              <Button
                fullWidth
                loading={busy}
                trailing={createOrganizationStep === 3 || (kind === "foundation" && createOrganizationStep === 2)
                  ? undefined
                  : <Ionicons name="chevron-forward" size={16} color={theme.colors.onPrimary} />}
                disabled={
                  busy ||
                  (createOrganizationStep === 1 && !availableKinds.includes(kind)) ||
                  (createOrganizationStep === 2 && !name.trim()) ||
                  (createOrganizationStep === 3 && !validSelection)
                }
                onPress={() => {
                  if (createOrganizationStep === 1) setCreateOrganizationStep(2);
                  else if (createOrganizationStep === 2 && kind !== "foundation") setCreateOrganizationStep(3);
                  else void create();
                }}
              >{createOrganizationStep === 3 || (kind === "foundation" && createOrganizationStep === 2) ? "Create organization" : "Next"}</Button>
            </View>
          </View>
        )}
      >
        <View style={{ gap: 12 }}>
          <NKText variant="caption" tone="muted">{`Step ${createOrganizationStep} of ${kind === "foundation" ? 2 : 3}`}</NKText>
          {error ? <InlineAlert tone="danger" message={error} /> : null}
          {createOrganizationStep === 1 ? (
            <ToggleGroup
              label="Organization type"
              items={availableKinds.map((value) => ({ id: value, label: value }))}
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
          ) : createOrganizationStep === 2 ? (
            <TextField label="Organization name" value={name} onChangeText={setName} editable={!busy} maxLength={160} />
          ) : (
            <ScrollView style={{ maxHeight: 360 }} keyboardShouldPersistTaps="handled">
              <ToggleGroup
                label="Parent organization"
                items={(workspace?.organizations ?? [])
                  .filter((org) => org.kind === parentKind[kind])
                  .map((org) => ({ id: org.id, label: org.name }))}
                value={parent ?? ""}
                orientation="vertical"
                variant="soft"
                fullWidth
                disabled={busy}
                onChange={setParent}
              />
            </ScrollView>
          )}
        </View>
      </BottomSheet>
    </MobileBusinessShell>
  );
}

function HomeSectionTitle({ title }: { title: string }) {
  return <HomeSectionHeader title={title} />;
}

function ClientWalletCard({
  actions,
  balance,
  financeUnavailable,
  onNavigate,
  workspaceName,
}: {
  actions: HomeAction[];
  balance?: string;
  financeUnavailable: boolean;
  onNavigate?: MobileBusinessNavigation;
  workspaceName: string;
}) {
  const theme = useNativeKitTheme();
  const [visible, setVisible] = useState(true);
  return (
    <GradientBackground
      colors={["#194F42", "#123A34"]}
      radius={24}
      style={{ minHeight: 210, padding: 18, overflow: "hidden" }}
    >
      <PatternBackdrop
        pattern="topographic"
        intensity="ambient"
        opacity={0.035}
        colors={["#7FAF9D"]}
        mode="inherit"
        style={{ borderRadius: 24 }}
      />
      <View style={{ gap: 15 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Ionicons color="#E5F2EB" name="wallet-outline" size={17} />
            <NKText variant="label" style={{ color: "#E5F2EB", fontSize: 12 }}>
              Total wallet balance
            </NKText>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={visible ? "Hide wallet balance" : "Show wallet balance"}
            onPress={() => setVisible((current) => !current)}
            style={{ minWidth: 44, minHeight: 40, alignItems: "center", justifyContent: "center", borderRadius: 12, backgroundColor: "#FFFFFF20" }}
          >
            <Ionicons color="#F1FBF5" name={visible ? "eye-outline" : "eye-off-outline"} size={18} />
          </Pressable>
        </View>
        <View style={{ gap: 2 }}>
          <NKText variant="display" style={{ color: "#FFFFFF", fontSize: 31 }}>
            {visible
              ? balance
                ? formatHomeKes(balance)
                : financeUnavailable
                  ? "Balance unavailable"
                  : "Loading balance"
              : "••••••••"}
          </NKText>
          <NKText variant="caption" style={{ color: "#D5E9DD" }}>
            Personal wallet · {workspaceName}
          </NKText>
        </View>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {actions.map((action) => {
            if (!action.financeAction) return null;
            const primary = action.label === "Deposit";
            return (
              <Pressable
                key={action.label}
                accessibilityRole="button"
                accessibilityLabel={`${action.label}. ${action.description}`}
                onPress={() =>
                  onNavigate?.(action.destination, {
                    financeAction: action.financeAction!,
                  })
                }
                style={({ pressed }) => ({
                  flex: 1,
                  minHeight: 48,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 5,
                  borderRadius: 13,
                  borderWidth: primary ? 0 : 1,
                  borderColor: "#FFFFFF40",
                  backgroundColor: primary ? "#FBC65F" : "#FFFFFF1D",
                  opacity: pressed ? 0.78 : 1,
                })}
              >
                <Ionicons
                  color={primary ? "#143E34" : "#FFFFFF"}
                  name={action.icon}
                  size={16}
                />
                <NKText
                  variant="label"
                  style={{
                    color: primary ? "#143E34" : "#FFFFFF",
                    fontSize: 11,
                  }}
                >
                  {action.label}
                </NKText>
              </Pressable>
            );
          })}
        </View>
      </View>
    </GradientBackground>
  );
}

function HomeActionGrid({
  compact = false,
  actions,
  onNavigate,
}: {
  actions: HomeAction[];
  compact?: boolean;
  onNavigate?: MobileBusinessNavigation;
}) {
  const theme = useNativeKitTheme();
  const rows: HomeAction[][] = [];
  const columns = compact ? 4 : 2;
  for (let index = 0; index < actions.length; index += columns) {
    rows.push(actions.slice(index, index + columns));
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
        <View key={`home-actions-${index}`} style={{ flexDirection: "row", gap: compact ? 6 : 12 }}>
          {row.map((action) => (
            <View key={action.label} style={{ flex: 1 }}>
              <Card
                accessibilityHint={action.description}
                accessibilityLabel={action.label}
                onPress={
                  onNavigate
                    ? () =>
                        onNavigate(
                          action.destination,
                          action.financeAction
                            ? { financeAction: action.financeAction }
                            : undefined,
                        )
                    : undefined
                }
                padding={compact ? "xs" : "md"}
                variant="interactive"
              >
                <View style={compact ? { minHeight: 54, alignItems: "center", justifyContent: "center", gap: 4 } : { gap: 10, minHeight: 92 }}>
                  <View style={compact ? { width: 38, height: 38, borderRadius: 13, backgroundColor: theme.colors.inset, alignItems: "center", justifyContent: "center" } : undefined}>
                    <Ionicons
                      color={theme.colors.primary}
                      name={action.icon}
                      size={20}
                    />
                  </View>
                  <NKText variant="label" numberOfLines={1} style={compact ? { fontSize: 10 } : undefined}>
                    {action.label}
                  </NKText>
                  {!compact ? (
                    <NKText variant="caption" tone="muted">
                      {action.description}
                    </NKText>
                  ) : null}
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

function HomeFlowMetric({
  direction,
  label,
  value,
}: {
  direction: "in" | "out";
  label: string;
  value: string;
}) {
  const incoming = direction === "in";
  const iconColor = incoming ? "#236753" : "#B76B32";
  const iconBackground = incoming ? "#DDEFE5" : "#FDE9DA";
  return (
    <View style={{ flex: 1 }}>
      <Card variant="flat" padding="sm">
        <View style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8 }}>
          <View
            style={{
              width: 32,
              height: 32,
              borderRadius: 11,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: iconBackground,
            }}
          >
            <Ionicons
              color={iconColor}
              name={incoming ? "arrow-down-outline" : "arrow-up-outline"}
              size={17}
            />
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
            <NKText variant="caption" numberOfLines={1} tone="muted" style={{ fontSize: 10 }}>
              {label}
            </NKText>
            <NKText variant="label" numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 11 }}>
              {value.replace("KES ", "")}
            </NKText>
          </View>
        </View>
      </Card>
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

function clientHomeDateLabel(): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).formatToParts(new Date());
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${value("weekday")} · ${value("day")} ${value("month")}`.toUpperCase();
}
