import { ApiError } from "@undugu/api";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert } from "@uvse/nativekit/components/feedback";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { useNativeKitTheme } from "@uvse/nativekit/providers";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AppState,
  ScrollView,
  TextInput,
  View,
  type AppStateStatus,
  type TextInputProps,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useMobileSession } from "./session";

type RecoveryResult =
  | "updated"
  | "expired"
  | "request_uncertain"
  | "confirmation_uncertain"
  | null;

type FormerMemberPasswordResetProps = {
  focused?: boolean;
  onBack: () => void;
};

type Operation = "request" | "confirm";

function safeFailure(failure: unknown, confirming: boolean) {
  if (failure instanceof ApiError && failure.status === 429)
    return "Too many attempts. Wait a moment before trying again.";
  if (
    confirming &&
    failure instanceof ApiError &&
    [403, 404, 422].includes(failure.status)
  )
    return "The code could not be verified. Request another code and try again.";
  if (
    !confirming &&
    failure instanceof ApiError &&
    [403, 404, 422].includes(failure.status)
  )
    return "This reset request could not be completed. Check the details and try again.";
  return null;
}

function ResetField({
  label,
  ...props
}: TextInputProps & { label: string }) {
  const theme = useNativeKitTheme();
  return (
    <View style={{ gap: 6 }}>
      <NKText variant="label">{label}</NKText>
      <TextInput
        {...props}
        accessibilityLabel={label}
        autoCorrect={false}
        placeholderTextColor={theme.colors.muted}
        style={{
          minHeight: 44,
          paddingHorizontal: 12,
          borderWidth: 1,
          borderRadius: 10,
          borderColor: theme.colors.border,
          backgroundColor: theme.colors.surface,
          color: theme.colors.foreground,
          fontFamily: theme.typography.body,
          fontSize: 14,
        }}
      />
    </View>
  );
}

export function formerMemberPasswordRecoveryEnabled() {
  return process.env.EXPO_PUBLIC_UVSE_FORMER_MEMBER_PASSWORD_RECOVERY === "1";
}

