import { ApiError } from "@undugu/api";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert } from "@uvse/nativekit/components/feedback";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { useNativeKitTheme } from "@uvse/nativekit/providers";
import { useState } from "react";
import { ScrollView, TextInput, View, type TextInputProps } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useMobileSession } from "./session";

type FormerMemberPasswordResetProps = {
  onBack: () => void;
};

function safeFailure(failure: unknown, confirming: boolean) {
  if (failure instanceof ApiError && failure.status === 429)
    return "Too many attempts. Wait a moment before trying again.";
  if (confirming && failure instanceof ApiError && [403, 404, 422].includes(failure.status))
    return "The code could not be verified. Check it or request a new code.";
  return "Unable to complete the request. Check your connection and try again.";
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
  onBack,
}: FormerMemberPasswordResetProps) {
  const session = useMobileSession();
  const theme = useNativeKitTheme();
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState("");
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function requestCode() {
    if (busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result = await session.services.authentication.startFormerMemberPasswordReset({
        audience: "client",
        email: email.trim(),
      });
      setChallengeId(result.challenge_id);
      setCode("");
      setPassword("");
      setConfirmation("");
      setNotice(
        "If this is an eligible former-member account, a reset code has been sent to its verified email.",
      );
    } catch (failure) {
      setError(safeFailure(failure, false));
    } finally {
      setBusy(false);
    }
  }

  async function updatePassword() {
    if (busy || !challengeId) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await session.services.authentication.confirmFormerMemberPasswordReset({
        challenge_id: challengeId,
        code,
        new_password: password,
      });
      setChallengeId(null);
      setCode("");
      setPassword("");
      setConfirmation("");
      setNotice("Password updated. Sign in with your new password and authenticator.");
    } catch (failure) {
      setError(safeFailure(failure, true));
    } finally {
      setBusy(false);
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
            title={challengeId ? "Password was not updated" : "Reset code could not be sent"}
            tone="danger"
          />
        ) : null}
        {notice ? <InlineAlert message={notice} tone="info" /> : null}

        <ResetField
          autoCapitalize="none"
          autoComplete="email"
          editable={!busy && challengeId === null}
          keyboardType="email-address"
          label="Email address"
          maxLength={320}
          onChangeText={setEmail}
          placeholder="you@example.com"
          value={email}
        />
        {challengeId ? (
          <>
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
                setChallengeId(null);
                setCode("");
                setPassword("");
                setConfirmation("");
                setNotice(null);
                setError(null);
              }}
              tone="neutral"
              variant="outline"
            >
              Request another code
            </Button>
          </>
        ) : (
          <Button
            accessibilityLabel="Send former-member reset code"
            disabled={busy || !/^.{3,320}$/.test(email.trim()) || !email.includes("@")}
            fullWidth
            loading={busy}
            onPress={() => void requestCode()}
          >
            Send reset code
          </Button>
        )}
        <Button
          disabled={busy}
          fullWidth
          onPress={() => {
            setEmail("");
            setChallengeId(null);
            setCode("");
            setPassword("");
            setConfirmation("");
            setError(null);
            setNotice(null);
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
