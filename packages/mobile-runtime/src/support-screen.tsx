import { ApiError, type SupportCaseDetail, type SupportCaseSummary } from "@undugu/api";
import { useEffect, useRef, useState } from "react";
import { AppState, Pressable, View } from "react-native";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert, StateCard } from "@uvse/nativekit/components/feedback";
import { Card, NKText, Surface } from "@uvse/nativekit/components/layouts";
import { Tabs } from "@uvse/nativekit/components/navigation";
import { createMobileIdempotencyKey } from "./idempotency";
import { useMobileSession } from "./session";
import { SessionTOTPInput as TOTPInput, SessionTextField as TextField } from "./session-activity";

type RetryKey = { fingerprint: string; key: string } | null;
type QueueState = "open" | "closed";
type AdminProof = { scopeKey: string; token: number };

function stableKey(slot: { current: RetryKey }, fingerprint: string) {
  if (!slot.current || slot.current.fingerprint !== fingerprint)
    slot.current = { fingerprint, key: createMobileIdempotencyKey() };
  return slot.current.key;
}

function dateLabel(value: string) {
  const parsed = new Date(value);
  return Number.isNaN(parsed.valueOf()) ? "Time unavailable" : parsed.toLocaleString();
}

function failureMessage(error: unknown) {
  if (!(error instanceof ApiError)) return "The support request could not be completed. Try again.";
  if (error.code === "support_case_version_conflict")
    return "This case changed in another session. Go back to the support queue and reopen it before trying again.";
  if (error.status === 401) return "Your session needs attention. Sign in again to continue.";
  if (error.status === 403) return "This action is outside the support access granted to this session.";
  if (error.status === 404) return "This support case is no longer available in your scope.";
  return error.message || "The support request could not be completed. Try again.";
}

function upsertCase(current: SupportCaseSummary[], detail: SupportCaseDetail) {
  const summary: SupportCaseSummary = {
    case_id: detail.case_id,
    subject: detail.subject,
    state: detail.state,
    version: detail.version,
    created_at: detail.created_at,
    updated_at: detail.updated_at,
  };
  return [summary, ...current.filter((item) => item.case_id !== detail.case_id)];
}

