import { InlineAlert } from "@uvse/nativekit/components/feedback";

export function PresentationBanner() {
  if (process.env.EXPO_PUBLIC_UVSE_PRESENTATION !== "1") return null;

  return <InlineAlert tone="warning" message="Staging demo · Synthetic balances" />;
}
