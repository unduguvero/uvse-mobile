import {
  MobileButton,
  MobileHeading,
  MobileScreen,
} from "@undugu/mobile-runtime";
import { router } from "expo-router";

export default function AdminWelcomeScreen() {
  return (
    <MobileScreen>
      <MobileHeading
        subtitle="Continue with a staff invitation or sign in to your account."
        title="Undugu Admin"
      />
      <MobileButton
        label="Invite"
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
