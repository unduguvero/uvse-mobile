import { Button } from "@uvse/nativekit/components/buttons";
import { WelcomeScreen } from "@uvse/nativekit/components/layouts";
import type { ImageSourcePropType } from "react-native";

export type MobileAudience = "admin" | "client";

export interface MobileWelcomeProps {
  audience: MobileAudience;
  onJoin: () => void;
  onResumeSetup: () => void;
  onSignIn: () => void;
  brandLogo?: ImageSourcePropType;
  brandLogoDark?: ImageSourcePropType;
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
  return (
    <WelcomeScreen
      brand={{
        accessibilityLabel: `Undugu Vero ${admin ? "Admin" : "Client"} logo`,
        logo: brandLogo,
        logoDark: brandLogoDark,
        name: `Undugu Vero ${admin ? "Admin" : "Client"}`,
        tagline: "Grow stronger, together.",
      }}
      description={
        admin
          ? "Use your staff invitation to continue into your assigned organization workspace."
          : "Join your community or sign in to continue with your member services."
      }
      eyebrow="BELONG · BUILD · FLOURISH"
      onPrimaryAction={onJoin}
      onSecondaryAction={onSignIn}
      primaryActionLabel={admin ? "Use a staff invitation" : "Join your community"}
      secondaryActionLabel="I already have an account"
      title="We grow better, together."
      footer={
        <Button onPress={onResumeSetup} variant="ghost">
          Resume setup
        </Button>
      }
    />
  );
}
