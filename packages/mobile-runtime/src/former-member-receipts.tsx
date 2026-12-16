import {
  ApiError,
  type FormerMemberLoginChallengeView,
  type FormerMemberSessionView,
  type FormerMemberTransferDisputeView,
} from "@undugu/api";
import type { FinanceStatementItem } from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert, StateCard } from "@uvse/nativekit/components/feedback";
import { Card, NKText, Surface } from "@uvse/nativekit/components/layouts";
import { useNativeKitTheme } from "@uvse/nativekit/providers";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AppState,
  ScrollView,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useMobileSession } from "./session";
import { formatGrowKes } from "./grow-money";

type Stage = "credentials" | "totp" | "receipts";

const PAGE_SIZE = 25;
const OPAQUE_CREDENTIAL = /^[A-Za-z0-9_-]{43}$/;
const DISPUTE_REFERENCE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isOpaqueCredential(value: unknown): value is string {
  return typeof value === "string" && OPAQUE_CREDENTIAL.test(value);
}

function sessionAccessToken(value: unknown): string | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const token = (value as Record<string, unknown>).access_token;
  return isOpaqueCredential(token) ? token : null;
}

function isFormerMemberSession(value: unknown): value is FormerMemberSessionView {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const response = value as Record<string, unknown>;
  return (
    response.purpose === "former_member" &&
    isOpaqueCredential(response.access_token) &&
    typeof response.expires_at === "string" &&
    isFutureDate(response.expires_at)
  );
}

function isFormerMemberChallenge(
  value: unknown,
): value is FormerMemberLoginChallengeView {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const challenge = value as Record<string, unknown>;
  return (
    typeof challenge.challenge_id === "string" &&
    isOpaqueCredential(challenge.challenge_token) &&
    typeof challenge.expires_at === "string" &&
    isFutureDate(challenge.expires_at) &&
    (challenge.purpose === undefined || challenge.purpose === "login_totp") &&
    (challenge.required_factor === undefined || challenge.required_factor === "totp")
  );
}

function isFormerMemberDispute(value: unknown): value is FormerMemberTransferDisputeView {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const dispute = value as Record<string, unknown>;
  return (
    typeof dispute.dispute_id === "string" &&
    DISPUTE_REFERENCE.test(dispute.dispute_id) &&
    typeof dispute.amount_minor === "string" &&
    /^[1-9][0-9]{0,18}$/.test(dispute.amount_minor) &&
    formatGrowKes(dispute.amount_minor) !== "KES —" &&
    (dispute.currency === undefined || dispute.currency === "KES") &&
    typeof dispute.opened_at === "string" &&
    Number.isFinite(Date.parse(dispute.opened_at)) &&
    (dispute.state === "pending" ||
      dispute.state === "closed" ||
      dispute.state === "settled")
  );
}

export function formerMemberReceiptsEnabled() {
  return process.env.EXPO_PUBLIC_UVSE_FORMER_MEMBER_RECEIPTS === "1";
}

function safeMessage(failure: unknown) {
  if (!(failure instanceof ApiError))
    return "Unable to connect. Check your connection and retry.";
  if (failure.status === 401)
    return "The sign-in could not be verified. Check your details or code and try again.";
  if (failure.status === 429)
    return "Too many attempts. Wait a moment before trying again.";
  if (failure.status === 403 || failure.status === 404)
    return "Former-member receipt access is not available for these details.";
  return "Receipts could not be loaded. Please retry.";
}

function isFutureDate(value: string) {
  const time = Date.parse(value);
  return Number.isFinite(time) && time > Date.now();
}

