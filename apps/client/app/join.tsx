import {
  areLegalDocumentsAccepted,
  MobileButton,
  MobileField,
  MobileHeading,
  MobileLegalConsentSection,
  MobileNotice,
  MobileScreen,
  useActiveLegalDocuments,
  useMobileSession,
} from "@undugu/mobile-runtime";
import type { LegalConsentAcceptanceSchema } from "@undugu/mobile-runtime";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";

export default function MemberInvitationScreen() {
  const params = useLocalSearchParams<{ email?: string; token?: string }>();
  const {
    acceptInvitation,
    error,
    isBusy,
    resendOnboardingVerification,
    state,
    verify,
  } = useMobileSession();
  const {
    documents: legalDocuments,
    error: legalDocumentsError,
    isLoading: legalDocumentsLoading,
    retry: retryLegalDocuments,
  } = useActiveLegalDocuments();
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [legalConsents, setLegalConsents] = useState<
    LegalConsentAcceptanceSchema[]
  >([]);
  const [localError, setLocalError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  useEffect(() => {
    setEmail(Array.isArray(params.email) ? params.email[0] ?? "" : params.email ?? "");
  }, [params.email]);
  useEffect(() => {
    if (state.kind === "onboarding") {
      router.replace("/onboarding");
    }
  }, [state.kind]);

  const challenge =
    state.kind === "challenge" && state.audience === "onboarding"
      ? state.flow
      : null;

  async function accept() {
    setLocalError(null);
    try {
      await acceptInvitation({
        email: email.trim(),
        password,
        token: Array.isArray(params.token) ? params.token[0] ?? "" : params.token ?? "",
        username: username.trim(),
        legal_consents: legalConsents,
      });
    } catch (requestError) {
      setLocalError(
        requestError instanceof Error
          ? requestError.message
          : "The invitation could not be accepted. Retry.",
      );
    }
  }

  async function confirmCode() {
    setLocalError(null);
    try {
      await verify(code);
      router.replace("/");
    } catch (requestError) {
      setLocalError(
        requestError instanceof Error
          ? requestError.message
          : "The verification code could not be confirmed. Retry.",
      );
    }
  }

  const token = Array.isArray(params.token) ? params.token[0] : params.token;
  return (
    <MobileScreen>
      <MobileHeading
        subtitle={
          challenge?.message ??
          "Create your invited Member account. Your invitation link provides the enrollment token."
        }
        title={challenge ? "Verify your email" : "Join as a Member"}
      />
      {error || localError ? (
        <MobileNotice message={localError ?? error ?? ""} tone="error" />
      ) : null}
      {challenge ? (
        <>
          <MobileField
            accessibilityHint="Enter the six digit code sent to your email."
            keyboardType="number-pad"
            label="Email verification code"
            maxLength={6}
            onChangeText={setCode}
            value={code}
          />
          <MobileButton
            disabled={code.trim().length !== 6}
            label="Verify and continue"
            loading={isBusy}
            onPress={() => void confirmCode()}
          />
          <MobileButton
            label="Resend code"
            loading={isBusy}
            onPress={() => {
              setLocalError(null);
              void resendOnboardingVerification().then(setInfo).catch((requestError: unknown) => {
                setLocalError(
                  requestError instanceof Error
                    ? requestError.message
                    : "A new code could not be sent. Retry later.",
                );
              });
            }}
            variant="secondary"
          />
          {info ? <MobileNotice message={info} tone="success" /> : null}
        </>
      ) : token ? (
        <>
          <MobileLegalConsentSection
            documents={legalDocuments}
            error={legalDocumentsError}
            isLoading={legalDocumentsLoading}
            onChange={setLegalConsents}
            onRetry={retryLegalDocuments}
            value={legalConsents}
          />
          <MobileField
            autoComplete="email"
            editable={false}
            keyboardType="email-address"
            label="Invited email"
            value={email}
          />
          <MobileField
            autoComplete="username"
            label="Username"
            onChangeText={setUsername}
            value={username}
          />
          <MobileField
            autoComplete="new-password"
            label="Create password"
            onChangeText={setPassword}
            secureTextEntry
            textContentType="newPassword"
            value={password}
          />
          <MobileButton
            disabled={
              !email.trim() ||
              !username.trim() ||
              password.length < 10 ||
              !areLegalDocumentsAccepted(legalDocuments, legalConsents)
            }
            label="Accept invitation"
            loading={isBusy}
            onPress={() => void accept()}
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
            disabled={!email.trim()}
            label="Continue with invitation code"
            onPress={() =>
              router.push({
                pathname: "/invitation-code",
                params: { email: email.trim() },
              })
            }
          />
          <MobileButton
            label="Back to log in"
            onPress={() => router.replace("/login")}
            variant="secondary"
          />
        </>
      )}
    </MobileScreen>
  );
}
