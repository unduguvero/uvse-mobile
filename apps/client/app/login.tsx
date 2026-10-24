import { MobileBrand, MobileButton, MobileCodeField, MobileField, MobileHeading, MobileNotice, MobileScreen, useMobileTheme } from "@undugu/ui-kit";
import { useMobileSession } from "@undugu/mobile-runtime";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, Text } from "react-native";

export default function ClientLoginScreen() {
  const { error, isBusy, login, refresh, state, verify } = useMobileSession();
  const theme = useMobileTheme();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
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
      <MobileBrand audience="client" />
      <MobileHeading
        subtitle={
          isChallenge
            ? state.flow.message
            : "Sign in to your personal Member account."
        }
        title={isChallenge ? "Enter Security Code" : "Sign in"}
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
          <MobileCodeField
            onChangeText={setCode}
            testID="client-login-code"
            value={code}
          />
          <MobileButton
            disabled={code.trim().length !== 6}
            label="Verify and continue"
            loading={isBusy}
            onPress={() => void submitCode()}
            testID="client-login-verify"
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
            testID="client-login-email"
            textContentType="emailAddress"
            value={email}
          />
          <MobileField
            autoComplete="current-password"
            label="Password"
            onChangeText={setPassword}
            secureTextEntry={!showPassword}
            testID="client-login-password"
            textContentType="password"
            value={password}
          />
          <Pressable
            accessibilityLabel={showPassword ? "Hide password" : "Show password"}
            accessibilityRole="button"
            accessibilityState={{ selected: showPassword }}
            onPress={() => setShowPassword((visible) => !visible)}
            style={{ minHeight: 48, justifyContent: "center" }}
          >
            <Text style={{ color: theme.colors.primary, textAlign: "center" }}>
              {showPassword ? "Hide password" : "Show password"}
            </Text>
          </Pressable>
          <MobileButton
            disabled={!email.trim() || !password}
            label="Sign in"
            loading={isBusy}
            onPress={() => void submitCredentials()}
            testID="client-login-submit"
          />
          <Pressable
            accessibilityRole="link"
            onPress={() => router.push("./password-reset")}
            style={{ minHeight: 48, justifyContent: "center" }}
          >
            <Text style={{ color: theme.colors.primary, textAlign: "center" }}>
              Forgot password?
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="link"
            onPress={() => router.push("/join")}
            style={{ minHeight: 48, justifyContent: "center" }}
          >
            <Text
              style={{ color: theme.colors.primary, textAlign: "center" }}
            >
              Join
            </Text>
          </Pressable>
        </>
      )}
    </MobileScreen>
  );
}