function formatReceiptDate(value: string) {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? date.toLocaleString("en-KE", {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "Date unavailable";
}

function disputeStateLabel(state: FormerMemberTransferDisputeView["state"]) {
  switch (state) {
    case "pending":
      return "In review";
    case "closed":
      return "Closed";
    case "settled":
      return "Settled";
  }
}

function formatOperation(value: string) {
  const formatted = value
    .replace(/[._-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return formatted ? formatted.replace(/^\w/, (letter) => letter.toUpperCase()) : "Wallet transaction";
}

function ReceiptRow({ item }: { item: FinanceStatementItem }) {
  const theme = useNativeKitTheme();
  const direction = item.direction === "credit" ? "Money received" : "Money sent";
  return (
    <Card>
      <View style={{ gap: 8 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}>
          <View style={{ flex: 1, gap: 3 }}>
            <NKText variant="label">{formatOperation(item.operation)}</NKText>
            <NKText tone="muted">{direction}</NKText>
            <NKText tone="muted">{formatReceiptDate(item.posted_at)}</NKText>
          </View>
          <NKText
            accessibilityLabel={`${direction}, ${formatGrowKes(item.amount_minor)}`}
            style={{ color: item.direction === "credit" ? theme.colors.success : theme.colors.foreground }}
            variant="label"
          >
            {formatGrowKes(item.amount_minor)}
          </NKText>
        </View>
        <NKText selectable tone="muted">Reference: {item.entry_id}</NKText>
      </View>
    </Card>
  );
}

function ReceiptField({ label, ...props }: TextInputProps & { label: string }) {
  const theme = useNativeKitTheme();
  const [focused, setFocused] = useState(false);
  const { onBlur, onFocus } = props;
  return (
    <View style={{ gap: 6 }}>
      <NKText variant="label">{label}</NKText>
      <View
        style={{
          minHeight: 48,
          justifyContent: "center",
          paddingHorizontal: 14,
          borderWidth: 1,
          borderRadius: 12,
          borderColor: focused ? theme.colors.focus : theme.colors.border,
          backgroundColor: theme.colors.surface,
        }}
      >
        <TextInput
          {...props}
          accessibilityLabel={label}
          autoCorrect={false}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          placeholderTextColor={theme.colors.muted}
          style={[
            {
              minHeight: 44,
              paddingVertical: 8,
              color: theme.colors.foreground,
              fontFamily: theme.typography.body,
              fontSize: 15,
            },
            props.style,
          ]}
        />
      </View>
    </View>
  );
}

export function FormerMemberReceiptsScreen({
  focused,
  focusGuard,
  onBack,
}: {
  focused: boolean;
  focusGuard?: { current: boolean };
  onBack: () => void;
}) {
  const { audience, services } = useMobileSession();
  const api = services.formerMemberReceipts;
  const theme = useNativeKitTheme();
  const insets = useSafeAreaInsets();
  const [stage, setStage] = useState<Stage>("credentials");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [expiresAtMs, setExpiresAtMs] = useState<number | null>(null);
  const [items, setItems] = useState<FinanceStatementItem[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [disputeReference, setDisputeReference] = useState("");
  const [disputeResult, setDisputeResult] =
    useState<FormerMemberTransferDisputeView | null>(null);
  const [disputeBusy, setDisputeBusy] = useState(false);
  const [disputeError, setDisputeError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const accessToken = useRef<string | null>(null);
  const challengeToken = useRef<string | null>(null);
  const expiry = useRef(0);
  const operation = useRef(0);
  const disputeOperation = useRef(0);
  const mounted = useRef(true);
  const focusedRef = useRef(focused);
  const appActive = useRef(
    AppState.currentState !== "background" && AppState.currentState !== "inactive",
  );
  focusedRef.current = focused;

  const clearLocalState = useCallback((message: string | null = null) => {
    operation.current += 1;
    disputeOperation.current += 1;
    const formerToken = accessToken.current;
    accessToken.current = null;
    challengeToken.current = null;
    expiry.current = 0;
    setExpiresAtMs(null);
    setItems([]);
    setNextCursor(null);
    setStage("credentials");
    setEmail("");
    setPassword("");
    setCode("");
    setBusy(false);
    setLoading(false);
    setLoadingMore(false);
    setDisputeReference("");
    setDisputeResult(null);
    setDisputeBusy(false);
    setDisputeError(null);
    setError(null);
    setNotice(message);
    if (formerToken) void api.logout(formerToken).catch(() => undefined);
  }, [api]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      operation.current += 1;
      disputeOperation.current += 1;
      const formerToken = accessToken.current;
      accessToken.current = null;
      challengeToken.current = null;
      expiry.current = 0;
      if (formerToken) void api.logout(formerToken).catch(() => undefined);
    };
  }, [api]);

  useEffect(() => {
    if (!focused) clearLocalState();
  }, [clearLocalState, focused]);

  const expireSession = useCallback(() => {
    if (accessToken.current) clearLocalState("Your receipt session expired. Sign in again to continue.");
  }, [clearLocalState]);

  const expireChallenge = useCallback(() => {
    operation.current += 1;
    challengeToken.current = null;
    expiry.current = 0;
    setExpiresAtMs(null);
    setStage("credentials");
    setCode("");
    setBusy(false);
    setError("The sign-in challenge expired. Start again to request a new one.");
  }, []);

  useEffect(() => {
    if (expiresAtMs === null) return;
    const delay = expiresAtMs - Date.now();
    const expireCurrent = () => {
      if (expiry.current !== expiresAtMs) return;
      if (stage === "receipts") {
        if (accessToken.current) expireSession();
      } else if (challengeToken.current) expireChallenge();
    };
    if (delay <= 0) {
      expireCurrent();
      return;
    }
    const timer = setTimeout(expireCurrent, delay);
    return () => clearTimeout(timer);
  }, [expiresAtMs, expireChallenge, expireSession, stage]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextState) => {
      if (nextState !== "active") {
        appActive.current = false;
        operation.current += 1;
        if (accessToken.current) clearLocalState();
        else {
          setPassword("");
          setCode("");
          setBusy(false);
        }
        return;
      }
      appActive.current = true;
      if (focusedRef.current && accessToken.current && expiry.current <= Date.now())
        expireSession();
      else if (focusedRef.current && challengeToken.current && expiry.current <= Date.now())
        expireChallenge();
    });
    return () => subscription.remove();
  }, [clearLocalState, expireChallenge, expireSession]);

  function isCurrent(ticket: number) {
    return (
      mounted.current &&
      focusedRef.current &&
      appActive.current &&
      focusGuard?.current !== false &&
      operation.current === ticket
    );
  }

  function isLiveFormerSession(token: string) {
    return (
      mounted.current &&
      focusedRef.current &&
      appActive.current &&
      focusGuard?.current !== false &&
      accessToken.current === token &&
      expiry.current > Date.now()
    );
  }

  async function readPage(ticket: number, cursor?: string, append = false) {
    const token = accessToken.current;
    if (!token || expiry.current <= Date.now()) {
      expireSession();
      return;
    }
    if (append) setLoadingMore(true);
    else setLoading(true);
    setError(null);
    try {
      const page = await api.readReceipts(token, cursor, PAGE_SIZE);
      if (!isCurrent(ticket) || accessToken.current !== token) return;
      if (expiry.current <= Date.now()) {
        expireSession();
        return;
      }
      setItems((current) => {
        const combined = append ? [...current, ...page.items] : page.items;
        const seen = new Set<string>();
        return combined.filter((item) => {
          if (seen.has(item.entry_id)) return false;
          seen.add(item.entry_id);
          return true;
        });
      });
      setNextCursor(page.next_cursor ?? null);
    } catch (failure) {
      if (!isCurrent(ticket) || accessToken.current !== token) return;
      if (failure instanceof ApiError && failure.status === 401) {
        expireSession();
        return;
      }
      setError(safeMessage(failure));
    } finally {
      if (isCurrent(ticket)) {
        if (append) setLoadingMore(false);
        else setLoading(false);
      }
    }
  }

  async function beginLogin() {
    if (busy || audience !== "client") return;
    const ticket = ++operation.current;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const challenge = await api.beginLogin({ email: email.trim(), password });
      if (!isCurrent(ticket)) return;
      if (!isFormerMemberChallenge(challenge))
        throw new Error("The former-member sign-in challenge was invalid.");
      challengeToken.current = challenge.challenge_token;
      expiry.current = Date.parse(challenge.expires_at);
      setExpiresAtMs(expiry.current);
      setPassword("");
      setCode("");
      setStage("totp");
    } catch (failure) {
      if (isCurrent(ticket)) setError(safeMessage(failure));
    } finally {
      if (isCurrent(ticket)) setBusy(false);
    }
  }

  async function completeLogin() {
    if (busy || audience !== "client") return;
    const challenge = challengeToken.current;
    const challengeExpiresAt = expiry.current;
    if (!isOpaqueCredential(challenge) || !/^\d{6}$/.test(code)) return;
    if (challengeExpiresAt <= Date.now()) {
      expireChallenge();
      return;
    }
    const ticket = ++operation.current;
    setBusy(true);
    setError(null);
    setCode("");
    try {
      const session = await api.completeLogin(challenge, code);
      const token = sessionAccessToken(session);
      const challengeStillCurrent =
        challengeToken.current === challenge &&
        expiry.current === challengeExpiresAt &&
        challengeExpiresAt > Date.now();
      if (!isCurrent(ticket) || !challengeStillCurrent) {
        if (isCurrent(ticket) && challengeExpiresAt <= Date.now()) expireChallenge();
        else if (
          !isCurrent(ticket) &&
          token &&
          challengeToken.current === challenge
        )
          clearLocalState("Sign-in was interrupted. Start again to continue.");
        if (token) void api.logout(token).catch(() => undefined);
        return;
      }
      if (!isFormerMemberSession(session)) {
        if (token) void api.logout(token).catch(() => undefined);
        throw new Error("The former-member session was invalid or expired.");
      }
      challengeToken.current = null;
      accessToken.current = session.access_token;
      expiry.current = Date.parse(session.expires_at);
      setExpiresAtMs(expiry.current);
      setStage("receipts");
      setItems([]);
      setNextCursor(null);
      await readPage(ticket);
    } catch (failure) {
      if (isCurrent(ticket)) setError(safeMessage(failure));
    } finally {
      if (isCurrent(ticket)) setBusy(false);
    }
  }

  function changeDisputeReference(value: string) {
    disputeOperation.current += 1;
    setDisputeReference(value);
    setDisputeBusy(false);
    setDisputeResult(null);
    setDisputeError(null);
  }

  async function checkDisputeStatus() {
    const token = accessToken.current;
    const disputeId = disputeReference.trim();
    if (!token || expiry.current <= Date.now()) {
      expireSession();
      return;
    }
    if (!isLiveFormerSession(token)) return;
    if (!DISPUTE_REFERENCE.test(disputeId)) return;

    const ticket = ++disputeOperation.current;
    setDisputeBusy(true);
    setDisputeError(null);
    setDisputeResult(null);
    try {
      const result = await api.readDispute(token, disputeId);
      if (ticket !== disputeOperation.current || !isLiveFormerSession(token)) return;
      if (
        !isFormerMemberDispute(result) ||
        result.dispute_id.toLowerCase() !== disputeId.toLowerCase()
      ) {
        setDisputeError("This dispute is unavailable for this account or reference.");
        return;
      }
      setDisputeResult(result);
    } catch (failure) {
      if (ticket !== disputeOperation.current || !isLiveFormerSession(token)) return;
      if (failure instanceof ApiError && failure.status === 401) {
        expireSession();
        return;
      }
      setDisputeError(
        failure instanceof ApiError
          ? "This dispute is unavailable for this account or reference."
          : "Unable to check this reference. Please retry.",
      );
    } finally {
      if (ticket === disputeOperation.current && isLiveFormerSession(token))
        setDisputeBusy(false);
    }
  }

  if (audience !== "client")
    return (
      <StateCard
        state="unauthorized"
        title="Former-member receipts are Client-only"
        message="Open this page from the Undugu Vero Client sign-in screen."
      />
    );

  const showReceipts =
    stage === "receipts" &&
    focused &&
    accessToken.current !== null &&
    expiry.current > Date.now();

  return (
    <Surface level="canvas" style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          gap: 16,
          paddingHorizontal: 24,
          paddingTop: 20 + insets.top,
          paddingBottom: 20 + insets.bottom,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={{ gap: 8 }}>
          <NKText accessibilityRole="header" variant="title">Former-member receipts</NKText>
          <NKText tone="muted">
            View private receipts from your original wallet, including linked settlements of earlier transactions.
          </NKText>
        </View>
        {error ? <InlineAlert message={error} title="Receipts unavailable" tone="danger" /> : null}
        {notice ? <InlineAlert message={notice} tone="success" /> : null}

        {stage === "credentials" ? (
          <View style={{ gap: 14 }}>
            <ReceiptField
              autoCapitalize="none"
              autoComplete="email"
              editable={!busy}
              keyboardType="email-address"
              label="Email address"
              onChangeText={setEmail}
              placeholder="you@example.com"
              textContentType="emailAddress"
              value={email}
            />
            <ReceiptField
              autoComplete="current-password"
              editable={!busy}
              label="Password"
              onChangeText={setPassword}
              placeholder="Enter your password"
              secureTextEntry
              textContentType="password"
              value={password}
            />
            <Button
              accessibilityLabel="Continue securely"
              disabled={busy || !email.includes("@") || password.length === 0}
              fullWidth
              loading={busy}
              onPress={() => void beginLogin()}
            >
              Continue securely
            </Button>
          </View>
        ) : null}

        {stage === "totp" ? (
          <View style={{ gap: 14 }}>
            <NKText tone="muted">Enter the six-digit code from your authenticator app.</NKText>
            <ReceiptField
              autoComplete="one-time-code"
              editable={!busy}
              keyboardType="number-pad"
              label="Authenticator code"
              maxLength={6}
              onChangeText={(value) => setCode(value.replace(/\D/g, "").slice(0, 6))}
              placeholder="000000"
              textContentType="oneTimeCode"
              value={code}
            />
            <Button
              accessibilityLabel="Verify and view receipts"
              disabled={busy || !/^\d{6}$/.test(code)}
              fullWidth
              loading={busy}
              onPress={() => void completeLogin()}
            >
              Verify and view receipts
            </Button>
            <Button
              disabled={busy}
              fullWidth
              onPress={() => clearLocalState()}
              tone="neutral"
              variant="outline"
            >
              Back to sign in
            </Button>
          </View>
        ) : null}

        {showReceipts ? (
          <View style={{ gap: 12 }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
              <NKText accessibilityRole="header" variant="heading">Private receipt history</NKText>
              <Button accessibilityLabel="Sign out" onPress={() => clearLocalState("You have signed out of receipt access.")} size="sm" tone="neutral" variant="outline">
                Sign out
              </Button>
            </View>
            {loading && items.length === 0 ? (
              <StateCard state="loading" title="Loading receipts" message="Checking your private transaction history." />
            ) : null}
            {!loading && items.length === 0 && !error ? (
              <StateCard state="empty" title="No receipts to show" message="No posted wallet receipts were found for this account." />
            ) : null}
            {items.map((item) => <ReceiptRow key={item.entry_id} item={item} />)}
            {error ? (
              <Button disabled={loading} fullWidth loading={loading} onPress={() => void readPage(++operation.current)} variant="outline">
                Retry
              </Button>
            ) : null}
            {nextCursor ? (
              <Button
                accessibilityLabel="Load more receipts"
                disabled={loadingMore || loading}
                fullWidth
                loading={loadingMore}
                onPress={() => void readPage(++operation.current, nextCursor, true)}
                variant="secondary"
              >
                Load more receipts
              </Button>
            ) : null}
            <Card>
              <View style={{ gap: 12 }}>
                <View style={{ gap: 4 }}>
                  <NKText variant="label">Check a prior dispute</NKText>
                  <NKText tone="muted">Enter the reference shown when you filed the dispute.</NKText>
                </View>
                <ReceiptField
                  autoCapitalize="none"
                  label="Dispute reference"
                  onChangeText={changeDisputeReference}
                  placeholder="Dispute reference"
                  value={disputeReference}
                />
                <Button
                  accessibilityLabel="Check dispute status"
                  disabled={disputeBusy || !DISPUTE_REFERENCE.test(disputeReference.trim())}
                  fullWidth
                  loading={disputeBusy}
                  onPress={() => void checkDisputeStatus()}
                  variant="outline"
                >
                  Check dispute status
                </Button>
                {disputeError ? (
                  <InlineAlert message={disputeError} title="Status unavailable" tone="warning" />
                ) : null}
                {disputeResult ? (
                  <View accessibilityLabel="Dispute status details" style={{ gap: 6 }}>
                    <NKText>Status: {disputeStateLabel(disputeResult.state)}</NKText>
                    <NKText>Opened: {formatReceiptDate(disputeResult.opened_at)}</NKText>
                    <NKText>Amount: {formatGrowKes(disputeResult.amount_minor)}</NKText>
                  </View>
                ) : null}
              </View>
            </Card>
          </View>
        ) : null}

        <Button fullWidth onPress={onBack} tone="neutral" variant="outline">
          Back to sign in
        </Button>
        <NKText style={{ color: theme.colors.muted, textAlign: "center" }}>
          Receipt access ends automatically when this short-lived session expires or you leave this page.
        </NKText>
      </ScrollView>
    </Surface>
  );
}
