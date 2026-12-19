import type { CapitalEvidence, CapitalEvidenceScope, PrivateKycDocument } from "@undugu/api";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert } from "@uvse/nativekit/components/feedback";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Image } from "react-native";
import { pickCapitalEvidenceDocument } from "./private-document";
import { useMobileSession } from "./session";
import { SessionTOTPInput as TOTPInput } from "./session-activity";

export type CapitalPdfRenderer = (data: ArrayBuffer, page: number) => Promise<string>;
export type CapitalEvidenceRef = { id: string; digest: string };

export function CapitalEvidencePicker({ scope, label, selected, onSelected }: {
  scope: CapitalEvidenceScope;
  label: string;
  selected?: CapitalEvidenceRef;
  onSelected: (value: CapitalEvidenceRef) => void;
}) {
  const { services, proveBusinessTotp } = useMobileSession();
  const [document, setDocument] = useState<PrivateKycDocument>();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const request = useRef<AbortController | undefined>(undefined);

  useEffect(() => {
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active") return;
      request.current?.abort();
      setDocument(undefined);
      setCode("");
      setBusy(false);
    });
    return () => { listener.remove(); request.current?.abort(); };
  }, []);

  async function choose() {
    setError(undefined);
    try {
      const file = await pickCapitalEvidenceDocument();
      if (file) setDocument(file);
    } catch {
      setError("Choose a JPEG, PNG or PDF up to 4 MiB.");
    }
  }

  async function upload() {
    if (busy || !document || !/^\d{6}$/.test(code)) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError(undefined);
    try {
      if ((await proveBusinessTotp(code))?.verified !== true) {
        if (!controller.signal.aborted) setError("Authenticator verification could not be completed.");
        return;
      }
      if (controller.signal.aborted) return;
      const receipt = await services.capitalEvidence.upload(scope, document, controller.signal);
      if (controller.signal.aborted) return;
      onSelected({ id: receipt.evidence_id, digest: receipt.evidence_sha256 });
      setDocument(undefined);
    } catch {
      if (!controller.signal.aborted) setError("The evidence could not be saved for this exact case.");
    } finally {
      if (!controller.signal.aborted) {
        setCode("");
        setBusy(false);
      }
    }
  }

  return (
    <Surface style={{ gap: 6 }}>
      <NKText variant="label">{label}</NKText>
      {selected ? <NKText>Evidence saved · {selected.id.slice(-8)}</NKText> : null}
      {!document ? (
        <Button variant="secondary" onPress={() => void choose()}>{selected ? `Choose replacement ${label}` : `Choose ${label}`}</Button>
      ) : (
        <>
          <TOTPInput label={`Authenticator code for ${label}`} value={code} onChange={setCode} length={6} disabled={busy} />
          <Button loading={busy} disabled={busy || code.length !== 6} onPress={() => void upload()}>Save protected evidence</Button>
          <Button variant="secondary" disabled={busy} onPress={() => { setDocument(undefined); setCode(""); }}>Cancel upload</Button>
        </>
      )}
      {error ? <InlineAlert tone="warning" message={error} /> : null}
    </Surface>
  );
}

