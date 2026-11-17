import { Button } from "@uvse/nativekit/components/buttons";
import { useToast } from "@uvse/nativekit/components/feedback";
import { TextField } from "@uvse/nativekit/components/inputs";
import { Card, NKText } from "@uvse/nativekit/components/layouts";
import { useNativeKitTheme } from "@uvse/nativekit/providers";
import { useState } from "react";
import { Modal, Pressable, ScrollView, View } from "react-native";
import { useMobileAppearance } from "./appearance";

export function NativeKitIntegrationProbe({
  audience,
}: {
  audience: "client" | "admin";
}) {
  const { mode, setMode } = useMobileAppearance();
  const theme = useNativeKitTheme();
  const toast = useToast();
  const [value, setValue] = useState("");
  const [overlayVisible, setOverlayVisible] = useState(false);

  const cycleAppearance = () => {
    const nextMode = mode === "system" ? "dark" : mode === "dark" ? "light" : "system";
    void setMode(nextMode);
  };

  return (
    <>
      <ScrollView
        style={{ flex: 1, backgroundColor: theme.colors.canvas }}
        contentContainerStyle={{ flexGrow: 1, gap: 16, padding: 20 }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={{ gap: 4 }}>
          <NKText variant="title">NativeKit integration check</NKText>
          <NKText tone="muted">
            Development-only component check for the {audience} app.
          </NKText>
        </View>
        <Card variant="raised" padding="lg" style={{ gap: 16 }}>
          <NKText variant="heading">Packed NativeKit components</NKText>
          <TextField
            label="Text field check"
            value={value}
            onChangeText={setValue}
            placeholder="Enter sample text"
          />
          <NKText tone="muted" variant="caption">
            Appearance preference: {mode}
          </NKText>
          <Button onPress={cycleAppearance} fullWidth>
            Change appearance
          </Button>
          <Button
            variant="secondary"
            fullWidth
            onPress={() => setOverlayVisible(true)}
          >
            Open modal
          </Button>
          <Button
            variant="outline"
            fullWidth
            onPress={() =>
              toast.notify({
                title: "NativeKit toast",
                message: "The packaged feedback provider is active.",
                tone: "success",
              })
            }
          >
            Show toast
          </Button>
        </Card>
      </ScrollView>
      <Modal
        transparent
        visible={overlayVisible}
        animationType="fade"
        onRequestClose={() => setOverlayVisible(false)}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close NativeKit modal"
          onPress={() => setOverlayVisible(false)}
          style={{
            flex: 1,
            justifyContent: "center",
            padding: 24,
            backgroundColor: "rgba(0, 0, 0, 0.55)",
          }}
        >
          <Card variant="raised" padding="lg" style={{ gap: 16 }}>
            <NKText variant="heading">Native modal is open</NKText>
            <Button onPress={() => setOverlayVisible(false)} fullWidth>
              Close modal
            </Button>
          </Card>
        </Pressable>
      </Modal>
    </>
  );
}
