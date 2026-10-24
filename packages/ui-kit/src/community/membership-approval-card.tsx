import { Text, View } from "react-native";
import { MobileButton, useMobileTheme } from "../foundation";

export function MobileMembershipApprovalCard({
  busy,
  disabled,
  displayName,
  invitationScopeType,
  onApprove,
}: {
  busy: boolean;
  disabled: boolean;
  displayName: string;
  invitationScopeType: "cbo" | "group";
  onApprove: () => void;
}) {
  const theme = useMobileTheme();

  return (
    <View
      style={{
        borderBottomColor: theme.colors.border,
        borderBottomWidth: 1,
        gap: 10,
        paddingVertical: 16,
      }}
    >
      <Text
        style={{
          color: theme.colors.text,
          fontSize: 17,
          fontWeight: "600",
        }}
      >
        {displayName}
      </Text>
      <Text style={{ color: theme.colors.muted }}>
        {invitationScopeType === "group"
          ? "Invited to a Group"
          : "Invited directly to the CBO"}
      </Text>
      <MobileButton
        disabled={disabled}
        label={busy ? "Approving…" : "Approve membership"}
        loading={busy}
        onPress={onApprove}
      />
    </View>
  );
}