export function FormerMemberPasswordResetScreen({
  focused = true,
  onBack,
}: FormerMemberPasswordResetProps) {
  const session = useMobileSession();
  const theme = useNativeKitTheme();
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState("");
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorTitle, setErrorTitle] = useState<string | null>(null);
  const [result, setResult] = useState<RecoveryResult>(null);
  const generation = useRef(0);
  const challengeGeneration = useRef(0);
  const currentOperation = useRef<Operation | null>(null);
  const mounted = useRef(false);
  const focusedRef = useRef(focused);
  const appActive = useRef(
    AppState.currentState !== "background" &&
      AppState.currentState !== "inactive",
  );
  focusedRef.current = focused;

  const clearEnteredValues = useCallback(() => {
    setEmail("");
    setCode("");
    setPassword("");
    setConfirmation("");
  }, []);

  const clearChallenge = useCallback(() => {
    challengeGeneration.current += 1;
    setChallengeId(null);
    setExpiresAt(null);
  }, []);

  const abandonOperation = useCallback(
    (operation: Operation) => {
      generation.current += 1;
      currentOperation.current = null;
      setBusy(false);
      clearEnteredValues();
      clearChallenge();
      setError(null);
      setErrorTitle(null);
      setResult(
        operation === "confirm" ? "confirmation_uncertain" : "request_uncertain",
      );
    },
    [clearChallenge, clearEnteredValues],
  );

  const suspend = useCallback(() => {
    const operation = currentOperation.current;
    if (operation) {
      abandonOperation(operation);
      return;
    }
    generation.current += 1;
    clearEnteredValues();
    setError(null);
    setErrorTitle(null);
  }, [abandonOperation, clearEnteredValues]);

  const expireChallenge = useCallback(() => {
    const operation = currentOperation.current;
    if (operation) {
      abandonOperation(operation);
      return;
    }
    generation.current += 1;
    clearEnteredValues();
    clearChallenge();
    setError(null);
    setErrorTitle(null);
    setResult("expired");
  }, [abandonOperation, clearChallenge, clearEnteredValues]);

  const checkExpiry = useCallback(() => {
    if (expiresAt && Date.parse(expiresAt) <= Date.now()) expireChallenge();
  }, [expireChallenge, expiresAt]);
  const suspendRef = useRef(suspend);
  const checkExpiryRef = useRef(checkExpiry);
  suspendRef.current = suspend;
  checkExpiryRef.current = checkExpiry;

  useEffect(() => {
    mounted.current = true;
    const subscription = AppState.addEventListener(
      "change",
      (state: AppStateStatus) => {
        appActive.current = state !== "background" && state !== "inactive";
        if (!appActive.current) suspendRef.current();
        else checkExpiryRef.current();
      },
    );
    return () => {
      mounted.current = false;
      generation.current += 1;
      currentOperation.current = null;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    if (!focused) suspend();
    else checkExpiry();
  }, [checkExpiry, focused, suspend]);

  useEffect(() => {
    if (!challengeId || !expiresAt) return;
    const remaining = Date.parse(expiresAt) - Date.now();
    if (remaining <= 0) {
      expireChallenge();
      return;
    }
    const challengeTicket = challengeGeneration.current;
    const timeout = setTimeout(() => {
      if (challengeGeneration.current === challengeTicket) expireChallenge();
    }, remaining);
    return () => clearTimeout(timeout);
  }, [challengeId, expiresAt, expireChallenge]);

  function isCurrent(ticket: number) {
    return (
      mounted.current &&
      generation.current === ticket &&
      focusedRef.current &&
      appActive.current
    );
  }

  async function requestCode() {
    if (busy || !focusedRef.current || !appActive.current) return;
    const submittedEmail = email.trim();
    const ticket = ++generation.current;
    currentOperation.current = "request";
    setBusy(true);
    setEmail("");
    setCode("");
    setPassword("");
    setConfirmation("");
    clearChallenge();
    setError(null);
    setErrorTitle(null);
    setResult(null);
    try {
      const response =
        await session.services.authentication.startFormerMemberPasswordReset({
          audience: "client",
          email: submittedEmail,
        });
      if (!isCurrent(ticket)) return;
      const expiry = Date.parse(response.expires_at);
      if (
        !/^[0-9a-f-]{36}$/i.test(response.challenge_id) ||
        !Number.isFinite(expiry) ||
        expiry <= Date.now()
      ) {
        setResult("request_uncertain");
        return;
      }
      challengeGeneration.current += 1;
      setChallengeId(response.challenge_id);
      setExpiresAt(response.expires_at);
    } catch (failure) {
      if (!isCurrent(ticket)) return;
      const definiteError = safeFailure(failure, false);
      if (definiteError) {
        setError(definiteError);
        setErrorTitle("Reset code could not be requested");
      } else setResult("request_uncertain");
    } finally {
      if (isCurrent(ticket)) {
        currentOperation.current = null;
        setBusy(false);
      }
    }
  }

  async function updatePassword() {
    if (
      busy ||
      !challengeId ||
      !expiresAt ||
      !focusedRef.current ||
      !appActive.current
    )
      return;
    if (Date.parse(expiresAt) <= Date.now()) {
      expireChallenge();
      return;
    }
    const challenge = challengeId;
    const submittedCode = code;
    const submittedPassword = password;
    const ticket = ++generation.current;
    currentOperation.current = "confirm";
    setBusy(true);
    setError(null);
    setErrorTitle(null);
    setCode("");
    setPassword("");
    setConfirmation("");
    try {
      await session.services.authentication.confirmFormerMemberPasswordReset({
        challenge_id: challenge,
        code: submittedCode,
        new_password: submittedPassword,
      });
      if (!isCurrent(ticket)) return;
      currentOperation.current = null;
      clearChallenge();
      setResult("updated");
    } catch (failure) {
      if (!isCurrent(ticket)) return;
      currentOperation.current = null;
      const definiteError = safeFailure(failure, true);
      if (definiteError) {
        setError(definiteError);
        setErrorTitle("The code could not be verified");
      } else {
        clearChallenge();
        setResult("confirmation_uncertain");
      }
    } finally {
      if (isCurrent(ticket)) {
        currentOperation.current = null;
        setBusy(false);
      }
    }
  }

  const themeBackground = theme.colors.canvas;
  return (
    <Surface level="canvas" style={{ flex: 1, backgroundColor: themeBackground }}>
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          gap: 16,
          paddingHorizontal: 24,
          paddingTop: 24 + insets.top,
          paddingBottom: 20 + insets.bottom,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={{ gap: 8 }}>
          <NKText variant="label" tone="success">
            FORMER MEMBER
          </NKText>
          <NKText accessibilityRole="header" variant="title">
            Reset your password
          </NKText>
          <NKText tone="muted">
            Restore restricted access to earlier receipts and approved claims.
            You will still need your authenticator to sign in.
          </NKText>
        </View>

        {error ? (
          <InlineAlert
            message={error}
            title={errorTitle ?? "The request could not be completed"}
            tone="danger"
          />
        ) : null}
        {result === "updated" ? (
          <InlineAlert
            message="Password updated. Sign in with your new password and authenticator."
            tone="info"
          />
        ) : null}
        {result === "expired" ? (
          <InlineAlert
            message="The reset code expired. Request a new code to continue."
            title="Reset code expired"
            tone="warning"
          />
        ) : null}
        {result === "request_uncertain" ? (
          <InlineAlert
            message="We could not confirm whether the code request completed. You can start another reset."
            title="Reset code status is uncertain"
            tone="warning"
          />
        ) : null}
        {result === "confirmation_uncertain" ? (
          <InlineAlert
            message="We could not confirm whether the password changed. Try signing in with the new password and your authenticator. If sign-in fails, start a new reset."
            title="Password update status is uncertain"
            tone="warning"
          />
        ) : null}

        {!result || result === "expired" ? (
          <>
            {!challengeId ? (
              <>
                <ResetField
                  autoCapitalize="none"
                  autoComplete="email"
                  editable={!busy}
                  keyboardType="email-address"
                  label="Email address"
                  maxLength={320}
                  onChangeText={setEmail}
                  placeholder="you@example.com"
                  value={email}
                />
                <Button
                  accessibilityLabel="Send former-member reset code"
                  disabled={
                    busy ||
                    !/^.{3,320}$/.test(email.trim()) ||
                    !email.includes("@")
                  }
                  fullWidth
                  loading={busy}
                  onPress={() => void requestCode()}
                >
                  Send reset code
                </Button>
              </>
            ) : (
              <>
                <NKText tone="muted">
                  If this account is eligible, a reset code has been sent to its
                  verified email. The code expires at{" "}
                  {new Date(expiresAt!).toLocaleTimeString("en-KE", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                  .
                </NKText>
                <ResetField
                  autoComplete="one-time-code"
                  editable={!busy}
                  keyboardType="number-pad"
                  label="Password reset code"
                  maxLength={6}
                  onChangeText={setCode}
                  value={code}
                />
                <ResetField
                  autoComplete="new-password"
                  editable={!busy}
                  label="New password"
                  maxLength={128}
                  onChangeText={setPassword}
                  placeholder="At least 8 characters"
                  secureTextEntry
                  value={password}
                />
                <ResetField
                  autoComplete="new-password"
                  editable={!busy}
                  label="Confirm new password"
                  maxLength={128}
                  onChangeText={setConfirmation}
                  secureTextEntry
                  value={confirmation}
                />
                <Button
                  accessibilityLabel="Update former-member password"
                  disabled={
                    busy ||
                    !/^\d{6}$/.test(code) ||
                    password.length < 8 ||
                    password !== confirmation
                  }
                  fullWidth
                  loading={busy}
                  onPress={() => void updatePassword()}
                >
                  Update password
                </Button>
                <Button
                  disabled={busy}
                  fullWidth
                  onPress={() => {
                    clearChallenge();
                    setCode("");
                    setPassword("");
                    setConfirmation("");
                    setEmail("");
                    setError(null);
                    setErrorTitle(null);
                  }}
                  tone="neutral"
                  variant="outline"
                >
                  Request another code
                </Button>
              </>
            )}
          </>
        ) : result === "request_uncertain" ||
          result === "confirmation_uncertain" ? (
          <Button
            disabled={busy}
            fullWidth
            onPress={() => setResult(null)}
            tone="neutral"
            variant="outline"
          >
            Start another reset
          </Button>
        ) : null}
        <Button
          fullWidth
          onPress={() => {
            generation.current += 1;
            currentOperation.current = null;
            setBusy(false);
            clearEnteredValues();
            clearChallenge();
            setError(null);
            setErrorTitle(null);
            setResult(null);
            onBack();
          }}
          tone="neutral"
          variant="outline"
        >
          Back to sign in
        </Button>
      </ScrollView>
    </Surface>
  );
}