export function CapitalEvidenceReview({ scope, label, reference, renderPdfPage, onViewed }: {
  scope: CapitalEvidenceScope;
  label: string;
  reference?: CapitalEvidenceRef;
  renderPdfPage?: CapitalPdfRenderer;
  onViewed: () => void;
}) {
  const { services, proveBusinessTotp } = useMobileSession();
  const [visible, setVisible] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [metadata, setMetadata] = useState<CapitalEvidence>();
  const [image, setImage] = useState<{ uri: string; page: number }>();
  const controller = useRef<AbortController | undefined>(undefined);
  const pdf = useRef<ArrayBuffer | undefined>(undefined);
  const viewedPages = useRef(new Set<number>());

  const dispose = useCallback(() => {
    controller.current?.abort();
    if (pdf.current) new Uint8Array(pdf.current).fill(0);
    pdf.current = undefined;
    viewedPages.current.clear();
  }, []);

  const close = useCallback(() => {
    dispose();
    setVisible(false);
    setMetadata(undefined);
    setImage(undefined);
    setError(undefined);
    setCode("");
    setBusy(false);
  }, [dispose]);

  useEffect(() => {
    const listener = AppState.addEventListener("change", (state) => {
      if (state !== "active") close();
    });
    return () => { listener.remove(); dispose(); };
  }, [close, dispose]);

  async function load() {
    if (busy || !/^\d{6}$/.test(code)) return;
    const request = new AbortController();
    controller.current = request;
    setBusy(true);
    setError(undefined);
    try {
      if ((await proveBusinessTotp(code))?.verified !== true) {
        if (!request.signal.aborted) setError("Authenticator verification could not be completed.");
        return;
      }
      if (request.signal.aborted) return;
      const { items, next_after } = await services.capitalEvidence.list(scope, undefined, request.signal);
      const [exact] = items;
      if (request.signal.aborted) return;
      if (!exact || items.length !== 1 || next_after !== null ||
          (reference && (exact.evidence_id !== reference.id || exact.evidence_sha256 !== reference.digest))) {
        throw new Error("Bound evidence is unavailable");
      }
      if (exact.media_type === "application/pdf" && !renderPdfPage) {
        setError("Private PDF preview is unavailable on this device.");
        return;
      }
      const file = await services.capitalEvidence.open(scope, exact.evidence_id, request.signal);
      const bytes = new Uint8Array(file.data);
      try {
        if (request.signal.aborted) return;
        if (file.mediaType !== exact.media_type || bytes.length !== exact.byte_size) throw new Error("Evidence changed");
        if (file.mediaType === "application/pdf" && renderPdfPage) {
          const firstPage = await renderPdfPage(file.data, 0);
          if (request.signal.aborted) return;
          pdf.current = file.data;
          setImage({ uri: firstPage, page: 0 });
        } else {
          let binary = "";
          for (let offset = 0; offset < bytes.length; offset += 0x8000)
            binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
          setImage({ uri: `data:${file.mediaType};base64,${globalThis.btoa(binary)}`, page: 0 });
        }
        setMetadata(exact);
      } finally {
        if (pdf.current !== file.data) bytes.fill(0);
      }
    } catch {
      if (!request.signal.aborted) setError("The bound evidence could not be opened in this session.");
    } finally {
      if (!request.signal.aborted) {
        setCode("");
        setBusy(false);
      }
    }
  }

  async function page(index: number) {
    const data = pdf.current;
    if (!renderPdfPage || !data || !metadata?.page_count || index < 0 || index >= metadata.page_count || busy) return;
    setBusy(true);
    setError(undefined);
    try {
      const uri = await renderPdfPage(data, index);
      if (pdf.current === data) setImage({ uri, page: index });
    } catch {
      if (pdf.current === data) setError("This PDF page could not be displayed.");
    } finally {
      if (pdf.current === data) setBusy(false);
    }
  }

  return (
    <Surface style={{ gap: 6 }}>
      {!visible ? <Button variant="secondary" onPress={() => setVisible(true)}>View {label}</Button> : (
        <>
          <NKText variant="label">{label}</NKText>
          {image ? (
            <>
              <Image source={{ uri: image.uri }} resizeMode="contain" style={{ width: "100%", height: 280 }}
                accessible accessibilityLabel={label} onLoad={() => {
                  if (!metadata) return;
                  viewedPages.current.add(image.page);
                  if (viewedPages.current.size === (metadata.page_count ?? 1)) onViewed();
                }} onError={() => setError("The evidence preview could not be displayed.")} />
              {metadata?.page_count && metadata.page_count > 1 ? (
                <>
                  <NKText>Page {image.page + 1} of {metadata.page_count}</NKText>
                  <Button variant="secondary" disabled={busy || image.page === 0} onPress={() => void page(image.page - 1)}>Previous page</Button>
                  <Button variant="secondary" disabled={busy || image.page + 1 === metadata.page_count} onPress={() => void page(image.page + 1)}>Next page</Button>
                </>
              ) : null}
            </>
          ) : (
            <>
              <TOTPInput label={`Authenticator code for ${label}`} value={code} onChange={setCode} length={6} disabled={busy} />
              <Button loading={busy} disabled={busy || code.length !== 6} onPress={() => void load()}>Open protected evidence</Button>
            </>
          )}
          {error ? <InlineAlert tone="warning" message={error} /> : null}
          <Button variant="secondary" onPress={close}>Close evidence</Button>
        </>
      )}
    </Surface>
  );
}
