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
  if (error.code === "support_case_revision_conflict")
    return "This case changed in another session. Reload it before trying again.";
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
  const adminCanReply = audience === "client" || currentSession?.capabilities.includes("support.case.reply") === true;
  const adminCanChangeStatus = audience === "admin" && currentSession?.capabilities.includes("support.case.status") === true;
  const [adminVerified, setAdminVerified] = useState(false);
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
  const backgrounded = useRef(false);
  const createKey = useRef<RetryKey>(null);
  const replyKey = useRef<RetryKey>(null);
  const closeKey = useRef<RetryKey>(null);

  function clearPrivateState() {
    generation.current += 1;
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
      setTotp("");
    }
  }

  async function loadQueue(nextCursor?: string) {
    if (audience === "admin" && !adminVerified) return;
    const ticket = ++generation.current;
    const append = Boolean(nextCursor);
    setQueueLoading(true);
    setQueueError(null);
    if (!append) {
      setCases([]);
      setCursor(null);
    }
    try {
      const page = await session.services.support.listCases(audience, {
        ...(nextCursor ? { cursor: nextCursor } : {}),
        ...(audience === "admin" ? { state: queueState } : {}),
        limit: 25,
      });
      if (ticket !== generation.current) return;
      setCases((current) => append ? [...current, ...page.items] : page.items);
      setCursor(page.next_cursor);
    } catch (error) {
      if (ticket !== generation.current) return;
      if (audience === "admin" && error instanceof ApiError && error.code === "mfa_recent_proof_required") {
        setAdminVerified(false);
        setTotp("");
        setCases([]);
        setCursor(null);
        setDetail(null);
        setQueueError("Verify your authenticator again to access the support queue.");
      } else setQueueError(failureMessage(error));
    } finally {
      if (ticket === generation.current) setQueueLoading(false);
    }
  }

  async function openCase(caseId: string) {
    const ticket = ++generation.current;
    setDetail(null);
    setCreating(false);
    setSubject("");
    setDraft("");
    setDetailError(null);
    setDetailLoading(true);
    setActionError(null);
    try {
      const loaded = await session.services.support.readCase(audience, caseId, { messagesLimit: 50 });
      if (ticket === generation.current) setDetail(loaded);
    } catch (error) {
      if (ticket !== generation.current) return;
      if (audience === "admin" && error instanceof ApiError && error.code === "mfa_recent_proof_required") {
        setAdminVerified(false);
        setTotp("");
        setCases([]);
        setDetail(null);
        setQueueError("Verify your authenticator again to access this case.");
      } else setDetailError(failureMessage(error));
    } finally {
      if (ticket === generation.current) setDetailLoading(false);
    }
  }

  async function verifyAdmin() {
    if (verifying || !/^\d{6}$/.test(totp)) return;
    const ticket = ++generation.current;
    setVerifying(true);
    setQueueError(null);
    try {
      const proof = await session.proveBusinessTotp(totp);
      if (ticket !== generation.current) return;
      if (!proof?.verified) throw new Error("Authenticator verification failed.");
      setTotp("");
      setAdminVerified(true);
    } catch (error) {
      if (ticket === generation.current) setQueueError(failureMessage(error));
    } finally {
      if (ticket === generation.current) {
        setTotp("");
        setVerifying(false);
      }
    }
  }

  async function loadOlderMessages() {
    if (!detail?.messages_next_cursor || olderMessagesLoading) return;
    const caseAtStart = detail;
    const cursorAtStart = detail.messages_next_cursor;
    const ticket = generation.current;
    setOlderMessagesLoading(true);
    setActionError(null);
    try {
      const older = await session.services.support.readCase(audience, detail.case_id, {
        messagesCursor: cursorAtStart,
        messagesLimit: 50,
      });
      if (ticket !== generation.current) return;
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
      if (ticket !== generation.current) return;
      if (audience === "admin" && error instanceof ApiError && error.code === "mfa_recent_proof_required") {
        setAdminVerified(false);
        setCases([]);
        setDetail(null);
        setTotp("");
        setQueueError("Verify your authenticator again to continue.");
      } else setActionError(failureMessage(error));
    } finally {
      if (ticket === generation.current) setOlderMessagesLoading(false);
    }
  }

  async function submitCreate() {
    const cleanSubject = subject.trim();
    const cleanBody = draft.trim();
    if (busy || !cleanSubject || !cleanBody) return;
    const fingerprint = JSON.stringify([cleanSubject, cleanBody]);
    const key = stableKey(createKey, fingerprint);
    const ticket = ++generation.current;
    setBusy(true);
    setActionError(null);
    try {
      const created = await session.services.support.createClientCase(
        { subject: cleanSubject, body: cleanBody },
        key,
      );
      if (ticket !== generation.current) return;
      createKey.current = null;
      setCases((current) => upsertCase(current, created));
      setDetail(created);
      setCreating(false);
      setSubject("");
      setDraft("");
    } catch (error) {
      if (ticket === generation.current) setActionError(failureMessage(error));
    } finally {
      if (ticket === generation.current) setBusy(false);
    }
  }

  async function submitReply() {
    if (!detail || busy || !draft.trim() || detail.state !== "open" || !adminCanReply) return;
    const body = { body: draft.trim(), expected_version: detail.version };
    const key = stableKey(replyKey, JSON.stringify([detail.case_id, body]));
    const ticket = ++generation.current;
    setBusy(true);
    setActionError(null);
    try {
      const updated = await session.services.support.reply(audience, detail.case_id, body, key);
      if (ticket !== generation.current) return;
      replyKey.current = null;
      setDetail(updated);
      setCases((current) => upsertCase(current, updated));
      setDraft("");
    } catch (error) {
      if (ticket !== generation.current) return;
      if (audience === "admin" && error instanceof ApiError && error.code === "mfa_recent_proof_required") {
        setAdminVerified(false);
        setCases([]);
        setDetail(null);
        setTotp("");
        setQueueError("Verify your authenticator again to continue.");
      } else setActionError(failureMessage(error));
    } finally {
      if (ticket === generation.current) setBusy(false);
    }
  }

  async function closeCase() {
    if (!detail || busy || detail.state !== "open" || !adminCanChangeStatus) return;
    const body = { state: "closed" as const, expected_version: detail.version };
    const key = stableKey(closeKey, JSON.stringify([detail.case_id, body]));
    const ticket = ++generation.current;
    setBusy(true);
    setActionError(null);
    try {
      const updated = await session.services.support.changeAdminCaseState(detail.case_id, body, key);
      if (ticket !== generation.current) return;
      closeKey.current = null;
      setDetail(updated);
      setCases((current) => upsertCase(current, updated));
    } catch (error) {
      if (ticket !== generation.current) return;
      if (error instanceof ApiError && error.code === "mfa_recent_proof_required") {
        setAdminVerified(false);
        setCases([]);
        setDetail(null);
        setTotp("");
        setQueueError("Verify your authenticator again to continue.");
      } else setActionError(failureMessage(error));
    } finally {
      if (ticket === generation.current) setBusy(false);
    }
  }

  useEffect(() => {
    if (audience === "client" || adminVerified) void loadQueue();
  }, [audience, adminVerified, queueState]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") {
        backgrounded.current = true;
        clearPrivateState();
      } else if (backgrounded.current) {
        backgrounded.current = false;
        if (audience === "client") void loadQueue();
      }
    });
    return () => {
      subscription.remove();
      generation.current += 1;
      createKey.current = null;
      replyKey.current = null;
      closeKey.current = null;
    };
  }, [audience]);

  function backToQueue() {
    generation.current += 1;
    setDetail(null);
    setCreating(false);
    setSubject("");
    setDraft("");
    setActionError(null);
    setDetailError(null);
    setOlderMessagesLoading(false);
    setBusy(false);
    replyKey.current = null;
    closeKey.current = null;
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

  if (audience === "admin" && !adminVerified) {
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
          <Button variant="ghost" onPress={backToQueue}>Back to support queue</Button>
        </View>
      ) : null}
      {actionError ? <InlineAlert tone="danger" message={actionError} /> : null}
      {detailError ? <InlineAlert tone="danger" message={detailError} /> : null}
      {audience === "admin" && !detail && !creating ? (
        <Tabs
          items={[{ key: "open", label: "Open" }, { key: "closed", label: "Closed" }]}
          value={queueState}
          variant="segmented"
          onChange={(value) => {
            if (value === "open" || value === "closed") {
              generation.current += 1;
              setQueueState(value);
              setDetail(null);
              setBusy(false);
              setQueueError(null);
            }
          }}
        />
      ) : null}
      {!detail && !creating ? (
        <>
          {audience === "client" ? <Button fullWidth onPress={() => { setCreating(true); setDetailError(null); setQueueError(null); }}>Open a support case</Button> : null}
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
          {detail.messages_next_cursor ? <Button variant="secondary" loading={olderMessagesLoading} disabled={olderMessagesLoading} onPress={() => void loadOlderMessages()}>Load earlier messages</Button> : null}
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
                  <Button fullWidth loading={busy} disabled={busy || !draft.trim()} onPress={() => void submitReply()}>Send reply</Button>
                </>
              ) : null}
              {adminCanChangeStatus ? <Button fullWidth variant="secondary" loading={busy} disabled={busy} onPress={() => void closeCase()}>Close case</Button> : null}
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
