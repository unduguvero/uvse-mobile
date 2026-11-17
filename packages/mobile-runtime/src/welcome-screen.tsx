import { Ionicons } from "@expo/vector-icons";
import { Button } from "@uvse/nativekit/components/buttons";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { BrandHeader } from "@uvse/nativekit/components/people";
import { useNativeKitMode, useNativeKitTheme } from "@uvse/nativekit/providers";
import type { ImageSourcePropType } from "react-native";
import { ScrollView, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export type MobileAudience = "admin" | "client";

export interface MobileWelcomeProps {
  audience: MobileAudience;
  onJoin: () => void;
  onResumeSetup: () => void;
  onSignIn: () => void;
  brandLogo?: ImageSourcePropType;
  brandLogoDark?: ImageSourcePropType;
}

const welcomeBenefits = [
  { icon: "shield-checkmark-outline", label: "Protected access" },
  { icon: "people-outline", label: "Connected community" },
  { icon: "scan-circle-outline", label: "Shared growth" },
] as const;

function CommunityGrowthArtwork({
  compact,
  dark,
  colors,
}: {
  compact: boolean;
  dark: boolean;
  colors: ReturnType<typeof useNativeKitTheme>["colors"];
}) {
  const backgroundColor = dark ? colors.secondary : colors.onSecondary;
  const artworkForeground = dark ? colors.foreground : colors.onPrimary;
  const iconColor = dark ? colors.onAccent : colors.onSecondary;
  return (
    <View
      accessible
      accessibilityLabel="Community growth illustration"
      accessibilityRole="image"
      testID="community-growth-artwork"
      style={{
        alignItems: "center",
        backgroundColor,
        borderRadius: 26,
        height: compact ? 136 : 188,
        justifyContent: "center",
        overflow: "hidden",
        width: "100%",
      }}
    >
      <View
        pointerEvents="none"
        style={{
          borderColor: artworkForeground,
          borderRadius: 100,
          borderWidth: 1,
          height: 148,
          left: -86,
          position: "absolute",
          top: 44,
          width: 148,
          opacity: 0.16,
        }}
      />
      <View
        pointerEvents="none"
        style={{
          borderColor: colors.accent,
          borderRadius: 130,
          borderWidth: 1,
          height: 238,
          position: "absolute",
          right: -66,
          top: 18,
          width: 238,
          opacity: 0.44,
        }}
      />
      <View
        pointerEvents="none"
        style={{
          borderColor: artworkForeground,
          borderRadius: 170,
          borderWidth: 1,
          height: 320,
          position: "absolute",
          right: -104,
          top: -32,
          width: 320,
          opacity: 0.08,
        }}
      />
      <View
        style={{
          alignItems: "center",
          backgroundColor: colors.accent,
          borderRadius: 28,
          height: compact ? 92 : 112,
          justifyContent: "center",
          transform: [{ rotate: "-8deg" }],
          width: compact ? 92 : 112,
        }}
      >
        <Ionicons
          color={iconColor}
          name="people-outline"
          size={compact ? 40 : 48}
        />
      </View>
      <Ionicons
        color={artworkForeground}
        name="sparkles-outline"
        size={25}
        style={{ position: "absolute", right: 36, top: 28 }}
      />
    </View>
  );
}

export function MobileWelcome({
  audience,
  brandLogo,
  brandLogoDark,
  onJoin,
  onResumeSetup,
  onSignIn,
}: MobileWelcomeProps) {
  const admin = audience === "admin";
  const theme = useNativeKitTheme();
  const dark = useNativeKitMode() === "dark";
  const insets = useSafeAreaInsets();
  const { height, width } = useWindowDimensions();
  const compact = height < 920 || width < 430;
  return (
    <Surface level="canvas" style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          gap: compact ? 12 : 24,
          paddingBottom: (compact ? 12 : 28) + insets.bottom,
          paddingHorizontal: compact ? 20 : 24,
          paddingTop: (compact ? 12 : 20) + insets.top,
        }}
        testID="mobile-welcome-scroll"
        keyboardShouldPersistTaps="handled"
      >
        <BrandHeader
          compact
          identity={{
            accessibilityLabel: `Undugu Vero ${admin ? "Admin" : "Client"} logo`,
            logo: brandLogo,
            logoDark: brandLogoDark,
            name: "Undugu Vero",
            tagline: `${admin ? "ADMIN" : "CLIENT"} · ACCOUNT SETUP`,
          }}
        />
        <View
          style={{
            flexGrow: 1,
            gap: compact ? 12 : 16,
            justifyContent: compact ? "flex-start" : "center",
          }}
        >
          <CommunityGrowthArtwork
            compact={compact}
            dark={dark}
            colors={theme.colors}
          />
          <View style={{ gap: compact ? 8 : 12 }}>
            <NKText
              style={{
                color: theme.colors.primary,
                letterSpacing: 1.4,
              }}
              variant="label"
            >
              BELONG · BUILD · FLOURISH
            </NKText>
            <NKText
              accessibilityRole="header"
              style={{
                fontSize: compact ? 32 : 36,
                lineHeight: compact ? 38 : 42,
              }}
              variant="display"
            >
              {"We grow better,\ntogether."}
            </NKText>
            <NKText tone="muted">
              Your money, your people, your goals — one trusted place for your
              community.
            </NKText>
          </View>
          <View
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              gap: compact ? 6 : 8,
            }}
          >
            {welcomeBenefits.map(({ icon, label }) => (
              <View
                key={label}
                style={{
                  alignItems: "center",
                  backgroundColor: theme.colors.surface,
                  borderColor: theme.colors.border,
                  borderRadius: 999,
                  borderWidth: 1,
                  flexDirection: "row",
                  gap: compact ? 4 : 6,
                  paddingHorizontal: compact ? 8 : 10,
                  paddingVertical: compact ? 6 : 8,
                }}
              >
                <Ionicons
                  color={theme.colors.primary}
                  name={icon}
                  size={compact ? 13 : 15}
                />
                <NKText
                  style={{
                    color: theme.colors.foreground,
                    fontSize: compact ? 12 : undefined,
                  }}
                  variant="caption"
                >
                  {label}
                </NKText>
              </View>
            ))}
          </View>
          <View style={{ gap: compact ? 8 : 12, paddingTop: compact ? 0 : 4 }}>
            <Button fullWidth onPress={onJoin}>
              {admin ? "Use a staff invitation" : "Join your community"}
            </Button>
            <Button fullWidth onPress={onSignIn} variant="outline">
              I already have an account
            </Button>
          </View>
        </View>
        <View style={{ alignItems: "center" }}>
          <Button onPress={onResumeSetup} variant="ghost">
            Resume setup
          </Button>
        </View>
      </ScrollView>
    </Surface>
  );
}
