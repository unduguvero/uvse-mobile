import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert } from "@uvse/nativekit/components/feedback";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { useEffect, useRef, useState } from "react";
import { AppState, Image } from "react-native";
import { useMobileSession } from "./session";
import { SessionTOTPInput as TOTPInput } from "./session-activity";

type PrivateImageResult = { data: ArrayBuffer; mediaType: "image/jpeg" | "image/png" };

export function PrivateFinanceEvidence({
  label,
  load,
  onViewed,
}: {
  label: string;
  load: (signal: AbortSignal) => Promise<PrivateImageResult>;
  onViewed?: () => void;
}) {
  const { proveBusinessTotp } = useMobileSession();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [preview, setPreview] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const request = useRef<AbortController | undefined>(undefined);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") return;
      request.current?.abort();
      setPreview(undefined);
      setCode("");
      setError(undefined);
      setBusy(false);
      setOpen(false);
    });
    return () => { request.current?.abort(); subscription.remove(); };
  }, []);

  async function openImage() {
    if (busy || !/^\d{6}$/.test(code)) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError(undefined);
    setPreview(undefined);
    try {
      if ((await proveBusinessTotp(code))?.verified !== true) {
        if (!controller.signal.aborted) setError("Authenticator verification could not be completed.");
        return;
      }
      if (controller.signal.aborted) return;
      const result = await load(controller.signal);
      const bytes = new Uint8Array(result.data);
      try {
        if (controller.signal.aborted) return;
        if (bytes.length === 0 || bytes.length > 4 * 1024 * 1024) throw new Error("Invalid evidence size");
        let binary = "";
        for (let offset = 0; offset < bytes.length; offset += 0x8000)
          binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
        setPreview(`data:${result.mediaType};base64,${globalThis.btoa(binary)}`);
      } finally {
        bytes.fill(0);
      }
    } catch {
      if (!controller.signal.aborted) setError("The private image could not be opened. Check your access and try again.");
    } finally {
      if (!controller.signal.aborted) {
        setBusy(false);
        setCode("");
      }
    }
  }

  return (
    <Surface style={{ gap: 8 }}>
      {!open ? <Button variant="secondary" onPress={() => setOpen(true)}>{`View ${label}`}</Button> : (
        <>
          <NKText variant="label">{label}</NKText>
          {preview ? (
            <Image source={{ uri: preview }} style={{ width: "100%", height: 240 }} resizeMode="contain"
              accessible accessibilityLabel={label} onLoad={() => onViewed?.()}
              onError={() => { setPreview(undefined); setError("The private image could not be displayed."); }} />
          ) : (
            <>
              <TOTPInput label="Authenticator code for evidence" value={code} onChange={setCode} length={6} disabled={busy} />
              <Button disabled={busy || !/^\d{6}$/.test(code)} loading={busy} onPress={() => void openImage()}>Open private image</Button>
            </>
          )}
          {error ? <InlineAlert tone="danger" message={error} /> : null}
          <Button variant="secondary" disabled={busy} onPress={() => { setPreview(undefined); setCode(""); setError(undefined); setOpen(false); }}>Close evidence</Button>
        </>
      )}
    </Surface>
  );
}
