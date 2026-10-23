import {
  MobileButton,
  MobileHeading,
  MobileScreen,
} from "@undugu/mobile-runtime";
import { router } from "expo-router";

export default function ClientWelcomeScreen() {
  return (
    <MobileScreen>
      <MobileHeading
        subtitle="Continue with an invitation or sign in to your account."
        title="Undugu Vero Client"
      />
      <MobileButton
        label="Join"
        onPress={() => router.push("/join")}
      />
      <MobileButton
        label="Log in"
        onPress={() => router.push("/login")}
        variant="secondary"
      />
    </MobileScreen>
  );
}
