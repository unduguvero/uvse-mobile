import { MobileButton, MobileField, MobileHeading, MobileLegalConsentSection, MobileNotice, MobileScreen } from "@undugu/ui-kit";
import { areLegalDocumentsAccepted, useActiveLegalDocuments, useMobileSession } from "@undugu/mobile-runtime";
import type { LegalConsentAcceptanceSchema } from "@undugu/mobile-runtime";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";

function compactCode(value: string) {
  return value.replace(/[\s-]/g, "").toUpperCase();
}

export default function StaffInvitationCodeScreen() {
  const params = useLocalSearchParams<{ email?: string }>();
  const {
    acceptInvitationWithCode,
    error,
    isBusy,
    redeemInvitationCode,
    state,
  } = useMobileSession();
  const {
    documents: legalDocuments,
    error: legalDocumentsError,
    isLoading: legalDocumentsLoading,
    retry: retryLegalDocuments,
  } = useActiveLegalDocuments();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [legalConsents, setLegalConsents] = useState<
    LegalConsentAcceptanceSchema[]
  >([]);
  const [registrationRequired, setRegistrationRequired] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    setEmail(Array.isArray(params.email) ? params.email[0] ?? "" : params.email ?? "");
  }, [params.email]);

  useEffect(() => {
    if (state.kind === "challenge" && state.audience === "onboarding") {
      router.replace("/");
    }
  }, [state]);

  async function verifyInvitationCode() {
    setLocalError(null);
    try {
      const result = await redeemInvitationCode(email.trim(), compactCode(code));
      if (result === "registration_required") {
        setRegistrationRequired(true);
      } else {
        router.replace("/");
      }
    } catch (requestError) {
      setLocalError(
        requestError instanceof Error
          ? requestError.message
          : "The invitation code could not be verified. Check the code and try again.",
      );
    }
  }

  async function createAccount() {
    setLocalError(null);
    try {
      await acceptInvitationWithCode({
        code: compactCode(code),
        email: email.trim(),
        password,
        username: username.trim(),
        legal_consents: legalConsents,
      });
      router.replace("/");
    } catch (requestError) {
      setLocalError(
        requestError instanceof Error
          ? requestError.message
          : "The invitation could not be accepted. Check your details and try again.",
      );
    }
  }

  return (
    <MobileScreen>
      <MobileHeading
        subtitle="Enter the code included in your staff invitation email. If you already started enrollment, this restores your verification or profile step."
        title={registrationRequired ? "Create your staff account" : "Verify invitation code"}
      />
      {error || localError ? (
        <MobileNotice message={localError ?? error ?? ""} tone="error" />
      ) : null}
      <MobileField
        autoComplete="email"
        editable={false}
        keyboardType="email-address"
        label="Invited work email"
        value={email}
      />
      <MobileField
        autoCapitalize="characters"
        autoCorrect={false}
        label="Invitation code"
        maxLength={14}
        onChangeText={setCode}
        value={code}
      />
      {registrationRequired ? (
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
              !username.trim() ||
              password.length < 10 ||
              !areLegalDocumentsAccepted(legalDocuments, legalConsents)
            }
            label="Accept invitation"
            loading={isBusy}
            onPress={() => void createAccount()}
          />
        </>
      ) : (
        <MobileButton
          disabled={compactCode(code).length !== 12}
          label="Verify code"
          loading={isBusy}
          onPress={() => void verifyInvitationCode()}
        />
      )}
      <MobileButton
        label="Change email"
        onPress={() => router.replace("/join")}
        variant="secondary"
      />
    </MobileScreen>
  );
}
