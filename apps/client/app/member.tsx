import { MobileActionTile, MobileDashboardValue, MobileFeatureState, MobileGradientCard, MobileNotice, MobileSectionTitle, MobileSurface } from "@undugu/ui-kit";
import { useMobileSession } from "@undugu/mobile-runtime";
import { router, type Href } from "expo-router";
import { ClientTabScreen } from "../components/ClientTabScreen";
import { Pressable, Text, View } from "react-native";
import { typography } from "@undugu/design-tokens";

export default function ClientMemberScreen() {
  const { error } = useMobileSession();
  return (
    <ClientTabScreen
      activeTab="home"
      subtitle="Your wallet, recent activity and community savings in one place."
      title="Welcome back"
    >
      {(member) => {
        const { membership, profile } = member;
        const fullName = `${profile.first_name ?? ""} ${profile.last_name ?? ""}`.trim();
        return (
          <>
            {error ? <MobileNotice message={error} tone="error" /> : null}
            <MobileGradientCard className="gap-5">
              <View className="flex-row items-center justify-between">
                <Text
                  className="text-xs uppercase tracking-widest text-radiantDawn"
                  style={{ fontFamily: typography.fonts.body, fontWeight: "700" }}
                >
                  Personal wallet
                </Text>
                <Text
                  className="rounded-full bg-white/15 px-3 py-1 text-xs text-ivory"
                  style={{ fontFamily: typography.fonts.body, fontWeight: "700" }}
                >
                  KES
                </Text>
              </View>
              <MobileDashboardValue
                label={fullName ? `Welcome, ${fullName}` : "Available balance"}
                value="Wallet balance unavailable"
              />
              <Text
                className="text-sm leading-5 text-radiantDawn"
                style={{ fontFamily: typography.fonts.body }}
              >
                A live personal wallet balance will appear here when the
                authenticated mobile wallet API is available.
              </Text>
            </MobileGradientCard>

            <View className="gap-3">
              <MobileSectionTitle title="Quick actions" />
              <View className="flex-row gap-3">
                <MobileActionTile
                  description="Unavailable on mobile"
                  icon="arrow-up-outline"
                  label="Send"
                />
                <MobileActionTile
                  description="Unavailable on mobile"
                  icon="arrow-down-outline"
                  label="Request"
                />
                <MobileActionTile
                  description="Unavailable on mobile"
                  icon="add-outline"
                  label="Deposit"
                />
              </View>
            </View>

            <View className="gap-3">
              <MobileSectionTitle action="Your community" title="Membership" />
              <MobileSurface>
                <Text
                  className="text-base text-basaltBlack dark:text-ivory"
                  style={{ fontFamily: typography.fonts.heading }}
                >
                  {membership.group
                    ? membership.group.name
                    : membership.cbo.name}
                </Text>
                <Text
                  className="text-sm leading-5 text-seaGrey dark:text-radiantDawn"
                  style={{ fontFamily: typography.fonts.body }}
                >
                  {membership.group
                    ? `Group member in ${membership.cbo.name}`
                    : "Direct CBO membership"}
                </Text>
              </MobileSurface>
            </View>

            <View className="gap-3">
              <MobileSectionTitle title="Recent activity" />
              <MobileFeatureState
                description="Your recent wallet transactions will appear here when mobile transaction history is enabled."
                kind="unavailable"
                title="Activity is not available yet"
              />
            </View>

            <View className="gap-3">
              <MobileSectionTitle title="Community savings" />
              <MobileFeatureState
                description="CBO and Branch savings and shareholding totals are not exposed to the Client app yet."
                kind="unavailable"
                title="Savings totals are unavailable"
              />
            </View>

            <View className="flex-row gap-3">
              <Pressable
                accessibilityRole="link"
                className="min-h-12 flex-1 items-center justify-center rounded-control bg-emeraldGreen px-4 py-3"
                onPress={() => router.push("/finance" as Href)}
              >
                <Text
                  className="text-sm text-white"
                  style={{ fontFamily: typography.fonts.body, fontWeight: "700" }}
                >
                  Open Finance
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="link"
                className="min-h-12 flex-1 items-center justify-center rounded-control border border-radiantDawn bg-white px-4 py-3 dark:border-norfolkGreen dark:bg-norfolkGreen"
                onPress={() => router.push("/community" as Href)}
              >
                <Text
                  className="text-sm text-basaltBlack dark:text-ivory"
                  style={{ fontFamily: typography.fonts.body, fontWeight: "700" }}
                >
                  View Community
                </Text>
              </Pressable>
            </View>
          </>
        );
      }}
    </ClientTabScreen>
  );
}
