import { useEffect, useRef, useState } from "react";
import { AppState, Pressable, ScrollView, View } from "react-native";
import { ShieldCheck } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert } from "@uvse/nativekit/components/feedback";
import { OTPInput } from "@uvse/nativekit/components/inputs";
import { Card, NKText, Surface } from "@uvse/nativekit/components/layouts";
import { Accordion } from "@uvse/nativekit/components/people";
import { copySecurityMaterial, downloadRecoveryCodes } from "./security-material";
import { pickPrivateDocument } from "./private-document";
import { useMobileSession } from "./session";
import {
  OnboardingBrandBar,
  OnboardingField,
  OnboardingNote,
  OnboardingSectionLabel,
} from "./onboarding-chrome";
import {
  clearFactorRecoveryEmail,
  getFactorRecoveryEmail,
} from "./factor-recovery-draft";

type Stage =
  | "request"
  | "email"
  | "photo_id"
  | "review"
  | "reset_proof"
  | "totp"
  | "codes"
  | "done";

export function MobileFactorRecoveryScreen({
  onBack,
}: {
  onBack: () => void;
}) {
  const session = useMobileSession();
  const insets = useSafeAreaInsets();
  const [stage, setStage] = useState<Stage>("request");
  const [email] = useState(() => getFactorRecoveryEmail() ?? "");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [code, setCode] = useState("");
  const [resetProof, setResetProof] = useState("");
  const [requestToken, setRequestToken] = useState<string | null>(null);
  const [uploadToken, setUploadToken] = useState<string | null>(null);
  const [enrollmentToken, setEnrollmentToken] = useState<string | null>(null);
  const [enrollmentSecret, setEnrollmentSecret] = useState<string | null>(null);
  const [bundleId, setBundleId] = useState<string | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [recoveryExpanded, setRecoveryExpanded] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(false);
  const operation = useRef(0);

  useEffect(() => {
    mounted.current = true;
    clearFactorRecoveryEmail();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") {
        operation.current++;
        setPassword("");
        setShowPassword(false);
        setCode("");
        setResetProof("");
        setEnrollmentSecret(null);
        setCodes(null);
        setBusy(false);
      }
    });
    return () => {
      mounted.current = false;
      operation.current++;
      subscription.remove();
      setPassword("");
      setShowPassword(false);
      setCode("");
      setResetProof("");
      setEnrollmentSecret(null);
      setCodes(null);
    };
  }, []);

  async function run(command: (isCurrent: () => boolean) => Promise<void>) {
    if (busy) return;
    const ticket = ++operation.current;
    const isCurrent = () => mounted.current && operation.current === ticket;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await command(isCurrent);
    } catch (failure) {
      if (isCurrent())
        setError(
          failure instanceof Error
            ? failure.message
            : "Recovery could not continue. Please retry.",
        );
    } finally {
      if (isCurrent()) setBusy(false);
    }
  }

  async function start() {
    await run(async (isCurrent) => {
      const result = await session.authentication.startFactorRecovery({
        email: email.trim(),
        password,
        audience: session.audience,
      });
      if (!isCurrent()) return;
      setRequestToken(result.request_token);
      setPassword("");
      setStage("email");
      setNotice(
        "If the account is eligible, a verification code has been sent to its verified email.",
      );
    });
  }

  async function verifyEmail() {
    if (!requestToken) return;
    await run(async (isCurrent) => {
      const result = await session.authentication.verifyFactorRecoveryEmail({
        request_token: requestToken,
        code,
      });
      if (!isCurrent()) return;
      setUploadToken(result.upload_token);
      setCode("");
      setStage("photo_id");
    });
  }

  async function submitPhotoId() {
    if (!uploadToken) return;
    await run(async (isCurrent) => {
      const image = await pickPrivateDocument();
      if (!image || !isCurrent()) return;
      await session.authentication.submitFactorRecoveryEvidence(
        uploadToken,
        image,
      );
      if (!isCurrent()) return;
      setUploadToken(null);
      setRequestToken(null);
      setStage("review");
      setNotice(
        "Your photo ID was submitted for independent manual review. This request cannot sign you in.",
      );
    });
  }

  async function beginReplacement() {
    await run(async (isCurrent) => {
      const result = await session.authentication.beginFactorRecoveryEnrollment(
        { reset_proof: resetProof.trim() },
      );
      if (!isCurrent()) return;
      setEnrollmentToken(result.enrollment_token);
      setEnrollmentSecret(result.secret);
      setResetProof("");
      setStage("totp");
    });
  }

  async function verifyReplacement() {
    if (!enrollmentToken) return;
    await run(async (isCurrent) => {
      const result =
        await session.authentication.verifyFactorRecoveryEnrollment({
          enrollment_token: enrollmentToken,
          code,
        });
      if (!isCurrent()) return;
      setBundleId(result.bundle_id);
      setCodes(result.recovery_codes);
      setCode("");
      setEnrollmentSecret(null);
      setStage("codes");
    });
  }

  async function acknowledgeCodes() {
    if (!enrollmentToken || !bundleId || !codes) return;
    await run(async (isCurrent) => {
      await session.authentication.acknowledgeFactorRecoveryEnrollment({
        enrollment_token: enrollmentToken,
        bundle_id: bundleId,
      });
      if (!isCurrent()) return;
      setCodes(null);
      setEnrollmentToken(null);
      setBundleId(null);
      setStage("done");
    });
  }

  async function copy(value: string, success: string) {
    await run(async (isCurrent) => {
      if (await copySecurityMaterial(value, isCurrent) && isCurrent())
        setNotice(success);
    });
  }

  const title =
    stage === "totp"
      ? "Set up a new authenticator"
      : stage === "codes"
        ? "Save recovery codes"
        : "Recover account security";

  return (
    <Surface level="canvas" style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          gap: 16,
          paddingHorizontal: 14,
          paddingTop: 8 + insets.top,
          paddingBottom: 20 + insets.bottom,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <OnboardingBrandBar audience={session.audience} />
        <OnboardingSectionLabel icon={ShieldCheck}>ACCOUNT PROTECTION</OnboardingSectionLabel>
        <View style={{ gap: 8 }}>
          <NKText
            accessibilityRole="header"
            style={{ fontSize: 25, lineHeight: 30, letterSpacing: -0.55 }}
            variant="title"
          >
            {title}
          </NKText>
          <NKText style={{ fontSize: 12, lineHeight: 18 }} tone="muted">
            Photo ID is reviewed by an authorized Admin. Recovery does not
            create a business session.
          </NKText>
        </View>
        {error ? <InlineAlert message={error} tone="danger" /> : null}
        {notice ? <OnboardingNote>{notice}</OnboardingNote> : null}

        {stage === "request" ? (
          <>
            <OnboardingNote>
              {email
                ? "The verification code will be sent to the verified address you entered during sign-in."
                : "Return to sign-in and enter your account email before starting authenticator recovery."}
            </OnboardingNote>
            <OnboardingField
              autoCapitalize="none"
              autoComplete="current-password"
              autoCorrect={false}
              label="Password"
              placeholder="Enter your password"
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
              value={password}
              editable={!busy}
              trailing={
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={showPassword ? "Hide password" : "Show password"}
                  accessibilityState={{ expanded: showPassword }}
                  hitSlop={12}
                  onPress={() => setShowPassword((value) => !value)}
                  style={{
                    minHeight: 32,
                    minWidth: 32,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <NKText variant="label" tone="info" style={{ fontSize: 10, lineHeight: 14 }}>
                    {showPassword ? "Hide" : "Show"}
                  </NKText>
                </Pressable>
              }
            />
            <Button
              disabled={busy || !email.includes("@") || password.length === 0}
              loading={busy}
              fullWidth
              onPress={() => void start()}
            >
              Continue
            </Button>
          </>
        ) : null}

        {stage === "email" ? (
          <>
            <OTPInput
              disabled={busy}
              label="Email verification code"
              length={6}
              onChange={setCode}
              value={code}
            />
            <Button
              disabled={busy || !/^\d{6}$/.test(code)}
              loading={busy}
              fullWidth
              onPress={() => void verifyEmail()}
            >
              Verify email
            </Button>
          </>
        ) : null}

        {stage === "photo_id" ? (
          <>
            <Card padding="md" variant="outlined">
              <NKText>
                Choose a clear photo of your government ID. The upload is
                encrypted and visible only to an authorized reviewer.
              </NKText>
            </Card>
            <Button
              loading={busy}
              disabled={busy}
              fullWidth
              onPress={() => void submitPhotoId()}
            >
              Choose photo ID
            </Button>
          </>
        ) : null}

        {stage === "review" ? (
          <>
            <Card padding="md" variant="outlined">
              <NKText>
                Your case is waiting for an independent review. We will send a
                one-time setup proof to your verified email if approved.
              </NKText>
            </Card>
            <Button
              variant="secondary"
              fullWidth
              onPress={() => {
                setNotice(null);
                setStage("reset_proof");
              }}
            >
              I received a recovery proof
            </Button>
          </>
        ) : null}

        {stage === "reset_proof" ? (
          <>
            <OnboardingField
              autoCapitalize="none"
              autoCorrect={false}
              label="One-time recovery proof"
              placeholder="Paste your recovery proof"
              onChangeText={setResetProof}
              value={resetProof}
              editable={!busy}
            />
            <Button
              disabled={busy || resetProof.length < 43}
              loading={busy}
              fullWidth
              onPress={() => void beginReplacement()}
            >
              Continue recovery
            </Button>
          </>
        ) : null}

        {stage === "totp" ? (
          <>
            <Card padding="md" variant="outlined">
              <View style={{ gap: 12 }}>
                <NKText variant="heading">Authenticator setup key</NKText>
                <NKText variant="mono">
                  {enrollmentSecret ??
                    "The setup key is no longer shown. Restart recovery to continue."}
                </NKText>
                {enrollmentSecret ? (
                  <Button
                    variant="secondary"
                    fullWidth
                    onPress={() =>
                      void copy(enrollmentSecret, "Setup key copied securely.")
                    }
                  >
                    Copy setup key
                  </Button>
                ) : null}
              </View>
            </Card>
            <OTPInput
              disabled={busy}
              label="New authenticator code"
              length={6}
              onChange={setCode}
              value={code}
            />
            <Button
              disabled={busy || !/^\d{6}$/.test(code)}
              loading={busy}
              fullWidth
              onPress={() => void verifyReplacement()}
            >
              Verify new authenticator
            </Button>
          </>
        ) : null}

        {stage === "codes" && codes ? (
          <>
            <Card padding="md" variant="outlined">
              <View style={{ gap: 12 }}>
                <NKText variant="heading">Recovery codes</NKText>
                <Accordion
                  open={recoveryExpanded}
                  onOpenChange={setRecoveryExpanded}
                  title={recoveryExpanded ? "Hide recovery codes" : "Show recovery codes"}
                >
                  <View style={{ gap: 6 }}>
                    {codes.map((value) => (
                      <NKText key={value} selectable variant="mono">
                        {value}
                      </NKText>
                    ))}
                  </View>
                </Accordion>
                <Button
                  variant="secondary"
                  fullWidth
                  onPress={() =>
                    void copy(
                      codes.join("\n") + "\n",
                      "Recovery codes copied securely.",
                    )
                  }
                >
                  Copy recovery codes
                </Button>
                <Button
                  variant="secondary"
                  loading={busy}
                  disabled={busy}
                  fullWidth
                  onPress={() =>
                    void run(async (isCurrent) => {
                      const result = await downloadRecoveryCodes(
                        codes,
                        isCurrent,
                      );
                      if (isCurrent() && result === "saved")
                        setNotice("Recovery codes saved to codes.txt.");
                    })
                  }
                >
                  Download codes.txt
                </Button>
              </View>
            </Card>
            <Button
              loading={busy}
              disabled={busy}
              fullWidth
              onPress={() => void acknowledgeCodes()}
            >
              I saved these codes
            </Button>
          </>
        ) : null}

        {stage === "done" ? (
          <>
            <Card padding="md" variant="outlined">
              <NKText>
                Recovery is complete. Sign in with your password and new
                authenticator code.
              </NKText>
            </Card>
            <Button fullWidth onPress={onBack}>
              Back to sign in
            </Button>
          </>
        ) : null}

        {stage !== "done" ? (
          <Button variant="secondary" fullWidth onPress={onBack}>
            Back
          </Button>
        ) : null}
      </ScrollView>
    </Surface>
  );
}
