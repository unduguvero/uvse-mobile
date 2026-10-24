import { Ionicons } from "@expo/vector-icons";
import { typography } from "@undugu/design-tokens";
import { Pressable, Text, View } from "react-native";
import { useMobileTheme } from "../foundation";

export type UiAppearanceMode = "system" | "light" | "dark";

const modes: ReadonlyArray<{ key: UiAppearanceMode; label: string }> = [
  { key: "system", label: "System" },
  { key: "light", label: "Light" },
  { key: "dark", label: "Dark" },
];

export function MobileAppearanceControl({
  error,
  mode,
  onModeChange,
}: {
  error: string | null;
  mode: UiAppearanceMode;
  onModeChange: (mode: UiAppearanceMode) => void;
}) {
  const theme = useMobileTheme();

  return (
    <View className="gap-2 rounded-control border border-radiantDawn bg-white p-3 dark:border-norfolkGreen dark:bg-norfolkGreen">
      <View className="flex-row gap-2">
        {modes.map((item) => {
          const selected = mode === item.key;
          return (
            <Pressable
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              className="min-h-11 flex-1 items-center justify-center rounded-xl border px-2"
              key={item.key}
              onPress={() => onModeChange(item.key)}
              style={{
                backgroundColor: selected
                  ? theme.colors.cardHighlight
                  : theme.colors.surface,
                borderColor: selected
                  ? theme.colors.primary
                  : theme.colors.border,
              }}
            >
              <Text
                className="text-sm text-basaltBlack dark:text-ivory"
                style={{
                  fontFamily: typography.fonts.body,
                  fontWeight: selected ? "700" : "500",
                }}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {error ? (
        <Text
          accessibilityRole="alert"
          className="text-xs leading-4 text-fieryGlow dark:text-pumpkinVapor"
          style={{ fontFamily: typography.fonts.body }}
        >
          {error}
        </Text>
      ) : null}
    </View>
  );
}
