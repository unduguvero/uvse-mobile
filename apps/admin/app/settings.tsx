import {
  MobileAppearanceControl,
  MobileBrand,
  MobileHeading,
  MobileScreen,
} from "@undugu/ui-kit";
import { useMobileAppearance, useMobileSession } from "@undugu/mobile-runtime";
export default function Screen() {
  const appearance = useMobileAppearance();
  const { audience } = useMobileSession();
  return (
    <MobileScreen>
      <MobileBrand audience={audience} />
      <MobileHeading
        title="Appearance"
        subtitle="Choose how the app looks on this device."
      />
      <MobileAppearanceControl
        error={appearance.error}
        mode={appearance.mode}
        onModeChange={appearance.setMode}
      />
    </MobileScreen>
  );
}
