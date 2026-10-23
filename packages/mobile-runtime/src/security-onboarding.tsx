import type {
  SecurityFactorSchema,
  SetupMFARequestSchema,
  SetupMFAResponseSchema,
} from "@undugu/contracts";
import { Passkey, type PasskeyCreateRequest } from "react-native-passkey";
import * as Clipboard from "expo-clipboard";
import * as Crypto from "expo-crypto";
import * as LocalAuthentication from "expo-local-authentication";
import * as Print from "expo-print";
import * as SecureStore from "expo-secure-store";
import * as Sharing from "expo-sharing";
import { useEffect, useMemo, useRef, useState } from "react";
import { Platform, Text, View } from "react-native";
import {
  MobileButton,
  MobileField,
  MobileHeading,
  MobileNotice,
  MobileScreen,
  useMobileTheme,
} from "./ui";
import { useMobileSession } from "./session";
import { biometricBindingKey } from "./services";

type FactorType = Extract<
  SetupMFARequestSchema["factor_type"],
  "totp" | "passkey" | "phone_sms_otp"
>;
type SetupStep = "factor" | "preferences" | "pin" | "recovery";

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function parsePasskeyCreateRequest(value: Record<string, unknown>): PasskeyCreateRequest {
  const rp = asRecord(value.rp);
  const user = asRecord(value.user);
  const params = value.pubKeyCredParams;
  if (
    typeof value.challenge !== "string" ||
    !rp ||
    typeof rp.id !== "string" ||
    typeof rp.name !== "string" ||
    !user ||
    typeof user.id !== "string" ||
    typeof user.name !== "string" ||
    typeof user.displayName !== "string" ||
    !Array.isArray(params)
  ) {
    throw new Error("The passkey registration challenge is invalid.");
  }
  const pubKeyCredParams = params.map((item) => {
    const parameter = asRecord(item);
    if (
      !parameter ||
      parameter.type !== "public-key" ||
      typeof parameter.alg !== "number"
    ) {
      throw new Error("The passkey registration challenge is invalid.");
    }
    return { alg: parameter.alg, type: "public-key" as const };
  });
  const request: PasskeyCreateRequest = {
    challenge: value.challenge,
    pubKeyCredParams,
    rp: { id: rp.id, name: rp.name },
    user: { displayName: user.displayName, id: user.id, name: user.name },
  };
  if (typeof value.timeout === "number") request.timeout = value.timeout;
  if (
    value.attestation === "none" ||
    value.attestation === "indirect" ||
    value.attestation === "direct" ||
    value.attestation === "enterprise"
  ) {
    request.attestation = value.attestation;
  }
  const selection = asRecord(value.authenticatorSelection);
  if (selection) {
    const authenticatorSelection: NonNullable<
      PasskeyCreateRequest["authenticatorSelection"]
    > = {};
    if (
      selection.authenticatorAttachment === "platform" ||
      selection.authenticatorAttachment === "cross-platform"
    ) {
      authenticatorSelection.authenticatorAttachment =
        selection.authenticatorAttachment;
    }
    if (typeof selection.requireResidentKey === "boolean") {
      authenticatorSelection.requireResidentKey =
        selection.requireResidentKey;
    }
    if (
      selection.residentKey === "discouraged" ||
      selection.residentKey === "preferred" ||
      selection.residentKey === "required"
    ) {
      authenticatorSelection.residentKey = selection.residentKey;
    }
    if (
      selection.userVerification === "discouraged" ||
      selection.userVerification === "preferred" ||
      selection.userVerification === "required"
    ) {
      authenticatorSelection.userVerification =
        selection.userVerification;
    }
    request.authenticatorSelection = authenticatorSelection;
  }
  return request;
}

function initialStep(factors: SecurityFactorSchema[], hasPin: boolean): SetupStep {
  if (factors.length === 0) return "factor";
  if (!factors.some((factor) => factor.is_primary_default)) {
    return "preferences";
  }
  return hasPin ? "recovery" : "pin";
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character] ?? character;
  });
}

function createCredentialPayload(
  result: Awaited<ReturnType<typeof Passkey.create>>,
): Record<string, unknown> {
  return {
    authenticatorAttachment: result.authenticatorAttachment,
    clientExtensionResults: result.clientExtensionResults,
    id: result.id,
    rawId: result.rawId,
    response: {
      attestationObject: result.response.attestationObject,
      clientDataJSON: result.response.clientDataJSON,
      publicKey: result.response.publicKey,
      publicKeyAlgorithm: result.response.publicKeyAlgorithm,
      transports: result.response.transports,
    },
    type: result.type ?? "public-key",
  };
}

