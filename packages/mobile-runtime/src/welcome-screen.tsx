import { Button } from "@uvse/nativekit/components/buttons";
import { SlideIn } from "@uvse/nativekit/components/motion";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { useNativeKitMode, useNativeKitTheme } from "@uvse/nativekit/providers";
import { GradientBackground } from "@uvse/nativekit-charts";
import { Icon } from "@uvse/nativekit-icons";
import { PatternBackdrop } from "@uvse/nativekit-patterns";
import {
  ChevronRight,
  Sparkles,
  ShieldCheck,
  Target,
  Users,
} from "lucide-react-native";
import { ScrollView, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { OnboardingBrandBar } from "./onboarding-chrome";

export type MobileAudience = "admin" | "client";

export interface MobileWelcomeProps {
  audience: MobileAudience;
  onJoin: () => void;
  onSignIn: () => void;
}

const welcomeBenefits = [
  { icon: ShieldCheck, label: "Protected access" },
  { icon: Users, label: "Connected community" },
  { icon: Target, label: "Shared growth" },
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
  const backgroundColor = dark ? "#123A34" : "#0F5645";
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
        height: compact ? 189 : 220,
        justifyContent: "center",
        overflow: "hidden",
        width: "100%",
      }}
    >
      <GradientBackground
        colors={dark ? ["#1E6A54", "#083E34"] : ["#25775D", "#064638"]}
        radius={26}
        style={{
          position: "absolute",
          inset: 0,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <PatternBackdrop
          pattern="topographic"
          intensity="ambient"
          opacity={0.005}
          colors={[colors.accent, artworkForeground]}
          mode="inherit"
          style={{ borderRadius: 26 }}
        />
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
          style={{
            alignItems: "center",
            backgroundColor: colors.accent,
            borderRadius: 28,
            height: compact ? 112 : 122,
            justifyContent: "center",
            transform: [{ rotate: "-8deg" }],
            width: compact ? 112 : 122,
          }}
        >
          <Icon component={Users} color={iconColor} size={45} />
        </View>
        <View style={{ position: "absolute", right: 36, top: 28 }}>
          <Icon component={Sparkles} color={artworkForeground} size={24} />
        </View>
      </GradientBackground>
    </View>
  );
}

export function MobileWelcome({
  audience,
  onJoin,
  onSignIn,
}: MobileWelcomeProps) {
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
          gap: compact ? 21 : 24,
          paddingBottom: (compact ? 12 : 28) + insets.bottom,
          paddingHorizontal: compact ? 14 : 32,
          paddingTop: (compact ? 8 : 20) + insets.top,
        }}
        testID="mobile-welcome-scroll"
        keyboardShouldPersistTaps="handled"
      >
        <OnboardingBrandBar audience={audience} />
        <View
          style={{
            flexGrow: 1,
            gap: compact ? 18 : 16,
            justifyContent: compact ? "flex-start" : "center",
          }}
        >
          <View style={compact ? { marginBottom: 5 } : undefined}>
            <SlideIn>
              <CommunityGrowthArtwork
                compact={compact}
                dark={dark}
                colors={theme.colors}
              />
            </SlideIn>
          </View>
          <View
            style={{ gap: compact ? 4 : 12, marginBottom: compact ? -2 : 0 }}
          >
            <NKText
              style={{
                color: dark ? theme.colors.accent : theme.colors.primary,
                fontSize: compact ? 9 : undefined,
                letterSpacing: 1.4,
              }}
              variant="label"
            >
              BELONG · BUILD · FLOURISH
            </NKText>
            <View style={{ gap: compact ? 12 : 8 }}>
              <NKText
                accessibilityRole="header"
                style={{
                  fontSize: compact ? 30 : 36,
                  lineHeight: compact ? 36 : 42,
                }}
                variant="display"
              >
                {"We grow better,\n"}
                <NKText
                  style={{
                    color: theme.colors.primary,
                    fontSize: compact ? 30 : 36,
                    fontWeight: "700",
                    lineHeight: compact ? 36 : 42,
                  }}
                >
                  together.
                </NKText>
              </NKText>
              <NKText
                style={compact ? { fontSize: 12, lineHeight: 18 } : undefined}
                tone="muted"
              >
                Your money, your people, your goals — one trusted place for your
                community.
              </NKText>
            </View>
          </View>
          <View
            style={{
              marginTop: compact ? 2 : 0,
              flexDirection: "row",
              flexWrap: "wrap",
              gap: compact ? 8 : 8,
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
                <Icon
                  component={icon}
                  color={theme.colors.primary}
                  size={compact ? 13 : 15}
                />
                <NKText
                  style={{
                    color: theme.colors.foreground,
                    fontSize: compact ? 9 : undefined,
                  }}
                  variant="caption"
                >
                  {label}
                </NKText>
              </View>
            ))}
          </View>
          <View
            style={{
              gap: compact ? 11 : 12,
              marginTop: compact ? -7 : 0,
              paddingTop: compact ? 5 : 4,
            }}
          >
            <View style={{ borderRadius: 14, overflow: "hidden" }}>
              <GradientBackground
                colors={dark ? ["#1E6A54", "#083E34"] : ["#25775D", "#064638"]}
                style={{ position: "absolute", inset: 0 }}
              >
                <View />
              </GradientBackground>
              <Button
                accessibilityLabel="Join your community"
                fullWidth
                onPress={onJoin}
                style={{ backgroundColor: "transparent", borderColor: "transparent" }}
                trailing={
                  <Icon
                    component={ChevronRight}
                    color={theme.colors.onPrimary}
                    size={18}
                  />
                }
              >
                <NKText
                  style={{ color: theme.colors.onPrimary, fontSize: 12, fontWeight: "700" }}
                  variant="label"
                >
                  Join your community
                </NKText>
              </Button>
            </View>
            <Button
              accessibilityLabel="I already have an account"
              fullWidth
              onPress={onSignIn}
              tone="neutral"
              variant="outline"
            >
              <NKText
                style={{ color: theme.colors.foreground, fontSize: 12, fontWeight: "700" }}
                variant="label"
              >
                I already have an account
              </NKText>
            </Button>
          </View>
        </View>
      </ScrollView>
    </Surface>
  );
}
