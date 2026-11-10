import { ApiError } from "@undugu/api";
import type { OwnSessionResponse, WorkspaceView } from "@undugu/contracts";
import { typography } from "@undugu/design-tokens";
import { useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import {
  MobileActionTile,
  MobileAppearanceControl,
  MobileButton,
  MobileDashboardLayout,
  MobileFeatureState,
  MobileIconButton,
  MobileLoading,
  MobileNotice,
  MobileSectionTitle,
  MobileSettingsRow,
  MobileSurface,
  useMobileTheme,
} from "@undugu/ui-kit";
import { useMobileAppearance } from "./appearance";
import {
  MobileBusinessHome,
  MobileWalletPinSecurity,
  type MobileBusinessDestination,
  type MobileBusinessScreenName,
} from "./business-home";
import { MobileKycSetup } from "./kyc-setup";
import { useMobileSession } from "./session";

export function MobileBusinessScreen({
  audience,
  screen,
  onNavigate,
}: {
  audience: "client" | "admin";
  screen: MobileBusinessScreenName;
  onNavigate: (screen: MobileBusinessDestination) => void;
}) {
  const session = useMobileSession();
  if (
    session.audience !== audience ||
    session.state.kind !== "business" ||
    session.state.audience !== audience ||
    session.state.session?.audience !== audience
  )
    return <MobileLoading label="Checking authorized session" />;
  if (screen === "home") return <MobileBusinessHome onNavigate={onNavigate} />;
  return (
    <BusinessPage
      key={`${audience}:${session.state.session.session_id}:${screen}`}
      screen={screen}
      onNavigate={onNavigate}
    />
  );
}

function AppearancePreferences() {
  const appearance = useMobileAppearance();
  return (
    <MobileAppearanceControl
      error={appearance.error}
      mode={appearance.mode}
      onModeChange={appearance.setMode}
    />
  );
}

function SettingsContent({
  onNavigate,
}: {
  onNavigate: (screen: MobileBusinessDestination) => void;
}) {
  const { audience } = useMobileSession();
  return (
    <>
      {audience === "admin" ? (
        <>
          <MobileSectionTitle title="Workspace" />
          <MobileSettingsRow
            label="Switch workspace"
            description="Sign in again to choose another workspace"
            icon="swap-horizontal-outline"
            onPress={() => onNavigate("switch-workspace")}
          />
        </>
      ) : null}
      <MobileSectionTitle
        title={audience === "admin" ? "Profile and security" : "Profile"}
      />
      {audience === "client" ? (
        <MobileSettingsRow
          label="Profile details"
          description="Personal details and identity documents"
          icon="person-outline"
          onPress={() => onNavigate("account")}
        />
      ) : null}
      <MobileSettingsRow
        label={
          audience === "admin" ? "Personal account" : "Account and privacy"
        }
        description="Your personal account and identity documents"
        icon="person-outline"
        onPress={() => onNavigate("account")}
      />
      {audience === "client" ? <MobileSectionTitle title="Security" /> : null}
      <MobileSettingsRow
        label="Wallet PIN"
        description="Change your individual transaction PIN"
        icon="key-outline"
        onPress={() => onNavigate("wallet-pin")}
      />
      <MobileSettingsRow
        label="Security and devices"
        description="Review active sessions and protect your sign-in"
        icon="shield-checkmark-outline"
        onPress={() => onNavigate("security")}
      />
      <MobileSectionTitle title="Preferences" />
      <MobileSurface>
        <AppearancePreferences />
      </MobileSurface>
      <MobileSettingsRow
        label="Notifications"
        description="Notices and community announcements"
        icon="notifications-outline"
        onPress={() => onNavigate("notifications")}
      />
      <MobileSectionTitle title="Support" />
      <MobileFeatureState
        kind="unavailable"
        title="In-app support is not available yet"
        description="Help and support tools will appear here when available."
      />
    </>
  );
}

function FinanceContent() {
  const { audience, state } = useMobileSession();
  const theme = useMobileTheme();
  const actions =
    audience === "client"
      ? ([
          { label: "Send", icon: "arrow-up-outline" },
          { label: "Request", icon: "arrow-down-outline" },
          { label: "Deposit", icon: "add-outline" },
          { label: "Withdraw", icon: "remove-outline" },
        ] as const)
      : ([
          { label: "Transfer", icon: "arrow-up-outline" },
          { label: "Deposit", icon: "add-outline" },
          { label: "Withdraw", icon: "remove-outline" },
          { label: "MGR", icon: "people-outline" },
        ] as const);
  return (
    <>
      {audience === "admin" && state.kind === "business" ? (
        <Text
          style={{
            color: theme.colors.text,
            fontFamily: typography.fonts.body,
          }}
        >
          {state.session?.organization_name ?? "Platform administration"}
        </Text>
      ) : null}
      <MobileSectionTitle
        title={audience === "client" ? "Financial actions" : "Scoped actions"}
      />
      <View className="gap-3">
        {[0, 2].map((offset) => (
          <View className="flex-row gap-3" key={offset}>
            {actions.slice(offset, offset + 2).map((action) => (
              <MobileActionTile
                key={action.label}
                {...action}
                description="Not available yet"
                disabled
              />
            ))}
          </View>
        ))}
      </View>
      <MobileFeatureState
        kind="unavailable"
        title="Financial services are not available yet"
        description="Transfers, deposits, withdrawals and transaction history will appear here when available."
      />
    </>
  );
}

function MobileSessionManagement() {
  const session = useMobileSession();
  const theme = useMobileTheme();
  const [items, setItems] = useState<OwnSessionResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const generation = useRef(0);
  const currentId =
    session.state.kind === "business"
      ? session.state.session?.session_id
      : undefined;
  async function load() {
    const ticket = ++generation.current;
    setLoading(true);
    setError(null);
    try {
      const result = await session.readOwnSessions();
      if (ticket === generation.current && result) setItems(result.items);
    } catch (failure) {
      if (ticket === generation.current)
        setError(
          failure instanceof ApiError
            ? failure.message
            : "Unable to load your sign-in sessions. Retry when you have a connection.",
        );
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
  async function revoke(id: string) {
    setBusyId(id);
    setError(null);
    try {
      await session.revokeSession(id);
      await load();
    } catch (failure) {
      setError(
        failure instanceof ApiError
          ? failure.message
          : "Unable to revoke this session. Retry when you have a connection.",
      );
    } finally {
      setBusyId(null);
    }
  }
  const activeCount = items.filter((item) => item.status === "active").length;
  return (
    <View style={{ gap: 16 }}>
      <MobileSectionTitle title="Your sign-in sessions" />
      <Text
        style={{
          color: theme.colors.muted,
          fontFamily: typography.fonts.body,
          fontSize: 13,
          lineHeight: 19,
        }}
      >
        Review devices that have signed in to this account. Revoking a device
        ends its access.
      </Text>
      {error ? (
        <MobileFeatureState
          kind="error"
          title="Session information unavailable"
          description={error}
          onRetry={() => {
            void load();
          }}
        />
      ) : null}
      {loading ? (
        <MobileFeatureState
          kind="loading"
          title="Loading sessions"
          description="Checking the sessions registered for this account."
        />
      ) : null}
      {!loading && !error && items.length === 0 ? (
        <MobileFeatureState
          kind="empty"
          title="No active business sessions"
          description="There are no business sessions to show for this account."
        />
      ) : null}
      {items.map((item) => {
        const isCurrent = item.session_id === currentId;
        return (
          <MobileSurface key={item.session_id}>
            <Text
              style={{
                color: theme.colors.text,
                fontFamily: typography.fonts.heading,
                fontSize: 17,
              }}
            >
              {isCurrent
                ? "This device"
                : (item.device_label ??
                  (item.device_platform
                    ? `${item.device_platform} device`
                    : "Signed-in device"))}
            </Text>
            <Text
              style={{
                color: theme.colors.muted,
                fontFamily: typography.fonts.body,
                fontSize: 13,
              }}
            >
              {`${item.status.replaceAll("_", " ")} · ${item.audience === "client" ? "Client" : "Admin"} · ${new Date(item.created_at).toLocaleDateString()}`}
            </Text>
            {item.status === "active" && !isCurrent ? (
              <MobileButton
                label="Revoke session"
                variant="secondary"
                loading={busyId === item.session_id}
                disabled={busyId !== null && busyId !== item.session_id}
                onPress={() => {
                  void revoke(item.session_id);
                }}
              />
            ) : null}
          </MobileSurface>
        );
      })}
      {activeCount > 1 ? (
        <MobileButton
          label="Sign out on all devices"
          variant="secondary"
          loading={busyId === "all"}
          disabled={busyId !== null}
          onPress={() => {
            setBusyId("all");
            setError(null);
            void session
              .logoutAllSessions()
              .catch((failure: unknown) => {
                setError(
                  failure instanceof ApiError
                    ? failure.message
                    : "Unable to end all sessions. Retry when you have a connection.",
                );
              })
              .finally(() => setBusyId(null));
          }}
        />
      ) : null}
      <MobileNotice message="Session details come from the account API. This screen does not expose access or refresh tokens." />
    </View>
  );
}

function BusinessPage({
  screen,
  onNavigate,
}: {
  screen: Exclude<MobileBusinessScreenName, "home">;
  onNavigate: (screen: MobileBusinessDestination) => void;
}) {
  const session = useMobileSession();
  const theme = useMobileTheme();
  const [workspace, setWorkspace] = useState<WorkspaceView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showKyc, setShowKyc] = useState(false);
  const generation = useRef(0);
  const needsWorkspace = screen === "community" || screen === "account";
  async function load() {
    const ticket = ++generation.current;
    setError(null);
    try {
      const result = await session.readWorkspace();
      if (result && ticket === generation.current) setWorkspace(result);
    } catch (failure) {
      if (ticket === generation.current)
        setError(
          failure instanceof ApiError
            ? failure.message
            : "Unable to load your account. Please retry.",
        );
    }
  }
  useEffect(() => {
    if (needsWorkspace) void load();
    return () => {
      generation.current++;
    };
  }, [needsWorkspace, session.services]);
  const titles = {
    finance: "Finance",
    community: "Community",
    grow: "Grow",
    settings: "Settings",
    notifications: "Notifications",
    account: "Personal account",
    "wallet-pin": "Wallet PIN",
    security: "Security and devices",
  };
  const subtitles = {
    finance:
      session.audience === "client"
        ? "Manage your personal financial actions."
        : "Finance information stays within your active management scope.",
    community:
      session.audience === "client"
        ? "Stay connected to your community."
        : "View and manage organizations inside your assigned scope.",
    grow:
      session.audience === "client"
        ? "Explore savings, investment and lending opportunities."
        : "Scoped growth and investment programs.",
    settings:
      session.audience === "client"
        ? "Manage your personal account and app preferences."
        : "Manage your staff workspace and personal account.",
    notifications:
      session.audience === "client"
        ? "Notifications and community announcements."
        : "Scoped notices and communications.",
    account: "Your personal details and optional identity documents.",
    "wallet-pin": "Protect your individual transactions.",
    security: "Review your active sign-in sessions.",
  };
  return (
    <MobileDashboardLayout
      activeTab={
        screen === "notifications" ||
        screen === "account" ||
        screen === "wallet-pin" ||
        screen === "security"
          ? "settings"
          : screen
      }
      audience={session.audience}
      title={titles[screen]}
      subtitle={subtitles[screen]}
      onNavigate={onNavigate}
      headerAccessory={
        <MobileIconButton
          accessibilityLabel="Open notifications"
          icon="notifications-outline"
          variant="subtle"
          onPress={() => onNavigate("notifications")}
        />
      }
    >
      {screen === "notifications" ||
      screen === "account" ||
      screen === "wallet-pin" ||
      screen === "security" ? (
        <View className="items-start">
          <MobileIconButton
            accessibilityLabel="Back to Settings"
            icon="arrow-back-outline"
            label="Back"
            onPress={() => onNavigate("settings")}
          />
        </View>
      ) : null}
      {screen === "finance" ? <FinanceContent /> : null}
      {screen === "settings" ? (
        <SettingsContent onNavigate={onNavigate} />
      ) : null}
      {screen === "grow" ? (
        <MobileFeatureState
          kind="coming-soon"
          title="Grow is coming soon"
          description="Savings, investment and lending opportunities will appear here when available."
        />
      ) : null}
      {screen === "notifications" ? (
        <MobileFeatureState
          kind="unavailable"
          title="Notifications are not available yet"
          description="Your notices and announcements will appear here when this feature is available."
        />
      ) : null}
      {screen === "wallet-pin" ? <MobileWalletPinSecurity /> : null}
      {screen === "security" ? <MobileSessionManagement /> : null}
      {needsWorkspace ? (
        error ? (
          <MobileFeatureState
            kind="error"
            title="Unable to load your account"
            description={error}
            onRetry={() => {
              void load();
            }}
          />
        ) : !workspace ? (
          <MobileFeatureState
            kind="loading"
            title="Loading your account"
            description="Checking your current account and organization scope."
          />
        ) : (
          <>
            <MobileSectionTitle
              title={
                screen === "account"
                  ? "Profile"
                  : session.audience === "client"
                    ? "Your membership"
                    : "Current scope"
              }
            />
            <MobileSurface>
              {screen === "account" && workspace.profile ? (
                <Text
                  style={{
                    color: theme.colors.text,
                    fontFamily: typography.fonts.heading,
                    fontSize: 20,
                  }}
                >
                  {[
                    workspace.profile.first_name,
                    workspace.profile.middle_name,
                    workspace.profile.last_name,
                  ]
                    .filter(Boolean)
                    .join(" ")}
                </Text>
              ) : null}
              {screen === "account" && workspace.profile ? (
                <Text
                  style={{
                    color: theme.colors.muted,
                    fontFamily: typography.fonts.body,
                  }}
                >
                  {workspace.profile.phone}
                </Text>
              ) : null}
              <Text
                style={{
                  color: theme.colors.text,
                  fontFamily: typography.fonts.body,
                }}
              >
                {workspace.session.organization_name ??
                  "Platform administration"}
              </Text>
              <Text
                style={{
                  color: theme.colors.muted,
                  fontFamily: typography.fonts.body,
                }}
              >
                {workspace.session.role.replaceAll("_", " ")}
              </Text>
            </MobileSurface>
            {screen === "account" ? (
              <>
                <MobileSectionTitle title="Identity documents" />
                <MobileSurface>
                  <Text
                    style={{
                      color: theme.colors.text,
                      fontFamily: typography.fonts.body,
                    }}
                  >
                    Status: {workspace.kyc.status.replaceAll("_", " ")}{" "}
                    (optional)
                  </Text>
                  <MobileButton
                    label={
                      showKyc
                        ? "Hide identity documents"
                        : "Manage identity documents"
                    }
                    variant="secondary"
                    onPress={() => setShowKyc(!showKyc)}
                  />
                </MobileSurface>
                {showKyc ? <MobileKycSetup /> : null}
                <MobileFeatureState
                  kind="unavailable"
                  title="Account and privacy tools"
                  description="Additional account editing and deletion tools are not available in this app yet."
                />
              </>
            ) : (
              <>
                <MobileSectionTitle title="Organizations" />
                <MobileSurface>
                  {workspace.organizations.length ? (
                    workspace.organizations.map((organization) => (
                      <Text
                        key={organization.id}
                        style={{
                          color: theme.colors.text,
                          fontFamily: typography.fonts.body,
                          lineHeight: 22,
                        }}
                      >
                        {organization.name} · {organization.kind}
                      </Text>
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
                <MobileSectionTitle title="People and announcements" />
                <MobileFeatureState
                  kind="unavailable"
                  title="Community tools are not available yet"
                  description="Member directories and community announcements will appear here when available."
                />
              </>
            )}
          </>
        )
      ) : null}
    </MobileDashboardLayout>
  );
}
