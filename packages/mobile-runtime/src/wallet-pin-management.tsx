import type {
  WalletPINChangeSchema,
  WalletPINResetRequestSchema,
} from "@undugu/contracts";
import * as Notifications from "expo-notifications";
import { useEffect, useState } from "react";
import { Platform, Text } from "react-native";
import { useMobileSession } from "./session";
import {
  MobileButton,
  MobileField,
  MobileHeading,
  MobileNotice,
  MobileScreen,
  useMobileTheme,
} from "./ui";

type PinFlow = "change" | "reset";
type PinPhase = "verification" | "set_pin";

function isSixDigitPin(value: string) {
  return /^[0-9]{6}$/.test(value);
}

function isValidCurrentPin(value: string) {
  return isSixDigitPin(value);
}

export function MobileWalletPinManagement({
  onDone,
}: {
  onDone: () => void;
}) {
  const {
    changePersonalWalletPin,
    confirmWalletPinReset,
    createNumberMatchingChallenge,
    error,
    getNumberMatchingChallengeStatus,
    grantStepUpAfterPush,
    isBusy,
    registerTrustedPushDevice,
    requestWalletPinReset,
    verifyStepUp,
  } = useMobileSession();
  const theme = useMobileTheme();
  const [flow, setFlow] = useState<PinFlow | null>(null);
  const [phase, setPhase] = useState<PinPhase>("verification");
  const [password, setPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [currentPin, setCurrentPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [pinConfirmation, setPinConfirmation] = useState("");
  const [stepUpToken, setStepUpToken] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [pushChallenge, setPushChallenge] = useState<{
    challengeId: string;
    number: string;
  } | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [pushRegistered, setPushRegistered] = useState(false);
  const [pushRegistrationBusy, setPushRegistrationBusy] = useState(false);
  const [complete, setComplete] = useState(false);

  const hasRecoveryCode = recoveryCode.trim().length > 0;
  const hasPasswordAndFactor =
    password.length > 0 &&
    (totpCode.length === 6 || hasRecoveryCode);
  const verificationIsValid =
    flow === "reset"
      ? hasRecoveryCode || (password.length > 0 && totpCode.length === 6)
      : hasPasswordAndFactor;
  const pinIsValid =
    isSixDigitPin(newPin) &&
    pinConfirmation === newPin &&
    (flow === "reset" || isValidCurrentPin(currentPin));

  function startFlow(nextFlow: PinFlow) {
    setFlow(nextFlow);
    setPhase("verification");
    setLocalError(null);
    setPassword("");
    setTotpCode("");
    setRecoveryCode("");
    setCurrentPin("");
    setNewPin("");
    setPinConfirmation("");
    setStepUpToken("");
    setResetToken("");
  }

  function cancelFlow() {
    setFlow(null);
    setPhase("verification");
    setPassword("");
    setTotpCode("");
    setRecoveryCode("");
    setCurrentPin("");
    setNewPin("");
    setPinConfirmation("");
    setStepUpToken("");
    setResetToken("");
    setPushChallenge(null);
    setLocalError(null);
  }

  useEffect(() => {
    const challengeId = pushChallenge?.challengeId;
    if (typeof challengeId !== "string" || flow !== "change") return;
    const activeChallengeId = challengeId;
    let cancelled = false;
    let pollTimer: ReturnType<typeof setTimeout> | undefined;

    async function pollChallenge() {
      try {
        const status = await getNumberMatchingChallengeStatus(
          activeChallengeId,
        );
        if (cancelled) return;
        if (status.status === "approved") {
          const grant = await grantStepUpAfterPush({
            challenge_id: activeChallengeId,
            scope: "wallet.pin.change",
          });
          if (!cancelled) {
            setStepUpToken(grant.step_up_token);
            setPassword("");
            setTotpCode("");
            setRecoveryCode("");
            setPhase("set_pin");
            setPushChallenge(null);
          }
          return;
        }
        if (status.status === "denied" || status.status === "expired") {
          setLocalError(
            status.status === "denied"
              ? "The trusted device denied this request."
              : "The push approval request expired. Try again.",
          );
          setPushChallenge(null);
          return;
        }
        pollTimer = setTimeout(() => void pollChallenge(), 2000);
      } catch (requestError) {
        if (cancelled) return;
        setLocalError(
          requestError instanceof Error
            ? requestError.message
            : "The push approval status could not be checked.",
        );
        setPushChallenge(null);
      }
    }

    void pollChallenge();
    return () => {
      cancelled = true;
      if (pollTimer) clearTimeout(pollTimer);
    };
  }, [
    flow,
    getNumberMatchingChallengeStatus,
    grantStepUpAfterPush,
    pushChallenge,
  ]);

  async function enablePushApprovals() {
    setLocalError(null);
    setPushRegistrationBusy(true);
    try {
      if (Platform.OS !== "ios" && Platform.OS !== "android") {
        throw new Error("Trusted push approvals require an iOS or Android device.");
      }
      const projectId = process.env.EXPO_PUBLIC_EAS_PROJECT_ID?.trim();
      if (!projectId) {
        throw new Error(
          "Push approvals are not configured for this app. Contact support.",
        );
      }
      let permission = await Notifications.getPermissionsAsync();
      if (!permission.granted) {
        permission = await Notifications.requestPermissionsAsync();
      }
      if (!permission.granted) {
        throw new Error(
          "Allow notifications in device settings to enable push approvals.",
        );
      }
      const token = await Notifications.getExpoPushTokenAsync({ projectId });
      await registerTrustedPushDevice({
        platform: Platform.OS,
        push_token: token.data,
      });
      setPushRegistered(true);
    } catch (registrationError) {
      setLocalError(
        registrationError instanceof Error
          ? registrationError.message
          : "This device could not be registered for push approvals.",
      );
    } finally {
      setPushRegistrationBusy(false);
    }
  }

  async function requestPushApproval() {
    setLocalError(null);
    try {
      const challenge = await createNumberMatchingChallenge({
        operation: "wallet.pin.change",
      });
      setPushChallenge({
        challengeId: challenge.challenge_id,
        number: challenge.number,
      });
    } catch (requestError) {
      setLocalError(
        requestError instanceof Error
          ? requestError.message
          : "A trusted-device approval could not be started.",
      );
    }
  }

  async function verifyIdentity() {
    if (!flow) return;
    setLocalError(null);
    try {
      if (flow === "change") {
        const grant = await verifyStepUp({
          password,
          recovery_code: hasRecoveryCode ? recoveryCode.trim() : null,
          scope: "wallet.pin.change",
          totp_code: hasRecoveryCode ? null : totpCode,
        });
        setStepUpToken(grant.step_up_token);
      } else {
        const payload: WalletPINResetRequestSchema = hasRecoveryCode
          ? { recovery_code: recoveryCode.trim() }
          : { password, totp_code: totpCode };
        const grant = await requestWalletPinReset(payload);
        setResetToken(grant.reset_token);
      }
      setPassword("");
      setTotpCode("");
      setRecoveryCode("");
      setPhase("set_pin");
    } catch (requestError) {
      setLocalError(
        requestError instanceof Error
          ? requestError.message
          : "Identity verification failed. Review the details and try again.",
      );
    }
  }

  async function savePin() {
    if (!flow) return;
    setLocalError(null);
    try {
      if (flow === "change") {
        const payload: WalletPINChangeSchema = {
          current_pin: currentPin,
          pin: newPin,
          pin_confirmation: pinConfirmation,
        };
        await changePersonalWalletPin(payload, stepUpToken);
      } else {
        await confirmWalletPinReset({
          pin: newPin,
          pin_confirmation: pinConfirmation,
          reset_token: resetToken,
        });
      }
      setCurrentPin("");
      setNewPin("");
      setPinConfirmation("");
      setStepUpToken("");
      setResetToken("");
      setComplete(true);
    } catch (requestError) {
      setLocalError(
        requestError instanceof Error
          ? requestError.message
          : "The transaction PIN could not be updated. Try again.",
      );
    }
  }

  const notice = localError ?? error;
  if (complete) {
    return (
      <MobileScreen>
        <MobileHeading
          subtitle="Your transaction PIN has been updated."
          title="PIN updated"
        />
        <MobileNotice message="The new PIN is ready to use." tone="success" />
        <MobileButton label="Done" onPress={onDone} />
      </MobileScreen>
    );
  }

  if (!flow) {
    return (
      <MobileScreen>
        <MobileHeading
          subtitle="Your six-digit transaction PIN belongs to you and authorizes your financial actions."
          title="Transaction PIN"
        />
        {notice ? <MobileNotice message={notice} tone="error" /> : null}
        <MobileButton
          label="Change transaction PIN"
          onPress={() => startFlow("change")}
        />
        <MobileButton
          label="Reset forgotten PIN"
          onPress={() => startFlow("reset")}
          variant="secondary"
        />
        <MobileButton
          disabled={
            (Platform.OS !== "ios" && Platform.OS !== "android") ||
            pushRegistered
          }
          label={
            pushRegistered
              ? "Push approvals enabled on this device"
              : "Enable trusted-device push approvals"
          }
          loading={pushRegistrationBusy}
          onPress={() => void enablePushApprovals()}
          variant="secondary"
        />
        {pushRegistered ? (
          <MobileNotice
            message="This device can approve requests initiated on another trusted device."
            tone="success"
          />
        ) : null}
        <MobileButton
          label="Done"
          onPress={onDone}
          variant="secondary"
        />
      </MobileScreen>
    );
  }

  if (phase === "verification") {
    return (
      <MobileScreen>
        <MobileHeading
          subtitle={
            flow === "change"
              ? "Verify with your password and authenticator code, or your password and a recovery code."
              : "Use your authenticator code with your password, or a single-use recovery code."
          }
          title={flow === "change" ? "Verify to change PIN" : "Verify to reset PIN"}
        />
        {notice ? <MobileNotice message={notice} tone="error" /> : null}
        {pushChallenge ? (
          <>
            <MobileNotice
              message={`Open Undugu Vero on your other trusted device and choose ${pushChallenge.number}.`}
              tone="info"
            />
            <MobileButton
              label="Stop waiting"
              onPress={() => setPushChallenge(null)}
              variant="secondary"
          />
        </>
      ) : (
        <>
          {flow === "change" || !hasRecoveryCode ? (
            <>
              <MobileField
                autoComplete="current-password"
                label="Account password"
                onChangeText={setPassword}
                secureTextEntry
                textContentType="password"
                value={password}
              />
              {!hasRecoveryCode ? (
                <MobileField
                  accessibilityHint="Enter the six-digit code from your authenticator app."
                  keyboardType="number-pad"
                  label="Authenticator code"
                  maxLength={6}
                  onChangeText={setTotpCode}
                  value={totpCode}
                />
              ) : null}
            </>
          ) : null}
          {flow === "reset" || !totpCode ? (
            <MobileField
              accessibilityHint="Recovery codes can only be used once."
              autoCapitalize="characters"
              label="Recovery code"
              onChangeText={(value) => {
                setRecoveryCode(value);
                if (value) setTotpCode("");
              }}
              value={recoveryCode}
            />
          ) : null}
          {flow === "reset" && hasRecoveryCode ? null : (
            <Text style={{ color: theme.colors.muted, fontSize: 14 }}>
              Recovery codes are single-use. Use one only if you cannot
              access your authenticator.
            </Text>
          )}
          <MobileButton
            disabled={!verificationIsValid}
            label="Verify identity"
            loading={isBusy}
            onPress={() => void verifyIdentity()}
          />
          {flow === "change" ? (
            <MobileButton
              label="Approve on another trusted device"
              loading={isBusy}
              onPress={() => void requestPushApproval()}
              variant="secondary"
            />
          ) : null}
        </>
      )}
      {!pushChallenge ? (
        <MobileButton
          label="Cancel"
          onPress={cancelFlow}
          variant="secondary"
        />
      ) : null}
    </MobileScreen>
    );
  }

  return (
    <MobileScreen>
      <MobileHeading
        subtitle={
          flow === "change"
            ? "Enter your current PIN and choose a new six-digit PIN."
            : "Choose a new six-digit PIN. This reset grant expires in five minutes."
        }
        title={flow === "change" ? "Change transaction PIN" : "Set new PIN"}
      />
      {notice ? <MobileNotice message={notice} tone="error" /> : null}
      {flow === "change" ? (
        <MobileField
          accessibilityHint="Enter your current transaction PIN."
          keyboardType="number-pad"
          label="Current PIN"
          maxLength={6}
          onChangeText={setCurrentPin}
          secureTextEntry
          value={currentPin}
        />
      ) : null}
      <MobileField
        accessibilityHint="Enter exactly six digits."
        keyboardType="number-pad"
        label="New six-digit PIN"
        maxLength={6}
        onChangeText={setNewPin}
        secureTextEntry
        value={newPin}
      />
      <MobileField
        accessibilityHint="Re-enter the new transaction PIN."
        keyboardType="number-pad"
        label="Confirm new PIN"
        maxLength={6}
        onChangeText={setPinConfirmation}
        secureTextEntry
        value={pinConfirmation}
      />
      {pinConfirmation ? (
        <Text
          accessibilityLiveRegion="polite"
          style={{ color: theme.colors.muted, fontSize: 14 }}
        >
          {pinConfirmation === newPin
            ? "PINs match."
            : "PINs do not match."}
        </Text>
      ) : null}
      <MobileButton
        disabled={!pinIsValid}
        label="Save transaction PIN"
        loading={isBusy}
        onPress={() => void savePin()}
      />
      <MobileButton
        label="Cancel"
        onPress={cancelFlow}
        variant="secondary"
      />
    </MobileScreen>
  );
}
