import { MobileFeatureState, MobileSectionTitle, MobileSurface } from "@undugu/ui-kit";
import { Text } from "react-native";
import { typography } from "@undugu/design-tokens";
import { ClientTabScreen } from "../components/ClientTabScreen";

export default function ClientCommunityScreen() {
  return (
    <ClientTabScreen
      activeTab="community"
      subtitle="Stay connected to your CBO and Group."
      title="Community"
    >
      {(member) => (
        <>
          <MobileSurface>
            <MobileSectionTitle title="Your membership" />
            <Text
              className="text-base text-basaltBlack dark:text-ivory"
              style={{ fontFamily: typography.fonts.heading }}
            >
              {member.membership.cbo.name}
            </Text>
            {member.membership.group ? (
              <Text
                className="text-sm text-seaGrey dark:text-radiantDawn"
                style={{ fontFamily: typography.fonts.body }}
              >
                Group · {member.membership.group.name}
              </Text>
            ) : (
              <Text
                className="text-sm text-seaGrey dark:text-radiantDawn"
                style={{ fontFamily: typography.fonts.body }}
              >
                You are a direct CBO member and are not currently in a Group.
              </Text>
            )}
          </MobileSurface>
          <MobileFeatureState
            description="Member directories, invitations, MGR actions, group communications and announcements require scoped mobile APIs that are not currently available."
            kind="unavailable"
            title="Community tools are not available yet"
          />
          <MobileFeatureState
            description="Invitation status and pending invitations are not exposed to the Client app."
            kind="unavailable"
            title="Invitations are unavailable"
          />
        </>
      )}
    </ClientTabScreen>
  );
}
