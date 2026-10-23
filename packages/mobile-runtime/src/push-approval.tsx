import * as Notifications from "expo-notifications";
import { useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useMobileSession } from "./session";
import {
  MobileButton,
  MobileHeading,
  MobileNotice,
  MobileScreen,
  useMobileTheme,
} from "./ui";

export interface NumberMatchingPushRequest {
  challengeId: string;
  choices: string[];
}

function parseNumberMatchingRequest(
  notification: Notifications.Notification,
): NumberMatchingPushRequest | null {
  const data = notification.request.content.data;
  if (
    !data ||
    data.type !== "number_matching" ||
    typeof data.challenge_id !== "string" ||
    !Array.isArray(data.choices)
  ) {
    return null;
  }
  const choices = data.choices.filter(
    (choice): choice is string =>
      typeof choice === "string" && /^[0-9]{2}$/.test(choice),
  );
  return choices.length === 3 && new Set(choices).size === 3
    ? { challengeId: data.challenge_id, choices }
    : null;
}

export function MobilePushNotificationRouter({
  onApprovalRequest,
}: {
  onApprovalRequest: (request: NumberMatchingPushRequest) => void;
}) {
  const callback = useRef(onApprovalRequest);
  useEffect(() => {
    callback.current = onApprovalRequest;
  }, [onApprovalRequest]);

  useEffect(() => {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldPlaySound: true,
        shouldSetBadge: false,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });

    const handleResponse = (
      response: Notifications.NotificationResponse | null,
    ) => {
      if (!response) return;
      const request = parseNumberMatchingRequest(response.notification);
      if (request) callback.current(request);
    };

    handleResponse(Notifications.getLastNotificationResponse());
    const subscription =
      Notifications.addNotificationResponseReceivedListener(handleResponse);
    return () => subscription.remove();
  }, []);

  return null;
}

export function MobileNumberMatchingApproval({
  challengeId,
  choices,
  onCancel,
}: {
  challengeId: string;
  choices: string[];
  onCancel: () => void;
}) {
  const { approveNumberMatchingChallenge, error, isBusy, state } =
    useMobileSession();
  const theme = useMobileTheme();
  const [localError, setLocalError] = useState<string | null>(null);
  const [approved, setApproved] = useState(false);

  const canApprove = state.kind === "client" || state.kind === "admin";
  const validRequest =
    challengeId.trim().length > 0 &&
    choices.length === 3 &&
    choices.every((choice) => /^[0-9]{2}$/.test(choice)) &&
    new Set(choices).size === 3;
  async function approve(selectedNumber: string) {
    setLocalError(null);
    try {
      await approveNumberMatchingChallenge({
        challenge_id: challengeId,
        selected_number: selectedNumber,
      });
      setApproved(true);
    } catch (requestError) {
      setLocalError(
        requestError instanceof Error
          ? requestError.message
          : "The security request could not be approved.",
      );
    }
  }

  return (
    <MobileScreen>
      <MobileHeading
        subtitle={
          canApprove
            ? "Confirm this request only if you initiated it on another trusted device."
            : "Sign in to your trusted Undugu Vero account to review this request."
        }
        title="Approve security request"
      />
      {localError || error ? (
        <MobileNotice message={localError ?? error ?? ""} tone="error" />
      ) : null}
      {!validRequest ? (
        <>
          <MobileNotice
            message="This push approval request is invalid or incomplete."
            tone="error"
          />
          <MobileButton
            label="Close"
            onPress={onCancel}
            variant="secondary"
          />
        </>
      ) : approved ? (
        <>
          <MobileNotice
            message="The request was approved. Return to the device where you started it."
            tone="success"
          />
          <MobileButton label="Done" onPress={onCancel} />
        </>
      ) : canApprove ? (
        <>
          <Text style={{ color: theme.colors.muted, fontSize: 14 }}>
            Choose the two-digit number shown on the other device.
          </Text>
          <View style={{ flexDirection: "row", gap: 10 }}>
            {choices.map((choice) => (
              <Pressable
                accessibilityRole="button"
                disabled={isBusy}
                key={choice}
                onPress={() => void approve(choice)}
                style={{
                  alignItems: "center",
                  backgroundColor: theme.colors.surfaceRaised,
                  borderColor: theme.colors.border,
                  borderRadius: theme.radii.control,
                  borderWidth: 1,
                  flex: 1,
                  justifyContent: "center",
                  minHeight: 64,
                  opacity: isBusy ? 0.6 : 1,
                }}
              >
                <Text
                  style={{
                    color: theme.colors.text,
                    fontSize: 22,
                    fontWeight: "700",
                  }}
                >
                  {choice}
                </Text>
              </Pressable>
            ))}
          </View>
          <MobileButton
            label="Not now"
            onPress={onCancel}
            variant="secondary"
          />
        </>
      ) : (
        <MobileButton label="Sign in" onPress={onCancel} />
      )}
    </MobileScreen>
  );
}
