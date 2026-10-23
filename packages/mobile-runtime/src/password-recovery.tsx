import type {
  ResetPasswordSchema,
} from "@undugu/contracts";
import { useEffect, useState } from "react";
import { Linking, Text } from "react-native";
import { useMobileSession } from "./session";
import {
  MobileButton,
  MobileField,
  MobileHeading,
  MobileNotice,
  MobileScreen,
  useMobileTheme,
} from "./ui";

const resetRequestedMessage =
  "If an account with that email exists, a password reset link has been sent.";
const resetCompleteMessage = "Your password has been reset successfully.";

export function MobilePasswordRecovery({
  onBackToLogin,
  token,
}: {
  onBackToLogin: () => void;
  token: string;
}) {
  const { error, isBusy, requestPasswordReset, resetPassword } =
    useMobileSession();
  const theme = useMobileTheme();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [resetToken, setResetToken] = useState(token);
  const [localError, setLocalError] = useState<string | null>(null);
  const [requestSent, setRequestSent] = useState(false);
  const [resetComplete, setResetComplete] = useState(false);

  const normalizedEmail = email.trim();
  const emailIsValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail);
  const passwordIsLongEnough = password.length >= 12;
  const passwordsMatch =
    passwordConfirmation.length > 0 &&
    password === passwordConfirmation;

  useEffect(() => {
    setResetToken(token);
    if (token) {
      return;
    }

    function readFragmentToken(url: string) {
      const separator = url.indexOf("#");
      if (separator < 0) {
        return;
      }
      const linkedToken = new URLSearchParams(
        url.slice(separator + 1),
      ).get("token");
      if (linkedToken) {
        setResetToken(linkedToken);
      }
    }

    void Linking.getInitialURL().then((url) => {
      if (url) {
        readFragmentToken(url);
      }
    });
    const subscription = Linking.addEventListener("url", ({ url }) => {
      readFragmentToken(url);
    });
    return () => subscription.remove();
  }, [token]);

  async function submitResetRequest() {
    setLocalError(null);
    try {
      await requestPasswordReset({ email: normalizedEmail });
      setRequestSent(true);
    } catch (requestError) {
      setLocalError(
        requestError instanceof Error
          ? requestError.message
          : "The reset request could not be sent. Try again.",
      );
    }
  }

  async function submitNewPassword() {
    setLocalError(null);
    const payload: ResetPasswordSchema = {
      confirm_password: passwordConfirmation,
      new_password: password,
      token: resetToken,
    };
    try {
      await resetPassword(payload);
      setPassword("");
      setPasswordConfirmation("");
      setResetComplete(true);
    } catch (requestError) {
      setLocalError(
        requestError instanceof Error
          ? requestError.message
          : "The password could not be reset. Request a new link and try again.",
      );
    }
  }

  const notices = localError ?? error;
  if (resetComplete) {
    return (
      <MobileScreen>
        <MobileHeading
          subtitle="You can now sign in with your new password."
          title="Password updated"
        />
        <MobileNotice message={resetCompleteMessage} tone="success" />
        <MobileButton label="Return to sign in" onPress={onBackToLogin} />
      </MobileScreen>
    );
  }

  if (requestSent) {
    return (
      <MobileScreen>
        <MobileHeading
          subtitle="Check your inbox and open the secure reset link in this app."
          title="Check your email"
        />
        <MobileNotice message={resetRequestedMessage} tone="success" />
        <MobileButton
          label="Return to sign in"
          onPress={onBackToLogin}
          variant="secondary"
        />
      </MobileScreen>
    );
  }

  return (
    <MobileScreen>
      <MobileHeading
        subtitle={
          resetToken
            ? "Choose a new password for your account."
            : "Enter your account email to receive a secure reset link."
        }
        title={resetToken ? "Reset password" : "Forgot password"}
      />
      {notices ? <MobileNotice message={notices} tone="error" /> : null}
      {resetToken ? (
        <>
          <MobileField
            autoComplete="new-password"
            label="New password"
            onChangeText={setPassword}
            secureTextEntry
            textContentType="newPassword"
            value={password}
          />
          <Text
            accessibilityLiveRegion="polite"
            style={{ color: theme.colors.muted, fontSize: 14 }}
          >
            {passwordIsLongEnough
              ? "Password length requirement met."
              : "Use at least 12 characters."}
          </Text>
          <MobileField
            autoComplete="new-password"
            label="Confirm new password"
            onChangeText={setPasswordConfirmation}
            secureTextEntry
            textContentType="newPassword"
            value={passwordConfirmation}
          />
          {passwordConfirmation ? (
            <Text
              accessibilityLiveRegion="polite"
              style={{ color: theme.colors.muted, fontSize: 14 }}
            >
              {passwordsMatch
                ? "Passwords match."
                : "Passwords do not match."}
            </Text>
          ) : null}
          <MobileButton
            disabled={!passwordIsLongEnough || !passwordsMatch}
            label="Reset password"
            loading={isBusy}
            onPress={() => void submitNewPassword()}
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
          <MobileButton
            disabled={!emailIsValid}
            label="Send reset link"
            loading={isBusy}
            onPress={() => void submitResetRequest()}
          />
        </>
      )}
      <MobileButton
        label="Back to sign in"
        onPress={onBackToLogin}
        variant="secondary"
      />
    </MobileScreen>
  );
}
