import {
  MobileButton,
  MobileHeading,
  MobileNotice,
  MobileScreen,
} from "./ui";
import { useMobileSession } from "./session";

export function MobileBiometricReentry() {
  const { error, isBusy, logout, unlockLocalSession } = useMobileSession();

  return (
    <MobileScreen>
      <MobileHeading
        subtitle="Authenticate on this device to reopen your personal workspace."
        title="Unlock Undugu Vero"
      />
      <MobileNotice message="Biometrics protect local app re-entry only. Server-side MFA is still required for sign-in and sensitive actions." />
      {error ? <MobileNotice message={error} tone="error" /> : null}
      <MobileButton
        label="Unlock with biometrics"
        loading={isBusy}
        onPress={() => void unlockLocalSession()}
      />
      <MobileButton
        label="Sign in with another account"
        loading={isBusy}
        onPress={() => void logout()}
        variant="secondary"
      />
    </MobileScreen>
  );
}
