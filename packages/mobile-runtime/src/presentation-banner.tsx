import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export function PresentationBanner() {
  const { top } = useSafeAreaInsets();
  if (process.env.EXPO_PUBLIC_UVSE_PRESENTATION !== "1") return null;

  return (
    <View style={[styles.banner, { paddingTop: top + 4 }]}>
      <Text style={styles.label}>Staging demo · Synthetic balances</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    alignItems: "center",
    backgroundColor: "#53350F",
    paddingBottom: 4,
    paddingHorizontal: 12,
  },
  label: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "600",
    textAlign: "center",
  },
});
