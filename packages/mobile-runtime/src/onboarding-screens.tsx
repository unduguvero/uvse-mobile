import { ApiError } from "@undugu/api";
import type {
  InvitationView,
  LegalAcceptance,
  LegalDocumentView,
} from "@undugu/contracts";
import { useEffect, useRef, useState } from "react";
import { Linking, Text, View } from "react-native";
import { typography } from "@undugu/design-tokens";
import {
  getOnboardingStep,
  getAllowedOnboardingStep,
  type OnboardingStep,
} from "./navigation";
import {
  MobileBrand,
  MobileButton,
  MobileCodeField,
  MobileField,
  MobileHeading,
  MobileLegalConsentSection,
  MobileLoading,
  MobileNotice,
  MobileScreen,
  MobileSetupHelp,
  useMobileTheme,
} from "@undugu/ui-kit";
import { createMobileIdempotencyKey } from "./idempotency";
import { parseInvitationProof } from "./invitation";
import { useMobileSession } from "./session";
import { MobileBusinessHome } from "./business-home";
import { MobileSummarySetup } from "./summary-setup";
import { MobileCompletionRecoveryScreen } from "./completion-recovery-screen";
import { MobileKycSetup } from "./kyc-setup";
import { MobileSecuritySetup } from "./security-setup";

