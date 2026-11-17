import { NativeKitIntegrationProbe } from "@undugu/mobile-runtime/nativekit-integration-probe";

export default function NativeKitProbeRoute() {
  if (!__DEV__) return null;
  return <NativeKitIntegrationProbe audience="client" />;
}
