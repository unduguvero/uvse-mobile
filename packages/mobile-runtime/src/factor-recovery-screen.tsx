import { useEffect, useRef, useState } from "react";
import { AppState, Pressable, Text, View } from "react-native";
import { typography } from "@undugu/design-tokens";
import {
  MobileButton,
  MobileField,
  MobileHeading,
  MobileNotice,
  MobileScreen,
  MobileSectionTitle,
  MobileSurface,
  useMobileTheme,
} from "@undugu/ui-kit";
import { copySecurityMaterial, downloadRecoveryCodes } from "./security-material";
import { pickPrivateDocument } from "./private-document";
import { useMobileSession } from "./session";

type Stage = "request" | "email" | "photo_id" | "review" | "reset_proof" | "totp" | "codes" | "done";

export function MobileFactorRecoveryScreen({
  onBack,
}: {
  onBack: () => void;
}) {
  const session = useMobileSession();
  const theme = useMobileTheme();
  const [stage, setStage] = useState<Stage>("request");
  const [email, setEmail] = useState("");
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
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(false);
  const operation = useRef(0);

  useEffect(() => {
    mounted.current = true;
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") {
        operation.current++;
        setPassword("");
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
        setError(failure instanceof Error ? failure.message : "Recovery could not continue. Please retry.");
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
      setNotice("If the account is eligible, a verification code has been sent to its verified email.");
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
      await session.authentication.submitFactorRecoveryEvidence(uploadToken, image);
      if (!isCurrent()) return;
      setUploadToken(null);
      setRequestToken(null);
      setStage("review");
      setNotice("Your photo ID was submitted for independent manual review. This request cannot sign you in.");
    });
  }

  async function beginReplacement() {
    await run(async (isCurrent) => {
      const result = await session.authentication.beginFactorRecoveryEnrollment({
        reset_proof: resetProof.trim(),
      });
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
      const result = await session.authentication.verifyFactorRecoveryEnrollment({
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

  return (
    <MobileScreen>
      <MobileHeading
        title={stage === "totp" ? "Set up a new authenticator" : stage === "codes" ? "Save recovery codes" : "Recover account security"}
        subtitle="Photo ID is reviewed by an authorized Admin. Recovery does not create a business session."
      />
      {error ? <MobileNotice message={error} tone="error" /> : null}
      {notice ? <MobileNotice message={notice} tone="info" /> : null}

      {stage === "request" ? (
        <>
          <MobileField autoCapitalize="none" autoComplete="email" keyboardType="email-address" label="Account email" onChangeText={setEmail} value={email} />
          <View style={{ gap: 6 }}>
            <MobileField autoCapitalize="none" autoComplete="current-password" label="Password" onChangeText={setPassword} secureTextEntry={!showPassword} value={password} />
            <Pressable accessibilityRole="button" accessibilityLabel={showPassword ? "Hide password" : "Show password"} onPress={() => setShowPassword((value) => !value)}>
              <Text style={{ color: theme.colors.primary, fontFamily: typography.fonts.body }}>{showPassword ? "Hide" : "Show"} password</Text>
            </Pressable>
          </View>
          <MobileButton disabled={!email.includes("@") || password.length === 0} label="Continue" loading={busy} onPress={() => void start()} />
        </>
      ) : null}

      {stage === "email" ? (
        <>
          <MobileField autoComplete="one-time-code" keyboardType="number-pad" label="Email verification code" maxLength={6} onChangeText={(value) => setCode(value.replace(/[^0-9]/g, "").slice(0, 6))} value={code} />
          <MobileButton disabled={!/^\d{6}$/.test(code)} label="Verify email" loading={busy} onPress={() => void verifyEmail()} />
        </>
      ) : null}

      {stage === "photo_id" ? (
        <>
          <MobileSurface>{label("Choose a clear photo of your government ID. The upload is encrypted and visible only to an authorized reviewer.", theme.colors.text)}</MobileSurface>
          <MobileButton label="Choose photo ID" loading={busy} onPress={() => void submitPhotoId()} />
        </>
      ) : null}

      {stage === "review" ? (
        <>
          <MobileSurface>{label("Your case is waiting for an independent review. We will send a one-time setup proof to your verified email if approved.", theme.colors.text)}</MobileSurface>
          <MobileButton label="I received a recovery proof" variant="secondary" onPress={() => { setNotice(null); setStage("reset_proof"); }} />
        </>
      ) : null}

      {stage === "reset_proof" ? (
        <>
          <MobileField autoCapitalize="none" autoCorrect={false} label="One-time recovery proof" onChangeText={setResetProof} value={resetProof} />
          <MobileButton disabled={resetProof.length < 43} label="Continue recovery" loading={busy} onPress={() => void beginReplacement()} />
        </>
      ) : null}

      {stage === "totp" ? (
        <>
          <MobileSurface>
            <MobileSectionTitle title="Authenticator setup key" />
            {label(enrollmentSecret ?? "The setup key is no longer shown. Restart recovery to continue.", theme.colors.text)}
            {enrollmentSecret ? <MobileButton label="Copy setup key" variant="secondary" onPress={() => void copy(enrollmentSecret, "Setup key copied securely.")} /> : null}
          </MobileSurface>
          <MobileField autoComplete="one-time-code" keyboardType="number-pad" label="New authenticator code" maxLength={6} onChangeText={(value) => setCode(value.replace(/[^0-9]/g, "").slice(0, 6))} value={code} />
          <MobileButton disabled={!/^\d{6}$/.test(code)} label="Verify new authenticator" loading={busy} onPress={() => void verifyReplacement()} />
        </>
      ) : null}

      {stage === "codes" && codes ? (
        <>
          <MobileSurface>
            <MobileSectionTitle title="Recovery codes" />
            {codes.map((value) => <Text key={value} selectable style={{ color: theme.colors.text, fontFamily: typography.fonts.body }}>{value}</Text>)}
            <MobileButton label="Copy recovery codes" variant="secondary" onPress={() => void copy(codes.join("\n") + "\n", "Recovery codes copied securely.")} />
            <MobileButton label="Download codes.txt" variant="secondary" loading={busy} onPress={() => void run(async (isCurrent) => {
              const result = await downloadRecoveryCodes(codes, isCurrent);
              if (isCurrent() && result === "saved") setNotice("Recovery codes saved to codes.txt.");
            })} />
          </MobileSurface>
          <MobileButton label="I saved these codes" loading={busy} onPress={() => void acknowledgeCodes()} />
        </>
      ) : null}

      {stage === "done" ? (
        <>
          <MobileSurface>{label("Recovery is complete. Sign in with your password and new authenticator code.", theme.colors.text)}</MobileSurface>
          <MobileButton label="Back to sign in" onPress={onBack} />
        </>
      ) : null}

      {stage !== "done" ? <MobileButton label="Back" variant="secondary" onPress={onBack} /> : null}
    </MobileScreen>
  );

  function label(value: string, color: string) {
    return <Text style={{ color, fontFamily: typography.fonts.body, lineHeight: 22 }}>{value}</Text>;
  }
}