export function MobileSecuritySetup() {
  const {
    completeSecurityOnboarding,
    error,
    generateRecoveryCodes,
    isBusy,
    saveMfaPreferences,
    setPersonalWalletPin,
    setupMfaFactor,
    state,
  } = useMobileSession();
  const theme = useMobileTheme();
  const status = state.kind === "security_setup" ? state.status : null;
  const verifiedFactors = status?.registered_factors?.filter(
    (factor) => factor.is_verified,
  ) ?? [];
  const [step, setStep] = useState<SetupStep>(() =>
    initialStep(verifiedFactors, status?.is_wallet_pin_setup ?? false),
  );
  const [factorType, setFactorType] = useState<FactorType>("totp");
  const [factorSetup, setFactorSetup] =
    useState<SetupMFAResponseSchema | null>(null);
  const [selectedFactorId, setSelectedFactorId] = useState<string | null>(
    verifiedFactors.find((factor) => factor.is_primary_default)?.factor_id ??
      verifiedFactors[0]?.factor_id ??
      null,
  );
  const [verificationCode, setVerificationCode] = useState("");
  const [localBiometricsEnabled, setLocalBiometricsEnabled] = useState(
    status?.local_biometrics_enabled ?? false,
  );
  const [pin, setPin] = useState("");
  const [pinConfirmation, setPinConfirmation] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [acknowledged, setAcknowledged] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [isCopied, setIsCopied] = useState(false);
  const recoveryGenerationStarted = useRef(false);

  const allowedFactors = useMemo(
    () => status?.allowed_factors ?? [],
    [status?.allowed_factors],
  );

  useEffect(() => {
    if (
      status &&
      recoveryCodes.length === 0 &&
      !recoveryGenerationStarted.current &&
      initialStep(
        (status.registered_factors ?? []).filter(
          (factor) => factor.is_verified,
        ),
        status.is_wallet_pin_setup,
      ) === "recovery"
    ) {
      recoveryGenerationStarted.current = true;
      setStep("recovery");
      void generateRecoveryCodes()
        .then((result) => setRecoveryCodes(result.codes))
        .catch(() => {
          recoveryGenerationStarted.current = false;
          setLocalError("Recovery codes could not be generated. Try again.");
        });
    }
  }, [generateRecoveryCodes, recoveryCodes.length, status]);

  if (!status) {
    return (
      <MobileScreen>
        <MobileHeading title="Security setup" />
        <MobileNotice
          message="Your authenticated security setup is not available. Return to the app entry screen and retry."
          tone="error"
        />
      </MobileScreen>
    );
  }

  const reportError = (requestError: unknown) => {
    setLocalError(
      requestError instanceof Error
        ? requestError.message
        : "The security request could not be completed. Try again.",
    );
  };

  async function beginFactorSetup(type: FactorType) {
    setLocalError(null);
    try {
      const initial = await setupMfaFactor({ factor_type: type });
      if (type === "passkey") {
        if (!Passkey.isSupported()) {
          throw new Error("Passkeys are not supported on this device.");
        }
        if (!initial.creation_options) {
          throw new Error("The passkey registration challenge was unavailable.");
        }
        const credential = await Passkey.create(
          parsePasskeyCreateRequest(initial.creation_options),
        );
        const verified = await setupMfaFactor({
          credential_json: createCredentialPayload(credential),
          factor_id: initial.factor_id,
          factor_type: "passkey",
        });
        if (verified.is_verified !== true) {
          throw new Error("The passkey could not be verified.");
        }
        setSelectedFactorId(verified.factor_id);
        setStep("preferences");
      } else {
        setFactorSetup(initial);
        setVerificationCode("");
      }
    } catch (requestError) {
      reportError(requestError);
    }
  }

  async function verifyFactor() {
    if (!factorSetup) return;
    setLocalError(null);
    try {
      const verified = await setupMfaFactor({
        factor_id: factorSetup.factor_id,
        factor_type: factorSetup.factor_type,
        verification_code: verificationCode.trim(),
      });
      if (verified.is_verified !== true) {
        throw new Error("The secondary factor has not been verified.");
      }
      setSelectedFactorId(verified.factor_id);
      setFactorSetup(null);
      setStep("preferences");
    } catch (requestError) {
      reportError(requestError);
    }
  }

  async function savePreferences() {
    if (!selectedFactorId) return;
    setLocalError(null);
    try {
      if (localBiometricsEnabled) {
        const available =
          Platform.OS !== "web" &&
          (await LocalAuthentication.hasHardwareAsync()) &&
          (await LocalAuthentication.isEnrolledAsync());
        if (!available) {
          throw new Error("Enroll device biometrics before enabling this option.");
        }
        const authentication = await LocalAuthentication.authenticateAsync({
          promptMessage: "Enable biometric app re-entry",
        });
        if (!authentication.success) {
          throw new Error("Biometric authentication was not completed.");
        }
        await SecureStore.setItemAsync(
          biometricBindingKey,
          Crypto.randomUUID(),
          {
            authenticationPrompt: "Unlock Undugu Vero with biometrics",
            requireAuthentication: true,
          },
        );
      } else {
        await SecureStore.deleteItemAsync(biometricBindingKey);
      }
      await saveMfaPreferences({
        factor_id: selectedFactorId,
        local_biometrics_enabled: localBiometricsEnabled,
      });
      setStep("pin");
    } catch (requestError) {
      reportError(requestError);
    }
  }

  async function savePin() {
    setLocalError(null);
    if (pin.length !== 6 || pin !== pinConfirmation) {
      setLocalError("Enter the same six-digit PIN in both fields.");
      return;
    }
    try {
      await setPersonalWalletPin({
        pin,
        pin_confirmation: pinConfirmation,
      });
      setPin("");
      setPinConfirmation("");
      setStep("recovery");
      recoveryGenerationStarted.current = true;
      const codes = await generateRecoveryCodes();
      setRecoveryCodes(codes.codes);
    } catch (requestError) {
      reportError(requestError);
    }
  }

  async function copyRecoveryCodes() {
    try {
      await Clipboard.setStringAsync(recoveryCodes.join("\n"));
      setIsCopied(true);
    } catch (requestError) {
      reportError(requestError);
    }
  }

  async function exportRecoveryCodes() {
    try {
      const codeList = recoveryCodes
        .map((code) => `<li>${escapeHtml(code)}</li>`)
        .join("");
      const { uri } = await Print.printToFileAsync({
        html: `<html><body><h1>Undugu Vero recovery codes</h1><p>Keep these codes private. Each code can be used once.</p><ol>${codeList}</ol></body></html>`,
      });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, {
          dialogTitle: "Save your Undugu Vero recovery codes",
          mimeType: "application/pdf",
          UTI: "com.adobe.pdf",
        });
      } else {
        await Print.printAsync({
          html: `<html><body><h1>Undugu Vero recovery codes</h1><ol>${codeList}</ol></body></html>`,
        });
      }
    } catch (requestError) {
      reportError(requestError);
    }
  }

  async function finishSetup() {
    setLocalError(null);
    try {
      await completeSecurityOnboarding();
    } catch (requestError) {
      reportError(requestError);
    }
  }

  const showError = localError ?? error;
  const titleByStep: Record<SetupStep, string> = {
    factor: "Set up sign-in security",
    preferences: "Choose your security preferences",
    pin: "Create a transaction PIN",
    recovery: "Save your recovery codes",
  };

  return (
    <MobileScreen>
      <MobileHeading
        subtitle={`Step ${["factor", "preferences", "pin", "recovery"].indexOf(step) + 1} of 4 · ${status.role.replaceAll("_", " ")}`}
        title={titleByStep[step]}
      />
      {showError ? <MobileNotice message={showError} tone="error" /> : null}

      {step === "factor" && !factorSetup ? (
        <>
          <MobileNotice message="Set up a verified second factor before accessing your workspace." />
          {allowedFactors.includes("totp") ? (
            <MobileButton
              label="Authenticator app"
              onPress={() => {
                setFactorType("totp");
                void beginFactorSetup("totp");
              }}
              variant={factorType === "totp" ? "primary" : "secondary"}
            />
          ) : null}
          {allowedFactors.includes("passkey") ? (
            <MobileButton
              label="Passkey"
              onPress={() => {
                setFactorType("passkey");
                void beginFactorSetup("passkey");
              }}
              variant={factorType === "passkey" ? "primary" : "secondary"}
            />
          ) : null}
          {allowedFactors.includes("phone_sms_otp") ? (
            <MobileButton
              label="SMS verification code"
              onPress={() => {
                setFactorType("phone_sms_otp");
                void beginFactorSetup("phone_sms_otp");
              }}
              variant={
                factorType === "phone_sms_otp" ? "primary" : "secondary"
              }
            />
          ) : null}
        </>
      ) : null}

      {step === "factor" && factorSetup ? (
        <>
          {factorSetup.secret ? (
            <MobileNotice
              message={`Add this secret to your authenticator app: ${factorSetup.secret}`}
            />
          ) : null}
          {factorSetup.otpauth_uri ? (
            <MobileNotice message={`Authenticator setup URI: ${factorSetup.otpauth_uri}`} />
          ) : null}
          {factorSetup.message ? (
            <MobileNotice message={factorSetup.message} />
          ) : null}
          <MobileField
            accessibilityHint="Enter the six-digit code from your authenticator app or SMS."
            keyboardType="number-pad"
            label="Verification code"
            maxLength={6}
            onChangeText={setVerificationCode}
            value={verificationCode}
          />
          <MobileButton
            disabled={verificationCode.trim().length < 6}
            label="Verify factor"
            loading={isBusy}
            onPress={() => void verifyFactor()}
          />
          <MobileButton
            label="Choose another factor"
            onPress={() => setFactorSetup(null)}
            variant="secondary"
          />
        </>
      ) : null}

      {step === "preferences" ? (
        <>
          <MobileNotice message="Use device biometrics only for local app re-entry. Server-side MFA remains required." />
          <View style={{ gap: 8 }}>
            <Text style={{ color: theme.colors.text, fontWeight: "600" }}>
              Default MFA factor
            </Text>
            {verifiedFactors.map((factor) => (
              <MobileButton
                key={factor.factor_id}
                label={factor.factor_type.replaceAll("_", " ")}
                onPress={() => setSelectedFactorId(factor.factor_id)}
                variant={
                  selectedFactorId === factor.factor_id
                    ? "primary"
                    : "secondary"
                }
              />
            ))}
          </View>
          <MobileButton
            label={
              localBiometricsEnabled
                ? "Disable biometric app re-entry"
                : "Enable biometric app re-entry"
            }
            onPress={() => setLocalBiometricsEnabled((enabled) => !enabled)}
            variant="secondary"
          />
          <MobileButton
            disabled={!selectedFactorId}
            label="Save and continue"
            loading={isBusy}
            onPress={() => void savePreferences()}
          />
        </>
      ) : null}

      {step === "pin" ? (
        <>
          <MobileNotice message="This is your individual personal transaction PIN. It is never stored on this device or shared with an administrator." />
          <MobileField
            accessibilityHint="Enter a six-digit numeric PIN."
            keyboardType="number-pad"
            label="Six-digit PIN"
            maxLength={6}
            onChangeText={setPin}
            secureTextEntry
            value={pin}
          />
          <MobileField
            accessibilityHint="Repeat the six-digit numeric PIN."
            keyboardType="number-pad"
            label="Confirm PIN"
            maxLength={6}
            onChangeText={setPinConfirmation}
            secureTextEntry
            value={pinConfirmation}
          />
          <MobileButton
            disabled={pin.length !== 6 || pinConfirmation.length !== 6}
            label="Save PIN"
            loading={isBusy}
            onPress={() => void savePin()}
          />
        </>
      ) : null}

      {step === "recovery" ? (
        <>
          <MobileNotice message="These eight one-time codes are shown only once. Generating another set invalidates the previous set." />
          {recoveryCodes.length ? (
            <View
              accessibilityLabel="Recovery codes"
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                gap: 10,
              }}
            >
              {recoveryCodes.map((code) => (
                <View
                  key={code}
                  style={{
                    backgroundColor: theme.colors.surfaceRaised,
                    borderColor: theme.colors.border,
                    borderRadius: theme.radii.control,
                    borderWidth: 1,
                    minWidth: "46%",
                    padding: 12,
                  }}
                >
                  <Text
                    selectable
                    style={{
                      color: theme.colors.text,
                      fontFamily: "monospace",
                      textAlign: "center",
                    }}
                  >
                    {code}
                  </Text>
                </View>
              ))}
            </View>
          ) : (
            <MobileButton
              label="Generate recovery codes"
              loading={isBusy}
              onPress={() => {
                recoveryGenerationStarted.current = true;
                void generateRecoveryCodes()
                  .then((result) => setRecoveryCodes(result.codes))
                  .catch((requestError) => {
                    recoveryGenerationStarted.current = false;
                    reportError(requestError);
                  });
              }}
            />
          )}
          {recoveryCodes.length ? (
            <>
              <MobileButton
                label={isCopied ? "Copied recovery codes" : "Copy recovery codes"}
                onPress={() => void copyRecoveryCodes()}
                variant="secondary"
              />
              <MobileButton
                label="Save recovery codes as PDF"
                onPress={() => void exportRecoveryCodes()}
                variant="secondary"
              />
              <MobileButton
                label={acknowledged ? "Recovery codes saved" : "I saved these codes"}
                onPress={() => setAcknowledged((value) => !value)}
                variant={acknowledged ? "primary" : "secondary"}
              />
              <MobileButton
                disabled={!acknowledged}
                label="Complete security setup"
                loading={isBusy}
                onPress={() => void finishSetup()}
              />
            </>
          ) : null}
        </>
      ) : null}
    </MobileScreen>
  );
}
