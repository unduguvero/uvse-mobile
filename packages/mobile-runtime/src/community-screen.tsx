import type { AdminCommunityResponse, ClientCommunityResponse } from "@undugu/contracts";
import { typography } from "@undugu/design-tokens";
import { useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import {
  MobileButton,
  MobileFeatureState,
  MobileSectionTitle,
  MobileSurface,
  useMobileTheme,
} from "@undugu/ui-kit";
import type { MobileBusinessDestination } from "./business-home";
import { useMobileSession } from "./session";

type CommunityTab = "My Community" | "Members" | "Invitations" | "Updates";

export function MobileCommunityScreen({
  onNavigate,
}: {
  onNavigate: (screen: MobileBusinessDestination) => void;
}) {
  const session = useMobileSession();
  const theme = useMobileTheme();
  const [data, setData] = useState<ClientCommunityResponse | AdminCommunityResponse | null>(null);
  const [tab, setTab] = useState<CommunityTab>("My Community");
  const [cursor, setCursor] = useState<string | undefined>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState<ClientCommunityResponse | null>(null);
  const generation = useRef(0);
  const isClient = session.audience === "client";

  async function load(nextCursor?: string) {
    const ticket = ++generation.current;
    setLoading(true);
    setError(null);
    try {
      const result = await session.readCommunity(nextCursor, 50);
      if (ticket !== generation.current || !result) return;
      setData(result);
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
        return ["Branches", "CBOs", "People", "Staff", "Invitations"];
      case "branch_admin":
        return ["CBOs", "People", "Invitations", "Staff"];
      case "cbo_admin":
        return ["Groups", "Members", "Invitations", "Approvals"];
      case "group_leader":
        return ["Members", "Invitations", "Requests", "Group"];
    }
  })();
  const tabs = (isClient ? clientTabs : adminTabs) as string[];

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
        <ClientCommunityContent data={page ?? data} tab={tab} label={label} load={load} />
      ) : null}
      {!isClient && data && "role" in data ? (
        <AdminCommunityContent
          data={data}
          tab={tab}
          label={label}
          canInvite={session.state.kind === "business" && session.state.session?.capabilities.includes("invitations.create") === true}
          onInvite={() => onNavigate("invite-member")}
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
}: {
  data: ClientCommunityResponse;
  tab: CommunityTab;
  label: (text: string, muted?: boolean) => React.ReactNode;
  load: (cursor?: string) => Promise<void>;
}) {
  if (tab === "My Community")
    return (
      <>
        <MobileSectionTitle title="My membership" />
        <MobileSurface>
          {label(data.cbo.name)}
          {label("Community based organization", true)}
          {data.group ? <>{label(data.group.name)}{label("My group", true)}</> : label("Not currently in a Group", true)}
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
  return (
    <MobileFeatureState
      kind="unavailable"
      title={tab === "Invitations" ? "Invitation inbox is not available yet" : "Community updates are not available yet"}
      description={tab === "Invitations" ? "This FastAPI release does not yet provide Client invitation listing or response actions." : "There is no Client-audience community updates API yet."}
    />
  );
}

function AdminCommunityContent({
  data,
  tab,
  label,
  canInvite,
  onInvite,
}: {
  data: AdminCommunityResponse;
  tab: string;
  label: (text: string, muted?: boolean) => React.ReactNode;
  canInvite: boolean;
  onInvite: () => void;
}) {
  const isOrganizationTab = ["Organizations", "Branches", "CBOs", "Groups", "Group"].includes(tab);
  if (isOrganizationTab) {
    const kind = tab === "Branches" ? "branch" : tab === "CBOs" ? "cbo" : tab === "Groups" || tab === "Group" ? "group" : undefined;
    const rows = data.organizations.filter((organization) => !kind || organization.kind === kind);
    return (
      <>
        <MobileSectionTitle title={data.scope ? `${data.scope.name} · ${data.role.replaceAll("_", " ")}` : "Platform administration"} />
        {rows.length ? <MobileSurface>{rows.map((organization) => <View key={organization.id}>{label(organization.name)}{label(organization.kind.replaceAll("_", " "), true)}</View>)}</MobileSurface> : <MobileFeatureState kind="empty" title="No organizations in this scope" description="No active descendant organizations are available to this assignment." />}
        {canInvite ? <MobileButton label="Manage invitations" variant="secondary" onPress={onInvite} /> : null}
      </>
    );
  }
  if (tab === "Invitations" && canInvite)
    return <MobileButton label="Open invitation management" variant="secondary" onPress={onInvite} />;
  return (
    <MobileFeatureState
      kind="unavailable"
      title={`${tab} is not available yet`}
      description="This FastAPI release does not yet provide the scoped people, membership lifecycle, approval, or staff operations required for this view. No changes can be made here."
    />
  );
}
