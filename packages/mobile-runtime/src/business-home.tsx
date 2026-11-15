import { ApiError } from "@undugu/api";
import type {
  FinanceOverviewResponse,
  OrganizationKind,
  WorkspaceView,
} from "@undugu/contracts";
import { useEffect, useRef, useState } from "react";
import { AppState, Text, View } from "react-native";
import { typography } from "@undugu/design-tokens";
import {
  MobileActionTile,
  MobileButton,
  MobileDashboardLayout,
  MobileField,
  MobileFeatureState,
  MobileGradientCard,
  MobileHeading,
  MobileIconButton,
  MobileLoading,
  MobileNotice,
  MobileSectionTitle,
  MobileSurface,
  useMobileTheme,
  type MobileTab,
} from "@undugu/ui-kit";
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
  const [message, setMessage] = useState<string | null>(null);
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
        setMessage(success);
    } catch (error) {
      if (mounted.current && generation.current === ticket)
        setMessage(
          error instanceof ApiError
            ? error.message
            : "Unable to update security. Please retry.",
        );
    } finally {
      if (mounted.current && generation.current === ticket) {
        erase();
        setBusy(false);
      }
    }
  }
  return (
    <View style={{ gap: 16 }}>
      <MobileHeading
        title="Wallet PIN security"
        subtitle="A new authenticator check is required for every PIN change or reset."
      />
      {!proved ? (
        <>
          <MobileField
            label="Authenticator code for PIN security"
            value={code}
            onChangeText={(value) =>
              setCode(value.replace(/[^0-9]/g, "").slice(0, 6))
            }
            keyboardType="number-pad"
            maxLength={6}
            autoComplete="off"
            editable={!busy}
          />
          <MobileButton
            label="Verify authenticator for PIN security"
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
                    setMessage(
                      error instanceof ApiError
                        ? error.message
                        : "Unable to verify authenticator.",
                    );
                })
                .finally(() => {
                  if (mounted.current && generation.current === ticket) {
                    setCode("");
                    setBusy(false);
                  }
                });
            }}
          />
        </>
      ) : (
        <>
          <MobileButton
            label={reset ? "Use current PIN instead" : "Forgot current PIN"}
            disabled={busy}
            variant="secondary"
            onPress={() => {
              setReset(!reset);
              setOldPin("");
              setPassword("");
            }}
          />
          {reset ? (
            <MobileField
              label="Account password for PIN reset"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              editable={!busy}
            />
          ) : (
            <MobileField
              label="Current Wallet PIN"
              value={oldPin}
              onChangeText={(value) =>
                setOldPin(value.replace(/[^0-9]/g, "").slice(0, 6))
              }
              keyboardType="number-pad"
              maxLength={6}
              secureTextEntry
              editable={!busy}
            />
          )}
          <MobileField
            label="New Wallet PIN"
            value={newPin}
            onChangeText={(value) =>
              setNewPin(value.replace(/[^0-9]/g, "").slice(0, 6))
            }
            keyboardType="number-pad"
            maxLength={6}
            secureTextEntry
            editable={!busy}
          />
          <MobileField
            label="Confirm new Wallet PIN"
            value={confirmation}
            onChangeText={(value) =>
              setConfirmation(value.replace(/[^0-9]/g, "").slice(0, 6))
            }
            keyboardType="number-pad"
            maxLength={6}
            secureTextEntry
            editable={!busy}
          />
          <MobileButton
            label={reset ? "Reset Wallet PIN" : "Change Wallet PIN"}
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
          />
        </>
      )}
      {message ? <MobileNotice message={message} /> : null}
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
    return <MobileLoading label="Checking authorized session" />;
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
  const theme = useMobileTheme();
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
    return <MobileLoading label="Checking authorized session" />;
  return (
    <MobileDashboardLayout
      activeTab="home"
      audience={session.audience}
      headerAccessory={
        <MobileIconButton
          accessibilityLabel="Open notifications"
          icon="notifications-outline"
          onPress={onNavigate ? () => onNavigate("notifications") : undefined}
          variant="subtle"
        />
      }
      onNavigate={(tab) => onNavigate?.(tab)}
      title={
        session.audience === "client" ? "Welcome back" : "Workspace overview"
      }
      subtitle={
        session.audience === "client"
          ? "Your personal account and community in one place."
          : "Manage your organization within your assigned role and workspace."
      }
    >
      {workspace ? (
        <>
          <MobileGradientCard>
            <Text
              style={{
                color: theme.colors.heroText,
                fontFamily: typography.fonts.body,
                fontSize: 12,
                fontWeight: "700",
                textTransform: "uppercase",
                letterSpacing: 1,
              }}
            >
              {session.audience === "client"
                ? "Member home"
                : "Admin workspace"}
            </Text>
            {workspace.profile ? (
              <Text
                style={{
                  color: theme.colors.heroText,
                  fontFamily: typography.fonts.heading,
                  fontSize: 24,
                }}
              >
                {[
                  workspace.profile?.first_name,
                  workspace.profile?.middle_name,
                  workspace.profile?.last_name,
                ]
                  .filter(Boolean)
                  .join(" ")}
              </Text>
            ) : null}
            <Text
              style={{
                color: theme.colors.heroMuted,
                fontFamily: typography.fonts.body,
                fontSize: 14,
                lineHeight: 21,
              }}
            >
              {`${workspace.session.role.replaceAll("_", " ")} · ${workspace.session.organization_name ?? "Platform administration"}`}
            </Text>
            {session.audience === "client" ? (
              <View style={{ gap: 6 }}>
                <Text
                  style={{
                    color: theme.colors.heroMuted,
                    fontFamily: typography.fonts.body,
                    fontSize: 12,
                  }}
                >
                  PERSONAL WALLET
                </Text>
                <Text
                  style={{
                    color: theme.colors.heroText,
                    fontFamily: typography.fonts.heading,
                    fontSize: 20,
                  }}
                >
                  {financeOverview
                    ? formatHomeKes(financeOverview.wallet.available_minor)
                    : financeLoading
                      ? "Loading balance"
                      : "Balance unavailable"}
                </Text>
              </View>
            ) : null}
          </MobileGradientCard>
          {canReadHomeFinance ? (
            <>
              <MobileSectionTitle
                title={
                  session.audience === "client"
                    ? "Your money"
                    : "Organization finances"
                }
              />
              {financeOverview ? (
                <MobileSurface>
                  {session.audience === "admin" ? (
                    <Text
                      accessibilityRole="header"
                      style={{
                        color: theme.colors.text,
                        fontFamily: typography.fonts.heading,
                        fontSize: 24,
                      }}
                    >
                      {formatHomeKes(financeOverview.wallet.available_minor)}
                    </Text>
                  ) : null}
                  <Text
                    style={{
                      color: theme.colors.muted,
                      fontFamily: typography.fonts.body,
                    }}
                  >
                    {formatHomeKes(financeOverview.wallet.posted_minor)} posted · {formatHomeKes(financeOverview.wallet.held_minor)} reserved
                  </Text>
                  <Text
                    style={{
                      color: theme.colors.muted,
                      fontFamily: typography.fonts.body,
                    }}
                  >
                    Past {financeOverview.metrics.period_days} days · In {formatHomeKes(financeOverview.metrics.inflow_minor)} · Out {formatHomeKes(financeOverview.metrics.outflow_minor)}
                  </Text>
                  {financeOverview.items.length ? (
                    <View style={{ gap: 8, marginTop: 8 }}>
                      <Text
                        style={{
                          color: theme.colors.text,
                          fontFamily: typography.fonts.body,
                          fontWeight: "700",
                        }}
                      >
                        Recent activity
                      </Text>
                      {financeOverview.items.slice(0, 3).map((item) => (
                        <View key={item.entry_id} style={{ gap: 2 }}>
                          <Text
                            style={{
                              color: theme.colors.text,
                              fontFamily: typography.fonts.body,
                            }}
                          >
                            {item.operation.replaceAll(".", " ").replaceAll("_", " ")}
                          </Text>
                          <Text
                            style={{
                              color: theme.colors.muted,
                              fontFamily: typography.fonts.body,
                            }}
                          >
                            {item.direction === "credit" ? "+" : "−"}{formatHomeKes(item.amount_minor)}
                          </Text>
                        </View>
                      ))}
                    </View>
                  ) : null}
                  <MobileButton
                    label="View all finance activity"
                    variant="secondary"
                    onPress={() => onNavigate?.("finance")}
                  />
                </MobileSurface>
              ) : financeUnavailable ? (
                <MobileSurface>
                  <MobileNotice
                    tone="error"
                    message="Finance summary unavailable"
                  />
                  <MobileButton
                    label="Retry finance summary"
                    variant="secondary"
                    onPress={() => setFinanceRetry((current) => current + 1)}
                  />
                </MobileSurface>
              ) : financeLoading ? (
                <MobileLoading label="Loading finance summary" />
              ) : (
                <MobileFeatureState
                  kind="empty"
                  title="No wallet available"
                  description="Your authorized wallet summary will appear here when available."
                />
              )}
            </>
          ) : null}
          <MobileSectionTitle
            title={
              session.audience === "client"
                ? "Quick actions"
                : "Management actions"
            }
          />
          {session.audience === "client" ? (
            <View className="flex-row gap-2">
              <MobileActionTile
                description="Open the secure transfer flow in Finance."
                icon="arrow-up-outline"
                label="Send"
                onPress={() => onNavigate?.("finance")}
              />
              <MobileActionTile
                description="Open the M-Pesa withdrawal flow in Finance."
                icon="remove-outline"
                label="Withdraw"
                onPress={() => onNavigate?.("finance")}
              />
            </View>
          ) : session.audience === "admin" &&
            (financeRole === "cbo_admin" || financeRole === "group_leader") ? (
            <View className="flex-row gap-2">
              <MobileActionTile
                description="Review requests from your assigned organization wallet."
                icon="checkmark-circle-outline"
                label="Finance approvals"
                onPress={() => onNavigate?.("finance")}
              />
            </View>
          ) : !canCreate ? (
            <MobileFeatureState
              kind="empty"
              title="No quick actions for this scope"
              description="Available management actions depend on your assigned role and workspace."
            />
          ) : null}
          <MobileSectionTitle
            title={
              session.audience === "client"
                ? "Your community"
                : "Organizations in your scope"
            }
          />
          <MobileSurface>
            {workspace.organizations.length ? (
              workspace.organizations.map((org) => (
                <Text
                  key={org.id}
                  style={{
                    color: theme.colors.text,
                    fontFamily: typography.fonts.body,
                    fontSize: 14,
                    lineHeight: 21,
                  }}
                >{`${org.name} · ${org.kind}`}</Text>
              ))
            ) : (
              <Text
                style={{
                  color: theme.colors.muted,
                  fontFamily: typography.fonts.body,
                }}
              >
                No organizations are available in this workspace.
              </Text>
            )}
          </MobileSurface>
          <MobileSectionTitle title="Account security" />
          <MobileNotice
            message={`Identity documents: ${workspace.kyc.status.replaceAll("_", " ")} (optional)`}
          />
          <MobileButton
            label={
              showKyc ? "Hide identity documents" : "Manage identity documents"
            }
            variant="secondary"
            onPress={() => setShowKyc(!showKyc)}
          />
          {showKyc ? <MobileKycSetup key={user} /> : null}
          <MobileButton
            label={showSecurity ? "Hide PIN security" : "Wallet PIN security"}
            variant="secondary"
            onPress={() => setShowSecurity(!showSecurity)}
          />
          {showSecurity ? <MobileWalletPinSecurity key={user} /> : null}
          {canCreate ? (
            availableKinds.length ? (
              <View style={{ gap: 12 }}>
                <MobileHeading
                  title="Create organization"
                  subtitle="Create the next level in your authorized hierarchy."
                />
                {availableKinds.map((value) => (
                  <MobileButton
                    key={value}
                    label={`${value === kind ? "Selected: " : ""}${value}`}
                    disabled={busy}
                    variant="secondary"
                    onPress={() => {
                      setKind(value);
                      setParent(null);
                    }}
                  />
                ))}
                <MobileField
                  label="Organization name"
                  value={name}
                  onChangeText={setName}
                  editable={!busy}
                  maxLength={160}
                />
                {parentKind[kind] !== null
                  ? workspace.organizations
                      .filter((org) => org.kind === parentKind[kind])
                      .map((org) => (
                        <MobileButton
                          key={org.id}
                          label={`${parent === org.id ? "Selected parent: " : "Parent: "}${org.name}`}
                          disabled={busy}
                          variant="secondary"
                          onPress={() => setParent(org.id)}
                        />
                      ))
                  : null}
                <MobileButton
                  label="Create organization"
                  disabled={busy || !name.trim() || !validSelection}
                  loading={busy}
                  onPress={() => {
                    void create();
                  }}
                />
              </View>
            ) : (
              <MobileNotice message="No organization types are available in this workspace. Reload to check your current scope." />
            )
          ) : null}
        </>
      ) : null}
      {(error ?? session.error) ? (
        <MobileNotice message={error ?? session.error ?? ""} tone="error" />
      ) : null}
      <MobileButton
        label="Reload workspace"
        disabled={busy}
        variant="secondary"
        onPress={() => {
          void load();
        }}
      />
    </MobileDashboardLayout>
  );
}

function formatHomeKes(value: string): string {
  const amount = BigInt(value);
  const whole = (amount / 100n).toLocaleString("en-KE");
  const fraction = String(amount % 100n).padStart(2, "0");
  return `KES ${whole}.${fraction}`;
}
