import { ApiError } from "@undugu/api";
import type {
  InvitationView,
  LegalAcceptance,
  LegalDocumentView,
} from "@undugu/contracts";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Linking, ScrollView, View } from "react-native";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert, LoadingScreen } from "@uvse/nativekit/components/feedback";
import {
  CheckboxField,
  OTPInput,
  PasswordField,
  TextField,
} from "@uvse/nativekit/components/inputs";
import {
  Card,
  NKText,
  Surface,
} from "@uvse/nativekit/components/layouts";
import { ProgressBar } from "@uvse/nativekit/components/data-display";
import { Accordion, BrandHeader } from "@uvse/nativekit/components/people";
import {
  getOnboardingStep,
  getAllowedOnboardingStep,
  type OnboardingStep,
} from "./navigation";
import { createMobileIdempotencyKey } from "./idempotency";
import { parseInvitationProof } from "./invitation";
import { useMobileSession } from "./session";
import { MobileBusinessHome } from "./business-home";
import { MobileSummarySetup } from "./summary-setup";
import { MobileCompletionRecoveryScreen } from "./completion-recovery-screen";
import { MobileKycSetup } from "./kyc-setup";
import { MobileSecuritySetup } from "./security-setup";

function OnboardingScreen({
  children,
  screenKey,
}: {
  children: ReactNode;
  screenKey?: string;
}) {
  return (
    <Surface level="canvas" style={{ flex: 1 }}>
      <ScrollView
        key={screenKey}
        contentContainerStyle={{
          flexGrow: 1,
          gap: 20,
          padding: 24,
          paddingBottom: 48,
          paddingTop: 36,
        }}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
    </Surface>
  );
}

function OnboardingBrand({ audience }: { audience: "admin" | "client" }) {
  return (
    <BrandHeader
      compact
      identity={{
        name: audience === "admin" ? "Undugu Vero Admin" : "Undugu Vero Client",
        tagline:
          audience === "admin"
            ? "Secure setup for invited staff."
            : "Secure setup for community members.",
      }}
    />
  );
}

function ScreenHeading({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <View style={{ gap: 8 }}>
      <NKText accessibilityRole="header" variant="title">
        {title}
      </NKText>
      {subtitle ? <NKText tone="muted">{subtitle}</NKText> : null}
    </View>
  );
}

