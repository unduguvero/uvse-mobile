import {
  MobileButton,
  MobileField,
  MobileHeading,
  MobileNotice,
  MobileScreen,
  useMobileSession,
  useMobileTheme,
} from "@undugu/mobile-runtime";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, Text } from "react-native";

export default function ClientLoginScreen() {
  const { error, isBusy, login, refresh, state, verify } = useMobileSession();
  const theme = useMobileTheme();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (state.kind === "client" || state.kind === "onboarding") {
      router.replace("/");
    }
  }, [state.kind]);

  async function submitCredentials() {
    setLocalError(null);
    try {
      await login(email, password);
      router.replace("/");
    } catch (requestError) {
      setLocalError(
        requestError instanceof Error
          ? requestError.message
          : "Unable to sign in. Check your connection and retry.",
      );
    }
  }

  async function submitCode() {
    setLocalError(null);
    try {
      await verify(code);
      router.replace("/");
    } catch (requestError) {
      setLocalError(
        requestError instanceof Error
          ? requestError.message
          : "The code could not be verified. Try again.",
      );
    }
  }

  const isChallenge =
    state.kind === "challenge" && state.audience === "client";
  return (
    <MobileScreen>
      <MobileHeading
        subtitle={
          isChallenge
            ? state.flow.message
            : "Sign in to your personal Member account."
        }
        title={isChallenge ? "Verify sign in" : "Undugu Client"}
      />
      {error || localError ? (
        <MobileNotice message={localError ?? error ?? ""} tone="error" />
      ) : null}
      {error && state.kind === "signed_out" ? (
        <MobileButton
          label="Retry session restoration"
          loading={isBusy}
          onPress={() => void refresh()}
          variant="secondary"
        />
      ) : null}
      {isChallenge ? (
        <>
          <MobileField
            accessibilityHint="Enter the six digit verification code."
            keyboardType="number-pad"
            label="Verification code"
            maxLength={6}
            onChangeText={setCode}
            value={code}
          />
          <MobileButton
            disabled={code.trim().length !== 6}
            label="Verify and continue"
            loading={isBusy}
            onPress={() => void submitCode()}
          />
        </>
      ) : (
        <>
          <MobileField
            autoComplete="email"
            keyboardType="email-address"
            label="Email address"
            onChangeText={setEmail}
            placeholder="name@example.com"
            textContentType="emailAddress"
            value={email}
          />
          <MobileField
            autoComplete="current-password"
            label="Password"
            onChangeText={setPassword}
            secureTextEntry
            textContentType="password"
            value={password}
          />
          <MobileButton
            disabled={!email.trim() || !password}
            label="Sign in"
            loading={isBusy}
            onPress={() => void submitCredentials()}
          />
          <Pressable
            accessibilityRole="link"
            onPress={() => router.push("/join")}
            style={{ minHeight: 48, justifyContent: "center" }}
          >
            <Text
              style={{ color: theme.colors.primary, textAlign: "center" }}
            >
              Continue from a Member invitation
            </Text>
          </Pressable>
        </>
      )}
    </MobileScreen>
  );
}
