import type { PrivateImage } from "@undugu/api";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert } from "@uvse/nativekit/components/feedback";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { parseGrowKesMinor } from "./grow-money";
import { createMobileIdempotencyKey } from "./idempotency";
import { pickPrivateDocument } from "./private-document";
import { useMobileSession } from "./session";
import { SessionTextField as TextField, SessionTOTPInput as TOTPInput } from "./session-activity";

type EvidenceReceipt = { evidence_id: string; evidence_sha256: string };

export function PrivateEvidenceAmountForm({
  title, amountLabel, reviewLabel, submitLabel, retryLabel, reviewText, retryMessage, upload, submitRequest, maximumMinor,
}: {
  title: string;
  amountLabel: string;
  reviewLabel: string;
  submitLabel: string;
  retryLabel: string;
  reviewText: (amountMinor: string) => string;
  retryMessage: string;
  upload: (image: PrivateImage, amountMinor: string, signal: AbortSignal) => Promise<EvidenceReceipt>;
  submitRequest: (amountMinor: string, evidence: EvidenceReceipt, key: string, signal: AbortSignal) => Promise<void>;
  maximumMinor?: string;
}) {
  const { proveBusinessTotp } = useMobileSession();
  const [expense, setExpense] = useState("");
  const [code, setCode] = useState("");
  const [selected, setSelected] = useState(false);
  const [review, setReview] = useState<{ expenseMinor: string; key: string }>();
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState<string>();
  const image = useRef<PrivateImage | null>(null);
  const evidence = useRef<EvidenceReceipt | null>(null);
  const request = useRef<AbortController | null>(null);
  const mounted = useRef(true);
  const foreground = useRef(true);
  const expenseMinor = parseGrowKesMinor(expense);
  const amountValid = !!expenseMinor && (maximumMinor === undefined || BigInt(expenseMinor) <= BigInt(maximumMinor));

  function eraseImage() {
    const body = image.current?.body;
    if (body instanceof ArrayBuffer) new Uint8Array(body).fill(0);
    image.current = null;
  }

  useEffect(() => {
    mounted.current = true;
    const subscription = AppState.addEventListener("change", (state) => {
      foreground.current = state === "active";
      if (!foreground.current) setCode("");
    });
    return () => {
      mounted.current = false;
      request.current?.abort();
      eraseImage();
      subscription.remove();
    };
  }, []);

  async function chooseImage() {
    if (busy || review) return;
    setBusy(true);
    setError(undefined);
    try {
      const file = await pickPrivateDocument();
      if (!file) return;
      if (!mounted.current) {
        if (file.body instanceof ArrayBuffer) new Uint8Array(file.body).fill(0);
        return;
      }
      eraseImage();
      image.current = file;
      setSelected(true);
    } catch {
      if (mounted.current) setError("Choose a valid JPEG or PNG image up to 4 MiB.");
    } finally {
      if (mounted.current) setBusy(false);
    }
  }

  async function submit() {
    if (!review || request.current || !foreground.current || !/^\d{6}$/.test(code)) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError(undefined);
    let sent = false;
    try {
      if ((await proveBusinessTotp(code))?.verified !== true) {
        if (!controller.signal.aborted) setError("Authenticator verification could not be completed.");
        return;
      }
      if (controller.signal.aborted || !foreground.current) return;
      if (!evidence.current && image.current) {
        const result = await upload(image.current, review.expenseMinor, controller.signal);
        if (controller.signal.aborted) return;
        evidence.current = { evidence_id: result.evidence_id, evidence_sha256: result.evidence_sha256 };
        eraseImage();
      }
      if (!evidence.current || !foreground.current) return;
      sent = true;
      await submitRequest(review.expenseMinor, evidence.current, review.key, controller.signal);
    } catch {
      if (controller.signal.aborted) return;
      if (sent) setUncertain(true);
      setError(sent
        ? retryMessage
        : "The evidence upload could not be confirmed. Enter a fresh code and retry the same image.");
    } finally {
      if (!controller.signal.aborted) {
        request.current = null;
        setBusy(false);
        setCode("");
      }
    }
  }

  return (
    <Surface style={{ gap: 8 }}>
      <NKText variant="label">{title}</NKText>
      {review ? (
        <>
          <NKText>{reviewText(review.expenseMinor)}</NKText>
          <TOTPInput label="Authenticator code" value={code} onChange={setCode} length={6} disabled={busy} />
          <Button loading={busy} disabled={busy || !/^\d{6}$/.test(code)} onPress={() => void submit()}>
            {uncertain ? retryLabel : submitLabel}
          </Button>
          <Button variant="secondary" disabled={busy || uncertain} onPress={() => {
            if (!image.current) setSelected(false);
            evidence.current = null;
            setReview(undefined);
            setCode("");
            setError(undefined);
          }}>Edit claim</Button>
        </>
      ) : (
        <>
          <TextField label={amountLabel} accessibilityLabel={amountLabel} value={expense} editable={!busy} onChangeText={setExpense}
            keyboardType="decimal-pad" />
          <Button variant="secondary" loading={busy} disabled={busy} onPress={() => void chooseImage()}>
            {selected ? "Replace evidence image" : "Choose evidence image"}
          </Button>
          <Button disabled={!amountValid || !selected || busy} onPress={() => {
            if (amountValid && expenseMinor && image.current) setReview({ expenseMinor, key: createMobileIdempotencyKey() });
          }}>{reviewLabel}</Button>
        </>
      )}
      {error ? <InlineAlert tone="danger" message={error} /> : null}
    </Surface>
  );
}