function SetupHelp({
  busy,
  onCancel,
  onExit,
}: {
  busy: boolean;
  onCancel: () => void;
  onExit: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  return (
    <Accordion
      open={expanded}
      onOpenChange={setExpanded}
      title={expanded ? "Hide help" : "Need help?"}
    >
      <View style={{ gap: 12 }}>
        <InlineAlert message="Your saved account details remain available when you resume. Cancel removes this device’s saved session." />
        <Button disabled={busy} fullWidth loading={busy} onPress={onExit} variant="outline">
          Exit setup
        </Button>
        <Button disabled={busy} fullWidth onPress={onCancel} variant="outline">
          Cancel setup on this device
        </Button>
      </View>
    </Accordion>
  );
}

function LegalConsentSection({
  documents,
  error,
  isLoading,
  onChange,
  onRetry,
  value,
}: {
  documents: LegalDocumentView[];
  error: string | null;
  isLoading: boolean;
  onChange: (nextValue: LegalAcceptance[]) => void;
  onRetry: () => void;
  value: LegalAcceptance[];
}) {
  const [expandedDocument, setExpandedDocument] = useState<string | null>(null);
  if (error) {
    return (
      <View style={{ gap: 12 }}>
        <InlineAlert message={error} tone="danger" />
        <Button fullWidth onPress={onRetry} variant="outline">
          Retry loading legal documents
        </Button>
      </View>
    );
  }
  if (isLoading || documents.length === 0) {
    return <InlineAlert message="Loading current legal documents…" />;
  }
  return (
    <View style={{ gap: 16 }}>
      <ScreenHeading
        title="Your consent"
        subtitle="Read and accept each document to continue."
      />
      {documents.map((document) => {
        const key = `${document.id}:${document.document_type}:${document.version}:${document.content_hash}`;
        const accepted = value.some(
          (item) =>
            item.accepted &&
            item.document_id === document.id &&
            item.document_type === document.document_type &&
            item.version === document.version &&
            item.content_hash === document.content_hash,
        );
        const expanded = expandedDocument === key;
        const effectiveDate = new Date(document.published_at);
        const effectiveDateLabel = Number.isNaN(effectiveDate.getTime())
          ? document.published_at
          : effectiveDate.toLocaleDateString();
        return (
          <Card key={key} padding="md" variant="outlined">
            <View style={{ gap: 12 }}>
              <NKText accessibilityRole="header" variant="heading">
                {document.title}
              </NKText>
              <NKText tone="muted" variant="caption">
                Version {document.version}
                {expanded ? ` · Published ${effectiveDateLabel}` : ""}
              </NKText>
              <Accordion
                open={expanded}
                onOpenChange={(open) =>
                  setExpandedDocument(open ? key : null)
                }
                title={`${expanded ? "Close" : "Read"} ${document.title}`}
              >
                <NKText>{document.content}</NKText>
              </Accordion>
              <CheckboxField
                checked={accepted}
                label={`Accept ${document.title}, version ${document.version}`}
                onChange={(nextAccepted) => {
                  const withoutDocument = value.filter(
                    (item) => item.document_type !== document.document_type,
                  );
                  onChange(
                    nextAccepted
                      ? [
                          ...withoutDocument,
                          {
                            accepted: true,
                            content_hash: document.content_hash,
                            document_id: document.id,
                            document_type: document.document_type,
                            version: document.version,
                          },
                        ]
                      : withoutDocument,
                  );
                }}
              />
            </View>
          </Card>
        );
      })}
    </View>
  );
}

function failureMessage(error: unknown) {
  return error instanceof ApiError
    ? error.message
    : "Unable to connect. Please retry.";
}
export function MobileFeatureUnavailable({ title }: { title: string }) {
  const { audience } = useMobileSession();
  return (
    <OnboardingScreen>
      <OnboardingBrand audience={audience} />
      <ScreenHeading
        title={title}
        subtitle="This feature is not available in this release."
      />
      <InlineAlert message="Invitation signup and email verification are available. This feature is still being prepared." />
    </OnboardingScreen>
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
    return <LoadingScreen fullScreen title="Restoring setup" />;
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
    <OnboardingScreen>
      <OnboardingBrand audience={session.audience} />
      <ScreenHeading
        title="Resume setup"
        subtitle="Use the credentials you created with your invitation to finish setting up your account."
      />
      <TextField
        autoComplete="email"
        keyboardType="email-address"
        label="Email address"
        onChangeText={setEmail}
        value={email}
      />
      <PasswordField
        autoComplete="current-password"
        label="Password"
        onChangeText={setPassword}
        value={password}
      />
      {(error ?? session.error) ? (
        <InlineAlert message={error ?? session.error ?? ""} tone="danger" />
      ) : null}
      <Button
        disabled={!email.trim() || !password}
        fullWidth
        loading={busy}
        onPress={() => {
          void submit();
        }}
      >
        Resume setup
      </Button>
    </OnboardingScreen>
  );
}
function ProfileEditor() {
  const session = useMobileSession();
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
      <ScreenHeading
        title="Complete your profile"
        subtitle="Save your name and contact number. You can return to update them."
      />
      {profile && unchanged ? <InlineAlert message="Profile saved" tone="success" /> : null}
      {profile ? (
        <InlineAlert message={`Verified email: ${profile.email}`} />
      ) : null}
      <Card
        testID="profile-details-card"
        padding="md"
        variant="outlined"
      >
        <View style={{ gap: 16 }}>
          <NKText variant="label" tone="success">
            PERSONAL DETAILS
          </NKText>
          <TextField
            editable={!busy}
            label="First name"
            value={firstName}
            onChangeText={setFirstName}
            maxLength={80}
            autoComplete="given-name"
          />
          <TextField
            editable={!busy}
            label="Middle name (optional)"
            value={middleName}
            onChangeText={setMiddleName}
            maxLength={80}
          />
          <TextField
            editable={!busy}
            label="Last name"
            value={lastName}
            onChangeText={setLastName}
            maxLength={80}
            autoComplete="family-name"
          />
          <TextField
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
      </Card>
      <InlineAlert message="Use an international phone number beginning with + and the country code." />
      {error ? <InlineAlert message={error} tone="danger" /> : null}
      <Button
        accessibilityLabel="Save profile"
        disabled={!valid || unchanged}
        fullWidth
        loading={busy}
        onPress={() => {
          void save();
        }}
      >
        Save
      </Button>
      {error ? (
        <Button
          fullWidth
          loading={busy}
          variant="outline"
          onPress={() => {
            setBusy(true);
            setError(null);
            void session
              .refresh()
              .catch((failure) => setError(failureMessage(failure)))
              .finally(() => setBusy(false));
          }}
        >
          Reload saved profile
        </Button>
      ) : null}
      {profile &&
      !(
        session.state.kind === "continuation" &&
        session.state.status?.capabilities?.totp
      ) ? (
        <InlineAlert message="Security enrollment is still being prepared. Your account remains pending." />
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
    <LegalConsentSection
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
    return <LoadingScreen fullScreen title="Restoring setup" />;
  if (session.state.kind === "business") return <MobileBusinessHome />;
  if (session.state.kind === "completion_recovery")
    return <MobileCompletionRecoveryScreen />;
  return (
    <OnboardingScreen>
      <OnboardingBrand audience={session.audience} />
      {session.state.kind === "continuation" ? (
        <>
          {!status ? (
            <>
              <ScreenHeading
                title="Reconnect to setup"
                subtitle="Your setup session is saved, but its current state could not be loaded."
              />
              <Button
                fullWidth
                loading={busy}
                onPress={() => {
                  void run(session.refresh);
                }}
              >
                Retry setup
              </Button>
            </>
          ) : !status.legal_current ? (
            <>
              <ScreenHeading
                title="Review updated documents"
                subtitle="Accept the current documents before continuing your account setup."
              />
              {legal}
              <Button
                disabled={!accepted}
                fullWidth
                loading={busy}
                onPress={() => {
                  void run(() =>
                    session.acceptConsent({ legal_acceptances: acceptances }),
                  );
                }}
              >
                Accept and continue
              </Button>
            </>
          ) : !status.email_verified ? (
            <>
              <ScreenHeading
                title="Verify your email"
                subtitle="Request a six-digit code at the email address on your invitation. This verifies your email; it is not authenticator login."
              />
              {challenge ? (
                <>
                  <InlineAlert
                    message={`Code expires at ${new Date(challenge.expires_at).toLocaleTimeString()}.`}
                  />
                  <OTPInput
                    label="Six-digit verification code"
                    onChange={setCode}
                    value={code}
                  />
                  <Button
                    disabled={
                      !/^\d{6}$/.test(code) ||
                      Date.parse(challenge.expires_at) <= now
                    }
                    fullWidth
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
                  >
                    Verify email
                  </Button>
                </>
              ) : null}
              <Button
                disabled={now < retryAt}
                fullWidth
                loading={busy}
                onPress={() => {
                  void run(session.sendVerification);
                }}
                variant="outline"
              >
                {now < retryAt
                  ? `Request another code in ${Math.ceil((retryAt - now) / 1000)}s`
                  : challenge
                    ? "Request another code"
                    : "Send verification code"}
              </Button>
            </>
          ) : (
            <>
              <ScreenHeading
                title="Email verified"
                subtitle="Your email verification is complete."
              />
              <InlineAlert message="Profile, KYC and security enrollment will be available in a future release. Your setup remains pending; member home and admin workspaces are not open yet." />
            </>
          )}
          <SetupHelp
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
          <ScreenHeading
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
              <TextField
                autoCorrect={false}
                label="Invitation link or proof"
                onChangeText={setInput}
                value={input}
              />
              <Button
                disabled={!parseInvitationProof(input, session.audience)}
                fullWidth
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
              >
                Check invitation
              </Button>
            </>
          ) : (
            <>
              <PasswordField
                autoComplete="new-password"
                label="Password (15–128 characters)"
                maxLength={128}
                onChangeText={setPassword}
                value={password}
              />
              <PasswordField
                autoComplete="new-password"
                label="Confirm password"
                maxLength={128}
                onChangeText={setConfirm}
                value={confirm}
              />
              {legal}
              <Button
                disabled={
                  !proof ||
                  password.length < 15 ||
                  password.length > 128 ||
                  password !== confirm ||
                  !accepted
                }
                fullWidth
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
              >
                Create account
              </Button>
              <Button
                disabled={busy}
                fullWidth
                onPress={() => {
                  setInvitation(null);
                  setProof(null);
                  setPassword("");
                  setConfirm("");
                  setAcceptances([]);
                  requestRef.current = null;
                }}
                variant="outline"
              >
                Use a different invitation
              </Button>
            </>
          )}
        </>
      )}
      {(error ?? session.error) ? (
        <InlineAlert message={error ?? session.error ?? ""} tone="danger" />
      ) : null}
    </OnboardingScreen>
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
  const stepNumber = stepOrder.indexOf(current) + 1;
  const securityReady =
    !!status.gates.totp_verified &&
    !!status.gates.recovery_codes_acknowledged &&
    !!status.gates.wallet_pin_configured &&
    !!status.capabilities?.complete;
  return (
    <OnboardingScreen screenKey={current}>
      <OnboardingBrand audience={session.audience} />
      <Card
        testID="onboarding-progress-card"
        padding="md"
        variant="outlined"
      >
        <View style={{ gap: 12 }}>
          <NKText variant="label" tone="success">
            ACCOUNT SETUP
          </NKText>
          <NKText variant="heading">Step {stepNumber} of 4</NKText>
          <NKText accessibilityRole="header" variant="title">
            {stepNames[current]}
          </NKText>
          <View
            accessibilityRole="progressbar"
            accessibilityLabel="Account setup progress"
            accessibilityValue={{
              min: 1,
              max: 4,
              now: stepNumber,
              text: `Step ${stepNumber} of 4: ${stepNames[current]}`,
            }}
          >
            <View
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              <ProgressBar value={stepNumber} max={stepOrder.length} size="sm" />
            </View>
          </View>
          <NKText tone="muted" variant="caption">
            Your progress updates as each step is saved.
          </NKText>
        </View>
      </Card>
      {current === "profile" ? (
        <>
          <ProfileEditor />
          <Button
            accessibilityLabel={
              status.capabilities?.kyc
                ? "Continue to KYC"
                : "Continue to Security"
            }
            disabled={!status.gates.profile_complete}
            fullWidth
            onPress={() =>
              navigate(status.capabilities?.kyc ? "kyc" : "security")
            }
          >
            Next
          </Button>
        </>
      ) : current === "kyc" ? (
        <MobileKycSetup onContinue={() => navigate("security")} />
      ) : current === "security" ? (
        <>
          {status.capabilities?.totp ? (
            <MobileSecuritySetup key={status.user_id} />
          ) : (
            <InlineAlert message="Security setup is not available yet. Your account remains pending." />
          )}
          <Button
            accessibilityLabel="Continue to Summary"
            disabled={!securityReady}
            fullWidth
            onPress={() => navigate("summary")}
          >
            Next
          </Button>
        </>
      ) : (
        <MobileSummarySetup key={`summary-${status.user_id}`} />
      )}
      {current !== "profile" ? (
        <Button
          accessibilityLabel={
            current === "kyc"
              ? "Back to Profile"
              : current === "security"
                ? status.capabilities?.kyc
                  ? "Back to KYC"
                  : "Back to Profile"
                : "Back to Security"
          }
          fullWidth
          variant="outline"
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
        >
          Back
        </Button>
      ) : null}
      {(error ?? session.error) ? (
        <InlineAlert message={error ?? session.error ?? ""} tone="danger" />
      ) : null}
      <SetupHelp
        busy={busy}
        onExit={() => {
          void leave(session.logout);
        }}
        onCancel={() => {
          void leave(session.clearLocal);
        }}
      />
    </OnboardingScreen>
  );
}
