import { MobileNumberMatchingApproval } from "@undugu/mobile-runtime";
import { router, useLocalSearchParams } from "expo-router";

export default function ClientPushApprovalScreen() {
  const params = useLocalSearchParams<{
    challenge_id?: string | string[];
    choices?: string | string[];
  }>();
  const challengeId =
    typeof params.challenge_id === "string" ? params.challenge_id : "";
  const choicesValue =
    typeof params.choices === "string" ? params.choices : "";
  const choices = choicesValue
    .split(",")
    .filter((choice) => /^[0-9]{2}$/.test(choice));

  return (
    <MobileNumberMatchingApproval
      challengeId={challengeId}
      choices={choices}
      onCancel={() => router.replace("/")}
    />
  );
}