function failureMessage(error: unknown) {
  return error instanceof ApiError
    ? error.message
    : "Unable to connect. Please retry.";
}
export function MobileFeatureUnavailable({ title }: { title: string }) {
  const { audience } = useMobileSession();
  return (
    <MobileScreen>
      <MobileBrand audience={audience} />
      <MobileHeading
        title={title}
        subtitle="This feature is not available in this release."
      />
      <MobileNotice message="Invitation signup and email verification are available. This feature is still being prepared." />
    </MobileScreen>
  );
}
export function MobileResumeScreen() {
  const session = useMobileSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (session.state.kind === "continuation") setPassword("");
  }, [session.state.kind]);
  if (session.state.kind === "restoring")
    return <MobileLoading label="Restoring setup" />;
  if (session.state.kind === "business") return <MobileBusinessHome />;
  if (session.state.kind === "completion_recovery")
    return <MobileCompletionRecoveryScreen />;
  if (session.state.kind === "continuation") return <MobileInvitationScreen />;
  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await session.resume({
        email: email.trim(),
        password,
        audience: session.audience,
      });
      setPassword("");
    } catch (failure) {
      setError(failureMessage(failure));
    } finally {
      setBusy(false);
    }
  }
  return (
    <MobileScreen>
      <MobileBrand audience={session.audience} />
      <MobileHeading
        title="Resume setup"
        subtitle="Use the credentials you created with your invitation to finish setting up your account."
      />
      <MobileField
        autoComplete="email"
        keyboardType="email-address"
        label="Email address"
        onChangeText={setEmail}
        value={email}
      />
      <MobileField
        autoComplete="current-password"
        label="Password"
        onChangeText={setPassword}
        secureTextEntry
        value={password}
      />
      {(error ?? session.error) ? (
        <MobileNotice message={error ?? session.error ?? ""} tone="error" />
      ) : null}
      <MobileButton
        disabled={!email.trim() || !password}
        label="Resume setup"
        loading={busy}
        onPress={() => {
          void submit();
        }}
      />
    </MobileScreen>
  );
}
function ProfileEditor() {
  const session = useMobileSession();
  const theme = useMobileTheme();
  const profile =
    session.state.kind === "continuation"
      ? session.state.status?.profile
      : null;
  const [firstName, setFirstName] = useState(profile?.first_name ?? "");
  const [middleName, setMiddleName] = useState(profile?.middle_name ?? "");
  const [lastName, setLastName] = useState(profile?.last_name ?? "");
  const [phone, setPhone] = useState(profile?.phone ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const savedFirst = profile?.first_name;
  const savedMiddle = profile?.middle_name;
  const savedLast = profile?.last_name;
  const savedPhone = profile?.phone;
  useEffect(() => {
    setFirstName(savedFirst ?? "");
    setMiddleName(savedMiddle ?? "");
    setLastName(savedLast ?? "");
    setPhone(savedPhone ?? "");
  }, [savedFirst, savedMiddle, savedLast, savedPhone]);
  const valid =
    !!firstName.trim() &&
    !!lastName.trim() &&
    /^\+[1-9][0-9]{7,14}$/.test(phone);
  const unchanged =
    !!profile &&
    firstName.trim() === profile.first_name &&
    (middleName.trim() || null) === profile.middle_name &&
    lastName.trim() === profile.last_name &&
    phone === profile.phone;
  async function save() {
    setBusy(true);
    setError(null);
    try {
      await session.saveProfile({
        first_name: firstName.trim(),
        middle_name: middleName.trim() || null,
        last_name: lastName.trim(),
        phone,
        expected_revision: profile?.revision ?? 0,
      });
    } catch (failure) {
      setError(
        failure instanceof ApiError &&
          failure.code === "profile_revision_conflict"
          ? "Your saved profile changed. Reload it before trying again."
          : failureMessage(failure),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <MobileHeading
        title="Complete your profile"
        subtitle="Save your name and contact number. You can return to update them."
      />
      {profile && unchanged ? <MobileNotice message="Profile saved" /> : null}
      {profile ? (
        <MobileNotice message={`Verified email: ${profile.email}`} />
      ) : null}
      <View
        testID="profile-details-card"
        style={{
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.border,
          borderRadius: 20,
          borderWidth: 1,
          gap: 16,
          padding: 16,
        }}
      >
        <Text
          style={{
            color: theme.colors.primary,
            fontFamily: typography.fonts.body,
            fontSize: 10,
            fontWeight: "800",
            letterSpacing: 1,
          }}
        >
          PERSONAL DETAILS
        </Text>
        <MobileField
          editable={!busy}
          label="First name"
          value={firstName}
          onChangeText={setFirstName}
          maxLength={80}
          autoComplete="given-name"
        />
        <MobileField
          editable={!busy}
          label="Middle name (optional)"
          value={middleName}
          onChangeText={setMiddleName}
          maxLength={80}
        />
        <MobileField
          editable={!busy}
          label="Last name"
          value={lastName}
          onChangeText={setLastName}
          maxLength={80}
          autoComplete="family-name"
        />
        <MobileField
          editable={!busy}
          label="Phone number"
          value={phone}
          onChangeText={setPhone}
          maxLength={16}
          keyboardType="phone-pad"
          autoComplete="tel"
          placeholder="+254712345678"
        />
      </View>
      <MobileNotice message="Use an international phone number beginning with + and the country code." />
      {error ? <MobileNotice message={error} tone="error" /> : null}
      <MobileButton
        label="Save"
        accessibilityLabel="Save profile"
        disabled={!valid || unchanged}
        loading={busy}
        onPress={() => {
          void save();
        }}
      />
      {error ? (
        <MobileButton
          label="Reload saved profile"
          variant="secondary"
          loading={busy}
          onPress={() => {
            setBusy(true);
            setError(null);
            void session
              .refresh()
              .catch((failure) => setError(failureMessage(failure)))
              .finally(() => setBusy(false));
          }}
        />
      ) : null}
      {profile &&
      !(
        session.state.kind === "continuation" &&
        session.state.status?.capabilities?.totp
      ) ? (
        <MobileNotice message="Security enrollment is still being prepared. Your account remains pending." />
      ) : null}
    </>
  );
}

export function MobileInvitationScreen() {
  const session = useMobileSession();
  const [input, setInput] = useState("");
  const [invitation, setInvitation] = useState<InvitationView | null>(null);
  const [proof, setProof] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [documents, setDocuments] = useState<LegalDocumentView[]>([]);
  const [acceptances, setAcceptances] = useState<LegalAcceptance[]>([]);
  const [legalError, setLegalError] = useState<string | null>(null);
  const [legalLoading, setLegalLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState("");
  const [now, setNow] = useState(Date.now());
  const [retryAt, setRetryAt] = useState(0);
  const requestRef = useRef<{ body: string; key: string } | null>(null);
  async function loadLegal() {
    setLegalLoading(true);
    setLegalError(null);
    setAcceptances([]);
    try {
      const result = await session.services.api.legal();
      setDocuments(result.documents);
    } catch (failure) {
      setDocuments([]);
      setLegalError(failureMessage(failure));
    } finally {
      setLegalLoading(false);
    }
  }
  useEffect(() => {
    void loadLegal();
  }, [session.services]); // service identity is stable for this provider
  useEffect(() => {
    const update = (url: string | null | undefined) => {
      if (url && parseInvitationProof(url, session.audience)) setInput(url);
    };
    void Linking.getInitialURL()
      .then(update)
      .catch(() => undefined);
    const subscription = Linking.addEventListener("url", (event) =>
      update(event.url),
    );
    return () => subscription.remove();
  }, [session.audience]);
  useEffect(() => {
    if (session.state.kind === "continuation") {
      setInput("");
      setInvitation(null);
      setAcceptances([]);
      setProof(null);
      setPassword("");
      setConfirm("");
      requestRef.current = null;
    }
  }, [session.state.kind]);
  const status =
    session.state.kind === "continuation" ? session.state.status : null;
  const challenge = status?.verification;
  useEffect(() => {
    setRetryAt(
      challenge ? Date.now() + challenge.retry_after_seconds * 1000 : 0,
    );
  }, [challenge]);
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);
  const accepted =
    documents.length === 2 &&
    documents.every((document) =>
      acceptances.some(
        (item) =>
          item.accepted &&
          item.document_id === document.id &&
          item.document_type === document.document_type &&
          item.version === document.version &&
          item.content_hash === document.content_hash,
      ),
    );
  async function run(command: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await command();
    } catch (failure) {
      setError(failureMessage(failure));
      if (
        failure instanceof ApiError &&
        failure.status === 409 &&
        /legal|consent/.test(failure.code)
      )
        await loadLegal();
    } finally {
      setBusy(false);
    }
  }
  const legal = (
    <MobileLegalConsentSection
      documents={documents}
      error={legalError}
      isLoading={legalLoading}
      onChange={setAcceptances}
      onRetry={() => {
        void loadLegal();
      }}
      value={acceptances}
    />
  );
  if (getOnboardingStep(status))
    return <MobileOnboardingStepScreen key={status?.user_id} />;
  if (session.state.kind === "restoring")
    return <MobileLoading label="Restoring setup" />;
  if (session.state.kind === "business") return <MobileBusinessHome />;
  if (session.state.kind === "completion_recovery")
    return <MobileCompletionRecoveryScreen />;
  return (
    <MobileScreen>
      <MobileBrand audience={session.audience} />
      {session.state.kind === "continuation" ? (
        <>
          {!status ? (
            <>
              <MobileHeading
                title="Reconnect to setup"
                subtitle="Your setup session is saved, but its current state could not be loaded."
              />
              <MobileButton
                label="Retry setup"
                loading={busy}
                onPress={() => {
                  void run(session.refresh);
                }}
              />
            </>
          ) : !status.legal_current ? (
            <>
              <MobileHeading
                title="Review updated documents"
                subtitle="Accept the current documents before continuing your account setup."
              />
              {legal}
              <MobileButton
                disabled={!accepted}
                label="Accept and continue"
                loading={busy}
                onPress={() => {
                  void run(() =>
                    session.acceptConsent({ legal_acceptances: acceptances }),
                  );
                }}
              />
            </>
          ) : !status.email_verified ? (
            <>
              <MobileHeading
                title="Verify your email"
                subtitle="Request a six-digit code at the email address on your invitation. This verifies your email; it is not authenticator login."
              />
              {challenge ? (
                <>
                  <MobileNotice
                    message={`Code expires at ${new Date(challenge.expires_at).toLocaleTimeString()}.`}
                  />
                  <MobileCodeField onChangeText={setCode} value={code} />
                  <MobileButton
                    disabled={
                      !/^\d{6}$/.test(code) ||
                      Date.parse(challenge.expires_at) <= now
                    }
                    label="Verify email"
                    loading={busy}
                    onPress={() => {
                      void run(async () => {
                        await session.confirmVerification(
                          challenge.challenge_id,
                          code,
                        );
                        setCode("");
                      });
                    }}
                  />
                </>
              ) : null}
              <MobileButton
                disabled={now < retryAt}
                label={
                  now < retryAt
                    ? `Request another code in ${Math.ceil((retryAt - now) / 1000)}s`
                    : challenge
                      ? "Request another code"
                      : "Send verification code"
                }
                loading={busy}
                onPress={() => {
                  void run(session.sendVerification);
                }}
                variant="secondary"
              />
            </>
          ) : (
            <>
              <MobileHeading
                title="Email verified"
                subtitle="Your email verification is complete."
              />
              <MobileNotice message="Profile, KYC and security enrollment will be available in a future release. Your setup remains pending; member home and admin workspaces are not open yet." />
            </>
          )}
          <MobileSetupHelp
            busy={busy}
            onExit={() => {
              void run(session.logout);
            }}
            onCancel={() => {
              void run(session.clearLocal);
            }}
          />
        </>
      ) : (
        <>
          <MobileHeading
            title={
              invitation ? "Create your credentials" : "Join with an invitation"
            }
            subtitle={
              invitation
                ? `Invitation for ${invitation.masked_email}${invitation.scope_name ? ` · ${invitation.scope_name}` : ""}`
                : "Paste the invitation link or its case-sensitive proof. Invitations are specific to the Client or Admin app."
            }
          />
          {!invitation ? (
            <>
              <MobileField
                autoCorrect={false}
                label="Invitation link or proof"
                onChangeText={setInput}
                value={input}
              />
              <MobileButton
                disabled={!parseInvitationProof(input, session.audience)}
                label="Check invitation"
                loading={busy}
                onPress={() => {
                  void run(async () => {
                    const nextProof = parseInvitationProof(
                      input,
                      session.audience,
                    );
                    if (!nextProof)
                      throw new Error("Invalid invitation proof.");
                    const resolved =
                      await session.services.api.resolveInvitation({
                        proof: nextProof,
                        audience: session.audience,
                      });
                    if (resolved.audience !== session.audience)
                      throw new Error("Invalid invitation audience.");
                    setInvitation(resolved);
                    setProof(nextProof);
                    setInput("");
                  });
                }}
              />
            </>
          ) : (
            <>
              <MobileField
                autoComplete="new-password"
                label="Password (15–128 characters)"
                maxLength={128}
                onChangeText={setPassword}
                secureTextEntry
                value={password}
              />
              <MobileField
                autoComplete="new-password"
                label="Confirm password"
                maxLength={128}
                onChangeText={setConfirm}
                secureTextEntry
                value={confirm}
              />
              {legal}
              <MobileButton
                disabled={
                  !proof ||
                  password.length < 15 ||
                  password.length > 128 ||
                  password !== confirm ||
                  !accepted
                }
                label="Create account"
                loading={busy}
                onPress={() => {
                  void run(async () => {
                    if (!proof) return;
                    const body = {
                      invitation_proof: proof,
                      audience: session.audience,
                      password,
                      legal_acceptances: acceptances,
                    };
                    const serialized = JSON.stringify(body);
                    if (requestRef.current?.body !== serialized)
                      requestRef.current = {
                        body: serialized,
                        key: createMobileIdempotencyKey(),
                      };
                    await session.register(body, requestRef.current.key);
                    setProof(null);
                    setPassword("");
                    setConfirm("");
                    requestRef.current = null;
                  });
                }}
              />
              <MobileButton
                label="Use a different invitation"
                disabled={busy}
                onPress={() => {
                  setInvitation(null);
                  setProof(null);
                  setPassword("");
                  setConfirm("");
                  setAcceptances([]);
                  requestRef.current = null;
                }}
                variant="secondary"
              />
            </>
          )}
        </>
      )}
      {(error ?? session.error) ? (
        <MobileNotice message={error ?? session.error ?? ""} tone="error" />
      ) : null}
    </MobileScreen>
  );
}

const stepNames: Record<OnboardingStep, string> = {
  profile: "Profile",
  kyc: "KYC",
  security: "Security",
  summary: "Summary",
};
const stepOrder: OnboardingStep[] = ["profile", "kyc", "security", "summary"];

/** One current step per screen; current API gates always bound presentation choices. */
export function MobileOnboardingStepScreen({
  step,
  onNavigateStep,
}: {
  step?: OnboardingStep;
  onNavigateStep?: (step: OnboardingStep) => void;
} = {}) {
  const session = useMobileSession();
  const theme = useMobileTheme();
  const status =
    session.state.kind === "continuation" &&
    session.state.audience === session.audience
      ? session.state.status
      : null;
  const [localStep, setLocalStep] = useState<OnboardingStep | null>(() =>
    getOnboardingStep(status),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canonical = getOnboardingStep(status);
  const selected = step ?? localStep ?? canonical;
  const current = selected ? getAllowedOnboardingStep(status, selected) : null;
  function navigate(next: OnboardingStep) {
    if (onNavigateStep) onNavigateStep(next);
    else setLocalStep(next);
  }
  async function leave(command: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await command();
    } catch (failure) {
      setError(failureMessage(failure));
    } finally {
      setBusy(false);
    }
  }
  if (!current || !status) return <MobileInvitationScreen />;
  const ordinal = stepOrder.indexOf(current) + 1;
  const securityReady =
    !!status.gates.totp_verified &&
    !!status.gates.recovery_codes_acknowledged &&
    !!status.gates.wallet_pin_configured &&
    !!status.capabilities?.complete;
  return (
    <MobileScreen key={current}>
      <MobileBrand audience={session.audience} />
      <View
        testID="onboarding-progress-card"
        style={{
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.border,
          borderRadius: 20,
          borderWidth: 1,
          gap: 12,
          padding: 16,
        }}
      >
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <View style={{ gap: 4 }}>
            <Text
              style={{
                color: theme.colors.primary,
                fontFamily: typography.fonts.body,
                fontSize: 10,
                fontWeight: "800",
                letterSpacing: 1.1,
              }}
            >
              ACCOUNT SETUP
            </Text>
            <Text
              style={{
                color: theme.colors.text,
                fontFamily: typography.fonts.body,
                fontSize: 14,
                fontWeight: "700",
              }}
            >
              Step {ordinal} of 4
            </Text>
          </View>
          <View
            style={{
              alignItems: "center",
              backgroundColor: theme.colors.primary,
              borderRadius: 18,
              height: 36,
              justifyContent: "center",
              width: 48,
            }}
          >
            <Text
              style={{
                color: theme.colors.onPrimary,
                fontFamily: typography.fonts.body,
                fontSize: 12,
                fontWeight: "800",
              }}
            >
              {ordinal}/4
            </Text>
          </View>
        </View>
        <Text
          style={{
            color: theme.colors.text,
            fontFamily: typography.fonts.heading,
            fontSize: 23,
            lineHeight: 28,
          }}
        >
          {stepNames[current]}
        </Text>
        <View
          accessibilityRole="progressbar"
          accessibilityLabel="Account setup progress"
          accessibilityValue={{
            min: 1,
            max: 4,
            now: ordinal,
            text: `Step ${ordinal} of 4: ${stepNames[current]}`,
          }}
          style={{ flexDirection: "row", gap: 6 }}
        >
          {stepOrder.map((item, index) => (
            <View
              key={item}
              style={{
                height: 4,
                flex: 1,
                borderRadius: 2,
                backgroundColor:
                  index < ordinal ? theme.colors.primary : theme.colors.border,
              }}
            />
          ))}
        </View>
        <Text
          style={{
            color: theme.colors.muted,
            fontFamily: typography.fonts.body,
            fontSize: 12,
            lineHeight: 18,
          }}
        >
          Your progress updates as each step is saved.
        </Text>
      </View>
      {current === "profile" ? (
        <>
          <ProfileEditor />
          <MobileButton
            label="Next"
            accessibilityLabel={
              status.capabilities?.kyc
                ? "Continue to KYC"
                : "Continue to Security"
            }
            disabled={!status.gates.profile_complete}
            onPress={() =>
              navigate(status.capabilities?.kyc ? "kyc" : "security")
            }
          />
        </>
      ) : current === "kyc" ? (
        <MobileKycSetup onContinue={() => navigate("security")} />
      ) : current === "security" ? (
        <>
          {status.capabilities?.totp ? (
            <MobileSecuritySetup key={status.user_id} />
          ) : (
            <MobileNotice message="Security setup is not available yet. Your account remains pending." />
          )}
          <MobileButton
            label="Next"
            accessibilityLabel="Continue to Summary"
            disabled={!securityReady}
            onPress={() => navigate("summary")}
          />
        </>
      ) : (
        <MobileSummarySetup key={`summary-${status.user_id}`} />
      )}
      {current !== "profile" ? (
        <MobileButton
          label="Back"
          accessibilityLabel={
            current === "kyc"
              ? "Back to Profile"
              : current === "security"
                ? status.capabilities?.kyc
                  ? "Back to KYC"
                  : "Back to Profile"
                : "Back to Security"
          }
          variant="secondary"
          onPress={() =>
            navigate(
              current === "kyc"
                ? "profile"
                : current === "security"
                  ? status.capabilities?.kyc
                    ? "kyc"
                    : "profile"
                  : "security",
            )
          }
        />
      ) : null}
      {(error ?? session.error) ? (
        <MobileNotice message={error ?? session.error ?? ""} tone="error" />
      ) : null}
      <MobileSetupHelp
        busy={busy}
        onExit={() => {
          void leave(session.logout);
        }}
        onCancel={() => {
          void leave(session.clearLocal);
        }}
      />
    </MobileScreen>
  );
}