export function MobileSupportScreen({ audience }: { audience: "client" | "admin" }) {
  const session = useMobileSession();
  const currentSession = session.state.kind === "business" ? session.state.session : null;
  const adminCanUseSupport = audience === "client" || (
    currentSession?.audience === "admin" &&
    currentSession.role === "platform_admin" &&
    Boolean(currentSession.platform_grant_id) &&
    currentSession.capabilities.includes("support.case.read")
  );
  const scopeKey = JSON.stringify([
    audience,
    currentSession?.session_id ?? null,
    currentSession?.user_id ?? null,
    currentSession?.organization_id ?? null,
    currentSession?.membership_id ?? null,
    currentSession?.assignment_id ?? null,
    currentSession?.platform_grant_id ?? null,
    currentSession?.role ?? null,
    [...(currentSession?.capabilities ?? [])].sort(),
    adminCanUseSupport,
  ]);
  const adminCanReply = audience === "client" || currentSession?.capabilities.includes("support.case.reply") === true;
  const adminCanChangeStatus = audience === "admin" && currentSession?.capabilities.includes("support.case.status") === true;
  const [adminVerified, setAdminVerified] = useState(false);
  const [verifiedScopeKey, setVerifiedScopeKey] = useState<string | null>(null);
  const [totp, setTotp] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [queueState, setQueueState] = useState<QueueState>("open");
  const [cases, setCases] = useState<SupportCaseSummary[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [queueLoading, setQueueLoading] = useState(false);
  const [queueError, setQueueError] = useState<string | null>(null);
  const [detail, setDetail] = useState<SupportCaseDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [olderMessagesLoading, setOlderMessagesLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [subject, setSubject] = useState("");
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const generation = useRef(0);
  const scopeKeyRef = useRef(scopeKey);
  const previousScopeKey = useRef(scopeKey);
  const adminProofRef = useRef<AdminProof | null>(null);
  const adminProofGeneration = useRef(0);
  const queueRequestActive = useRef(false);
  const queueLoaded = useRef(false);
  const detailActive = useRef(false);
  const writeActive = useRef(false);
  const olderMessagesActive = useRef(false);
  const presentationGeneration = useRef(0);
  const activeDetailCase = useRef<string | null>(null);
  const creatingActive = useRef(false);
  const foreground = useRef(AppState.currentState !== "background" && AppState.currentState !== "inactive");
  const backgrounded = useRef(!foreground.current);
  const createKey = useRef<RetryKey>(null);
  const replyKey = useRef<RetryKey>(null);
  const closeKey = useRef<RetryKey>(null);

  if (scopeKeyRef.current !== scopeKey) {
    scopeKeyRef.current = scopeKey;
    adminProofRef.current = null;
    adminProofGeneration.current += 1;
    presentationGeneration.current += 1;
    activeDetailCase.current = null;
    creatingActive.current = false;
  }
  const proofGenerationAtRender = adminProofGeneration.current;
  const presentationAtRender = presentationGeneration.current;

  const adminProofToken = audience === "admin" && adminVerified && verifiedScopeKey === scopeKey &&
    adminProofRef.current?.scopeKey === scopeKey
    ? adminProofRef.current.token
    : null;

  function invalidateAdminProof() {
    if (audience !== "admin") return;
    adminProofRef.current = null;
    adminProofGeneration.current += 1;
  }

  function hasCurrentProof(expectedScopeKey: string, proofToken: number | null) {
    if (audience !== "admin") return true;
    return proofToken !== null && scopeKeyRef.current === expectedScopeKey &&
      adminProofRef.current?.scopeKey === expectedScopeKey &&
      adminProofRef.current.token === proofToken;
  }

  function isCurrentPresentation(expectedGeneration: number) {
    return presentationGeneration.current === expectedGeneration;
  }

  function isCurrentDetail(caseId: string, expectedGeneration: number) {
    return isCurrentPresentation(expectedGeneration) && activeDetailCase.current === caseId;
  }

  function clearPrivateState() {
    generation.current += 1;
    presentationGeneration.current += 1;
    activeDetailCase.current = null;
    creatingActive.current = false;
    invalidateAdminProof();
    queueRequestActive.current = false;
    queueLoaded.current = false;
    detailActive.current = false;
    writeActive.current = false;
    olderMessagesActive.current = false;
    setCases([]);
    setCursor(null);
    setDetail(null);
    setCreating(false);
    setSubject("");
    setDraft("");
    setActionError(null);
    setQueueError(null);
    setDetailError(null);
    createKey.current = null;
    replyKey.current = null;
    closeKey.current = null;
    setQueueLoading(false);
    setDetailLoading(false);
    setOlderMessagesLoading(false);
    setBusy(false);
    setVerifying(false);
    if (audience === "admin") {
      setAdminVerified(false);
      setVerifiedScopeKey(null);
      setTotp("");
    }
  }

  function isCurrent(ticket: number, expectedScopeKey: string, proofToken?: number | null) {
    return ticket === generation.current && expectedScopeKey === scopeKeyRef.current &&
      (proofToken === undefined || hasCurrentProof(expectedScopeKey, proofToken));
  }

  function requireAdminVerification(message: string) {
    clearPrivateState();
    setQueueError(message);
  }

  async function loadQueue(
    nextCursor?: string,
    preserveCurrent = false,
    expectedPresentation = presentationAtRender,
  ) {
    if (!adminCanUseSupport) return;
    const intent = scopeKey;
    const proofToken = adminProofToken;
    if (scopeKeyRef.current !== intent || !hasCurrentProof(intent, proofToken) ||
      !isCurrentPresentation(expectedPresentation) || queueRequestActive.current || detailActive.current ||
      creatingActive.current || writeActive.current || olderMessagesActive.current) return;
    const ticket = ++generation.current;
    const append = Boolean(nextCursor);
    queueRequestActive.current = true;
    if (!append && !preserveCurrent) queueLoaded.current = false;
    setQueueLoading(true);
    setQueueError(null);
    if (!append && !preserveCurrent) {
      setCases([]);
      setCursor(null);
    }
    try {
      const page = await session.services.support.listCases(audience, {
        ...(nextCursor ? { cursor: nextCursor } : {}),
        ...(audience === "admin" ? { state: queueState } : {}),
        limit: 25,
      });
      if (!isCurrent(ticket, intent, proofToken)) return;
      queueLoaded.current = true;
      setCases((current) => append ? [...current, ...page.items] : page.items);
      setCursor(page.next_cursor);
    } catch (error) {
      if (!isCurrent(ticket, intent, proofToken)) return;
      if (audience === "admin" && error instanceof ApiError && error.code === "mfa_recent_proof_required") {
        requireAdminVerification("Verify your authenticator again to access the support queue.");
      } else if (audience === "admin" && error instanceof ApiError && [401, 403, 404].includes(error.status)) {
        requireAdminVerification(failureMessage(error));
      } else setQueueError(failureMessage(error));
    } finally {
      if (isCurrent(ticket, intent, proofToken)) {
        queueRequestActive.current = false;
        setQueueLoading(false);
      }
    }
  }

  async function openCase(caseId: string) {
    const intent = scopeKey;
    const proofToken = adminProofToken;
    if (!adminCanUseSupport || !hasCurrentProof(intent, proofToken) ||
      !isCurrentPresentation(presentationAtRender) || queueRequestActive.current || detailActive.current ||
      creatingActive.current || writeActive.current || olderMessagesActive.current) return;
    const ticket = ++generation.current;
    const detailGeneration = ++presentationGeneration.current;
    activeDetailCase.current = caseId;
    queueRequestActive.current = false;
    detailActive.current = true;
    setQueueLoading(false);
    setDetail(null);
    setDetailLoading(false);
    setCreating(false);
    setSubject("");
    setDraft("");
    setDetailError(null);
    setDetailLoading(true);
    setActionError(null);
    let opened = false;
    try {
      const loaded = await session.services.support.readCase(audience, caseId, { messagesLimit: 50 });
      if (isCurrent(ticket, intent, proofToken) && isCurrentDetail(caseId, detailGeneration)) {
        setDetail(loaded);
        opened = true;
      }
    } catch (error) {
      if (!isCurrent(ticket, intent, proofToken) || !isCurrentDetail(caseId, detailGeneration)) return;
      if (audience === "admin" && error instanceof ApiError && error.code === "mfa_recent_proof_required") {
        requireAdminVerification("Verify your authenticator again to access this case.");
      } else if (audience === "admin" && error instanceof ApiError && [401, 403, 404].includes(error.status)) {
        requireAdminVerification(failureMessage(error));
      } else setDetailError(failureMessage(error));
    } finally {
      if (isCurrent(ticket, intent, proofToken) && isCurrentDetail(caseId, detailGeneration)) {
        if (!opened) {
          detailActive.current = false;
          activeDetailCase.current = null;
        }
        setDetailLoading(false);
      }
    }
  }

  async function verifyAdmin() {
    if (verifying || !adminCanUseSupport || !foreground.current ||
      proofGenerationAtRender !== adminProofGeneration.current || scopeKeyRef.current !== scopeKey ||
      !/^\d{6}$/.test(totp)) return;
    const intent = scopeKey;
    const ticket = ++generation.current;
    setVerifying(true);
    setQueueError(null);
    try {
      if (!foreground.current || proofGenerationAtRender !== adminProofGeneration.current ||
        scopeKeyRef.current !== intent) return;
      const proof = await session.proveBusinessTotp(totp);
      if (!isCurrent(ticket, intent) || !foreground.current ||
        proofGenerationAtRender !== adminProofGeneration.current) return;
      if (!proof?.verified) throw new Error("Authenticator verification failed.");
      const token = ++adminProofGeneration.current;
      adminProofRef.current = { scopeKey: intent, token };
      setTotp("");
      setVerifiedScopeKey(intent);
      setAdminVerified(true);
    } catch (error) {
      if (isCurrent(ticket, intent)) setQueueError(failureMessage(error));
    } finally {
      if (isCurrent(ticket, intent)) {
        setTotp("");
        setVerifying(false);
      }
    }
  }

  async function loadOlderMessages() {
    if (!detail?.messages_next_cursor || olderMessagesLoading) return;
    const intent = scopeKey;
    const proofToken = adminProofToken;
    const detailGeneration = presentationAtRender;
    const caseId = detail.case_id;
    if (!hasCurrentProof(intent, proofToken) || !isCurrentDetail(caseId, detailGeneration) ||
      writeActive.current || olderMessagesActive.current) return;
    const caseAtStart = detail;
    const cursorAtStart = detail.messages_next_cursor;
    const ticket = generation.current;
    olderMessagesActive.current = true;
    setOlderMessagesLoading(true);
    setActionError(null);
    try {
      const older = await session.services.support.readCase(audience, detail.case_id, {
        messagesCursor: cursorAtStart,
        messagesLimit: 50,
      });
      if (!isCurrent(ticket, intent, proofToken) || !isCurrentDetail(caseId, detailGeneration)) return;
      setDetail((current) => current?.case_id === caseAtStart.case_id
        && current.version === caseAtStart.version
        && current.messages_next_cursor === cursorAtStart
        ? {
            ...current,
            messages: [...older.messages, ...current.messages],
            messages_next_cursor: older.messages_next_cursor,
          }
        : current);
    } catch (error) {
      if (!isCurrent(ticket, intent, proofToken) || !isCurrentDetail(caseId, detailGeneration)) return;
      if (audience === "admin" && error instanceof ApiError && error.code === "mfa_recent_proof_required") {
        requireAdminVerification("Verify your authenticator again to continue.");
      } else if (audience === "admin" && error instanceof ApiError && [401, 403, 404].includes(error.status)) {
        requireAdminVerification(failureMessage(error));
      } else setActionError(failureMessage(error));
    } finally {
      if (isCurrent(ticket, intent, proofToken) && isCurrentDetail(caseId, detailGeneration)) {
        olderMessagesActive.current = false;
        setOlderMessagesLoading(false);
      }
    }
  }

  async function submitCreate() {
    const cleanSubject = subject.trim();
    const cleanBody = draft.trim();
    if (busy || !creatingActive.current || !isCurrentPresentation(presentationAtRender) ||
      writeActive.current || detailActive.current || olderMessagesActive.current ||
      !cleanSubject || !cleanBody) return;
    const fingerprint = JSON.stringify([cleanSubject, cleanBody]);
    const key = stableKey(createKey, fingerprint);
    const intent = scopeKey;
    queueRequestActive.current = false;
    setQueueLoading(false);
    const ticket = ++generation.current;
    writeActive.current = true;
    setBusy(true);
    setActionError(null);
    try {
      const created = await session.services.support.createClientCase(
        { subject: cleanSubject, body: cleanBody },
        key,
      );
      if (!isCurrent(ticket, intent) || !isCurrentPresentation(presentationAtRender)) return;
      createKey.current = null;
      setCases((current) => upsertCase(current, created));
      presentationGeneration.current += 1;
      activeDetailCase.current = created.case_id;
      creatingActive.current = false;
      setDetail(created);
      detailActive.current = true;
      setCreating(false);
      setSubject("");
      setDraft("");
    } catch (error) {
      if (isCurrent(ticket, intent) && isCurrentPresentation(presentationAtRender))
        setActionError(failureMessage(error));
    } finally {
      if (isCurrent(ticket, intent)) {
        writeActive.current = false;
        setBusy(false);
      }
    }
  }

  async function submitReply() {
    const intent = scopeKey;
    const proofToken = adminProofToken;
    const detailGeneration = presentationAtRender;
    const caseId = detail?.case_id;
    if (!detail || busy || writeActive.current || olderMessagesActive.current ||
      !hasCurrentProof(intent, proofToken) || !isCurrentDetail(detail.case_id, detailGeneration) ||
      !draft.trim() || detail.state !== "open" || !adminCanReply) return;
    const body = { body: draft.trim(), expected_version: detail.version };
    const key = stableKey(replyKey, JSON.stringify([detail.case_id, body]));
    const ticket = ++generation.current;
    writeActive.current = true;
    setBusy(true);
    setActionError(null);
    try {
      const updated = await session.services.support.reply(audience, detail.case_id, body, key);
      if (!isCurrent(ticket, intent, proofToken) || !caseId || !isCurrentDetail(caseId, detailGeneration)) return;
      replyKey.current = null;
      setDetail(updated);
      setCases((current) => upsertCase(current, updated));
      setDraft("");
    } catch (error) {
      if (!isCurrent(ticket, intent, proofToken) || !caseId || !isCurrentDetail(caseId, detailGeneration)) return;
      if (audience === "admin" && error instanceof ApiError && error.code === "mfa_recent_proof_required") {
        requireAdminVerification("Verify your authenticator again to continue.");
      } else if (audience === "admin" && error instanceof ApiError && [401, 403, 404].includes(error.status)) {
        requireAdminVerification(failureMessage(error));
      } else setActionError(failureMessage(error));
    } finally {
      if (isCurrent(ticket, intent, proofToken) && caseId && isCurrentDetail(caseId, detailGeneration)) {
        writeActive.current = false;
        setBusy(false);
      }
    }
  }

  async function closeCase() {
    const intent = scopeKey;
    const proofToken = adminProofToken;
    const detailGeneration = presentationAtRender;
    const caseId = detail?.case_id;
    if (!detail || busy || writeActive.current || olderMessagesActive.current ||
      !hasCurrentProof(intent, proofToken) || !isCurrentDetail(detail.case_id, detailGeneration) ||
      detail.state !== "open" || !adminCanChangeStatus) return;
    const body = { state: "closed" as const, expected_version: detail.version };
    const key = stableKey(closeKey, JSON.stringify([detail.case_id, body]));
    const ticket = ++generation.current;
    writeActive.current = true;
    setBusy(true);
    setActionError(null);
    try {
      const updated = await session.services.support.changeAdminCaseState(detail.case_id, body, key);
      if (!isCurrent(ticket, intent, proofToken) || !caseId || !isCurrentDetail(caseId, detailGeneration)) return;
      closeKey.current = null;
      setDetail(updated);
      setCases((current) => updated.state === queueState
        ? upsertCase(current, updated)
        : current.filter((item) => item.case_id !== updated.case_id));
    } catch (error) {
      if (!isCurrent(ticket, intent, proofToken) || !caseId || !isCurrentDetail(caseId, detailGeneration)) return;
      if (error instanceof ApiError && error.code === "mfa_recent_proof_required") {
        requireAdminVerification("Verify your authenticator again to continue.");
      } else if (audience === "admin" && error instanceof ApiError && [401, 403, 404].includes(error.status)) {
        requireAdminVerification(failureMessage(error));
      } else setActionError(failureMessage(error));
    } finally {
      if (isCurrent(ticket, intent, proofToken) && caseId && isCurrentDetail(caseId, detailGeneration)) {
        writeActive.current = false;
        setBusy(false);
      }
    }
  }

  useEffect(() => {
    if (previousScopeKey.current === scopeKey) return;
    previousScopeKey.current = scopeKey;
    clearPrivateState();
  }, [scopeKey]);

  useEffect(() => {
    if ((audience === "client" && foreground.current) || (adminVerified && verifiedScopeKey === scopeKey))
      void loadQueue(undefined, false, presentationGeneration.current);
  }, [audience, adminVerified, verifiedScopeKey, queueState, scopeKey]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      foreground.current = state === "active";
      if (state !== "active") {
        backgrounded.current = true;
        clearPrivateState();
      } else if (backgrounded.current) {
        backgrounded.current = false;
        if (audience === "client") void loadQueue(undefined, false, presentationGeneration.current);
      }
    });
    return () => {
      subscription.remove();
      generation.current += 1;
      createKey.current = null;
      replyKey.current = null;
      closeKey.current = null;
    };
  }, [audience, queueState, scopeKey]);

  function backToQueue() {
    if (!isCurrentPresentation(presentationAtRender) || writeActive.current || olderMessagesActive.current) return;
    if (creatingActive.current && !detailActive.current) {
      presentationGeneration.current += 1;
      activeDetailCase.current = null;
      creatingActive.current = false;
      setCreating(false);
      setSubject("");
      setDraft("");
      setActionError(null);
      setDetailError(null);
      if (!queueRequestActive.current && !queueLoaded.current)
        void loadQueue(undefined, false, presentationGeneration.current);
      return;
    }
    const reloadClientQueue = audience === "client" && !queueLoaded.current;
    generation.current += 1;
    presentationGeneration.current += 1;
    queueRequestActive.current = false;
    detailActive.current = false;
    activeDetailCase.current = null;
    creatingActive.current = false;
    writeActive.current = false;
    olderMessagesActive.current = false;
    setQueueLoading(false);
    setDetail(null);
    setDetailLoading(false);
    setCreating(false);
    setSubject("");
    setDraft("");
    setActionError(null);
    setDetailError(null);
    setOlderMessagesLoading(false);
    setBusy(false);
    replyKey.current = null;
    closeKey.current = null;
    if (reloadClientQueue) void loadQueue(undefined, true, presentationGeneration.current);
  }

  function beginCreate() {
    if (!isCurrentPresentation(presentationAtRender) || creatingActive.current || detailActive.current ||
      writeActive.current || olderMessagesActive.current) return;
    presentationGeneration.current += 1;
    activeDetailCase.current = null;
    creatingActive.current = true;
    setCreating(true);
    setDetailError(null);
    setQueueError(null);
  }

  if (!adminCanUseSupport) {
    return (
      <InlineAlert
        tone="info"
        title="Support queue unavailable"
        message="Select an authorized Platform Admin session to use this queue."
      />
    );
  }

  if (previousScopeKey.current !== scopeKey) {
    return <StateCard state="loading" title="Checking authorized session" message="Updating the support queue scope." />;
  }

  if (audience === "admin" && (!adminVerified || verifiedScopeKey !== scopeKey)) {
    return (
      <View style={{ gap: 14 }}>
        {queueError ? <InlineAlert tone="danger" message={queueError} /> : null}
        <Surface style={{ gap: 14 }}>
          <NKText variant="heading" accessibilityRole="header">Verify your authenticator</NKText>
          <NKText variant="body" tone="muted">A recent authenticator check is required before support cases can be read or changed.</NKText>
          <TOTPInput label="Authenticator code" value={totp} onChange={(value) => setTotp(value.replace(/[^0-9]/g, "").slice(0, 6))} disabled={verifying} />
          <Button fullWidth loading={verifying} disabled={verifying || !/^\d{6}$/.test(totp)} onPress={() => void verifyAdmin()}>Verify and open support queue</Button>
        </Surface>
      </View>
    );
  }

  return (
    <View style={{ gap: 14 }}>
      {detail || creating ? (
        <View style={{ alignItems: "flex-start" }}>
          <Button variant="ghost" disabled={busy || olderMessagesLoading} onPress={backToQueue}>Back to support queue</Button>
        </View>
      ) : null}
      {actionError ? <InlineAlert tone="danger" message={actionError} /> : null}
      {detailError ? <InlineAlert tone="danger" message={detailError} /> : null}
      {audience === "admin" && !detail && !detailLoading && !creating ? (
        <Tabs
          items={[{ key: "open", label: "Open" }, { key: "closed", label: "Closed" }]}
          value={queueState}
          variant="segmented"
          onChange={(value) => {
            if (!isCurrentPresentation(presentationAtRender)) return;
            if (value === "open" || value === "closed") {
              if (value === queueState) return;
              generation.current += 1;
              presentationGeneration.current += 1;
              queueRequestActive.current = false;
              queueLoaded.current = false;
              detailActive.current = false;
              activeDetailCase.current = null;
              creatingActive.current = false;
              olderMessagesActive.current = false;
              setQueueState(value);
              setCases([]);
              setCursor(null);
              setQueueLoading(false);
              setDetail(null);
              setDetailLoading(false);
              setOlderMessagesLoading(false);
              setBusy(false);
              setQueueError(null);
            }
          }}
        />
      ) : null}
      {!detail && !creating ? (
        <>
          {audience === "client" && !detailLoading ? <Button fullWidth onPress={beginCreate}>Open a support case</Button> : null}
          {queueError ? (
            <StateCard state="error" title="Support cases could not be loaded" message={queueError} actionLabel="Try again" onAction={() => void loadQueue()} />
          ) : queueLoading && cases.length === 0 ? (
            <StateCard state="loading" title="Loading support cases" message="Checking cases available to this session." />
          ) : cases.length === 0 ? (
            <StateCard
              state="empty"
              title={audience === "client" ? "No support cases yet" : queueState === "open" ? "No open support cases" : "No closed support cases"}
              message={audience === "client" ? "Open a case when you need help from the support team." : "Cases in your authorized queue will appear here."}
              actionLabel={audience === "client" ? undefined : "Refresh"}
              onAction={audience === "admin" ? () => void loadQueue() : undefined}
            />
          ) : (
            <View style={{ gap: 10 }}>
              {audience === "admin" ? (
                <Button variant="secondary" loading={queueLoading} disabled={queueLoading} onPress={() => void loadQueue(undefined, true)}>
                  Refresh support queue
                </Button>
              ) : null}
              {cases.map((item) => (
                <Pressable key={item.case_id} accessibilityRole="button" accessibilityLabel={audience === "client" ? item.subject ?? "Support case" : `Support case updated ${dateLabel(item.updated_at)}`} onPress={() => void openCase(item.case_id)}>
                  <Card variant="outlined" style={{ gap: 6 }}>
                    <NKText variant="label">{audience === "client" ? item.subject ?? "Support case" : `Case updated ${dateLabel(item.updated_at)}`}</NKText>
                    <NKText variant="caption" tone="muted">{item.state === "open" ? "Open" : "Closed"} · updated {dateLabel(item.updated_at)}</NKText>
                  </Card>
                </Pressable>
              ))}
              {cursor ? <Button variant="secondary" loading={queueLoading} disabled={queueLoading} onPress={() => void loadQueue(cursor)}>Load more cases</Button> : null}
            </View>
          )}
        </>
      ) : null}

      {creating ? (
        <Surface style={{ gap: 12 }}>
          <NKText variant="heading" accessibilityRole="header">Open a support case</NKText>
          <TextField label="Subject" value={subject} onChangeText={setSubject} maxLength={160} editable={!busy} placeholder="What do you need help with?" />
          <TextField label="Message" value={draft} onChangeText={setDraft} multiline maxLength={4000} editable={!busy} placeholder="Describe the issue without including passwords, codes or private identity documents." />
          <Button fullWidth loading={busy} disabled={busy || !subject.trim() || !draft.trim()} onPress={() => void submitCreate()}>Send to support</Button>
        </Surface>
      ) : null}

      {detailLoading ? <StateCard state="loading" title="Loading support case" message="Checking this case in your authorized scope." /> : null}
      {detail ? (
        <View style={{ gap: 12 }}>
          <Surface style={{ gap: 6 }}>
            <NKText variant="heading" accessibilityRole="header">{detail.subject}</NKText>
            <NKText variant="caption" tone="muted">{detail.state === "open" ? "Open case" : "Closed case"} · updated {dateLabel(detail.updated_at)}</NKText>
          </Surface>
          {detail.messages_next_cursor ? <Button variant="secondary" loading={olderMessagesLoading} disabled={olderMessagesLoading || busy} onPress={() => void loadOlderMessages()}>Load earlier messages</Button> : null}
          <View style={{ gap: 10 }}>
            {detail.messages.map((message) => (
              <Card key={message.message_id} variant="outlined" style={{ gap: 6 }}>
                <NKText variant="caption" tone="muted">{message.sender === "member" ? (audience === "client" ? "You" : "Member") : "Support"} · {dateLabel(message.created_at)}</NKText>
                <NKText variant="body" selectable>{message.body}</NKText>
              </Card>
            ))}
          </View>
          {detail.state === "open" && (adminCanReply || adminCanChangeStatus) ? (
            <Surface style={{ gap: 12 }}>
              {adminCanReply ? (
                <>
                  <TextField label={audience === "admin" ? "Reply to member" : "Reply to support"} value={draft} onChangeText={setDraft} multiline maxLength={4000} editable={!busy} placeholder="Write a message" />
                  <Button fullWidth loading={busy} disabled={busy || olderMessagesLoading || !draft.trim()} onPress={() => void submitReply()}>Send reply</Button>
                </>
              ) : null}
              {adminCanChangeStatus ? <Button fullWidth variant="secondary" loading={busy} disabled={busy || olderMessagesLoading} onPress={() => void closeCase()}>Close case</Button> : null}
            </Surface>
          ) : null}
          {audience === "admin" && detail.state === "open" && !adminCanReply && !adminCanChangeStatus ? (
            <InlineAlert tone="info" message="This Platform Admin session can read this case, but it has no reply or status-change permission." />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
