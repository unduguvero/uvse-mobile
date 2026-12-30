import { LegalMarkdown } from "./legal-markdown";
import { ApiError } from "@undugu/api";
import {
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  CircleCheck,
  Eye,
  LockKeyhole,
  Mail,
  ShieldCheck,
  UserRound,
} from "lucide-react-native";
import type {
  ChallengeResponse,
  InvitationView,
  LegalAcceptance,
  LegalDocumentView,
} from "@undugu/contracts";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { AppState, Linking, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon } from "@uvse/nativekit-icons";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert, LoadingScreen } from "@uvse/nativekit/components/feedback";
import {
  Card,
  NKText,
  Surface,
} from "@uvse/nativekit/components/layouts";
import { Accordion } from "@uvse/nativekit/components/people";
import { useNativeKitTheme } from "@uvse/nativekit/providers";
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
import { MobileSecuritySetup } from "./security-setup";
import {
  OnboardingBrandBar,
  OnboardingCheckbox,
  OnboardingField,
  OnboardingFeedback,
  type OnboardingFeedbackHandler,
  type OnboardingFeedbackTone,
  OnboardingNote,
  OnboardingProgressHeader,
  OnboardingSectionLabel,
} from "./onboarding-chrome";

function OnboardingScreen({
  children,
  footer,
  screenKey,
}: {
  children: ReactNode;
  footer?: ReactNode;
  screenKey?: string;
}) {
  const insets = useSafeAreaInsets();
  const theme = useNativeKitTheme();
  return (
    <Surface level="canvas" style={{ flex: 1 }}>
      <ScrollView
        key={screenKey}
        style={{ flex: 1 }}
        contentContainerStyle={{
          flexGrow: 1,
          gap: 16,
          paddingHorizontal: 14,
          paddingBottom: 12,
          paddingTop: 8 + insets.top,
        }}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
      {footer ? (
        <View
          style={{
            paddingHorizontal: 14,
            paddingTop: 8,
            paddingBottom: Math.max(8, insets.bottom),
            borderTopWidth: 1,
            borderTopColor: theme.colors.border,
            backgroundColor: theme.colors.canvas,
          }}
        >
          {footer}
        </View>
      ) : null}
    </Surface>
  );
}

function OnboardingBrand({ audience }: { audience: "admin" | "client" }) {
  return <OnboardingBrandBar audience={audience} />;
}

function ScreenHeading({
  title,
  subtitle,
}: {
  title: string;
  subtitle?: string;
}) {
  return (
    <View style={{ gap: 6 }}>
      <NKText
        accessibilityRole="header"
        style={{ fontSize: 25, lineHeight: 30, letterSpacing: -0.55 }}
        variant="title"
      >
        {title}
      </NKText>
      {subtitle ? (
        <NKText style={{ fontSize: 12, lineHeight: 18 }} tone="muted">
          {subtitle}
        </NKText>
      ) : null}
    </View>
  );
}

function SetupHelp({
  busy,
  onCancel,
  onExit,
}: {
  busy: boolean;
  onCancel?: () => void;
  onExit?: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  return (
    <Accordion
      open={expanded}
      onOpenChange={setExpanded}
      title={expanded ? "Hide help" : "Need help?"}
    >
      <View style={{ gap: 12 }}>
        <OnboardingNote>
          Continue with the invitation and email address provided by your organization. Setup progress can be resumed on this device.
        </OnboardingNote>
        {onExit ? (
          <Button disabled={busy} fullWidth loading={busy} onPress={onExit} tone="neutral" variant="outline">
            Exit setup
          </Button>
        ) : null}
        {onCancel ? (
          <Button disabled={busy} fullWidth onPress={onCancel} tone="neutral" variant="outline">
            Cancel setup on this device
          </Button>
        ) : null}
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
        <Button fullWidth onPress={onRetry} tone="neutral" variant="outline">
          Retry loading legal documents
        </Button>
      </View>
    );
  }
  if (isLoading || documents.length === 0) {
    return <InlineAlert message="Loading current legal documents…" />;
  }
  return (
    <Card padding="md" variant="outlined">
      <View style={{ gap: 12 }}>
        <ScreenHeading
          title="Review and accept"
          subtitle="Read each current document before continuing."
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
            <View key={key} style={{ gap: 6 }}>
              <NKText tone="muted" variant="caption">
                Version {document.version}
                {expanded ? ` · Published ${effectiveDateLabel}` : ""}
              </NKText>
              <OnboardingCheckbox
                checked={accepted}
                label={`I accept the ${document.title}, version ${document.version}`}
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
              <Accordion
                open={expanded}
                onOpenChange={(open) =>
                  setExpandedDocument(open ? key : null)
                }
                title={`${expanded ? "Close" : "Read"} ${document.title}`}
              >
                <LegalMarkdown content={document.content} />
              </Accordion>
            </View>
          );
        })}
      </View>
    </Card>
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
      <OnboardingFeedback message={error ?? session.error} />
      <OnboardingField
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        label="Email address"
        onChangeText={setEmail}
        value={email}
      />
      <OnboardingField
        autoComplete="current-password"
        label="Password"
        onChangeText={setPassword}
        placeholder="Enter your password"
        secureTextEntry
        value={password}
      />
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
function ProfileEditor({
  onFeedback,
  onContinue,
}: {
  onFeedback?: OnboardingFeedbackHandler;
  onContinue: () => void;
}) {
  const session = useMobileSession();
  const theme = useNativeKitTheme();
  const profile =
    session.state.kind === "continuation"
      ? session.state.status?.profile
      : null;
  const [firstName, setFirstName] = useState(profile?.first_name ?? "");
  const [lastName, setLastName] = useState(profile?.last_name ?? "");
  const [phone, setPhone] = useState(profile?.phone ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const savedFirst = profile?.first_name;
  const savedLast = profile?.last_name;
  const savedPhone = profile?.phone;
  useEffect(() => {
    setFirstName(savedFirst ?? "");
    setLastName(savedLast ?? "");
    setPhone(savedPhone ?? "");
  }, [savedFirst, savedLast, savedPhone]);
  useEffect(() => {
    onFeedback?.(error);
  }, [error, onFeedback]);
  const valid =
    !!firstName.trim() &&
    !!lastName.trim() &&
    /^\+[1-9][0-9]{7,14}$/.test(phone);
  const unchanged =
    !!profile &&
    firstName.trim() === profile.first_name &&
    lastName.trim() === profile.last_name &&
    phone === profile.phone;
  async function save() {
    if (unchanged) {
      onContinue();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await session.saveProfile({
        first_name: firstName.trim(),
        middle_name: profile?.middle_name ?? null,
        last_name: lastName.trim(),
        phone,
        expected_revision: profile?.revision ?? 0,
      });
      onContinue();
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
        title="Make it yours."
        subtitle="Your profile helps members recognize you in the right workspace."
      />
      {profile && unchanged ? <OnboardingNote>Profile saved</OnboardingNote> : null}
      {profile ? (
        <OnboardingNote>{`Invitation verified · ${profile.email}`}</OnboardingNote>
      ) : null}
      <Card
        testID="profile-details-card"
        padding="md"
        variant="outlined"
      >
        <View style={{ gap: 16 }}>
          <OnboardingSectionLabel icon={UserRound}>PERSONAL DETAILS</OnboardingSectionLabel>
          <OnboardingField
            editable={!busy}
            label="First name"
            value={firstName}
            onChangeText={setFirstName}
            maxLength={80}
            autoComplete="given-name"
          />
          <OnboardingField
            editable={!busy}
            label="Last name"
            value={lastName}
            onChangeText={setLastName}
            maxLength={80}
            autoComplete="family-name"
          />
          <OnboardingField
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
      <OnboardingNote>Use an international phone number beginning with + and the country code.</OnboardingNote>
      {error && !onFeedback ? <InlineAlert message={error} tone="danger" /> : null}
      <Button
        accessibilityLabel="Save profile"
        disabled={!valid || unchanged}
        fullWidth
        loading={busy}
        trailing={<Icon component={ChevronRight} color={theme.colors.onPrimary} size={16} />}
        onPress={() => {
          void save();
        }}
      >
        Continue
      </Button>
      {error ? (
        <Button
          fullWidth
          loading={busy}
          tone="neutral"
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
        <OnboardingNote>Security enrollment is still being prepared. Your account remains pending.</OnboardingNote>
      ) : null}
    </>
  );
}

function AdminEmailVerification({ verification, busy, run }: {
  verification: ChallengeResponse | null;
  busy: boolean;
  run: (command: () => Promise<unknown>) => Promise<void>;
}) {
  const session = useMobileSession();
  const [code, setCode] = useState("");
  const pending = useRef(false);
  const challengeId = verification?.challenge_id;
  const canConfirm = !!verification && verification.attempts_remaining > 0 &&
    Date.parse(verification.expires_at) > Date.now();
  const cooldown = verification?.retry_after_seconds ?? 0;

  useEffect(() => {
    setCode("");
  }, [challengeId]);
  useEffect(() => {
    const listener = AppState.addEventListener("change", (state) => {
      if (state !== "active") setCode("");
    });
    return () => listener.remove();
  }, []);

  async function act(command: () => Promise<unknown>) {
    if (busy || pending.current) return;
    pending.current = true;
    setCode("");
    try {
      await run(command);
    } finally {
      pending.current = false;
    }
  }

  function confirm() {
    if (!challengeId || !canConfirm || !/^\d{6}$/.test(code)) return;
    void act(async () => {
      try {
        return await session.confirmVerification(challengeId, code);
      } catch (failure) {
        if (failure instanceof ApiError && failure.code === "verification_invalid") {
          // Read the server's remaining attempts without issuing a new code.
          await session.refresh().catch(() => undefined);
        }
        throw failure;
      }
    });
  }

  return <>
    <OnboardingSectionLabel icon={Mail}>EMAIL VERIFICATION</OnboardingSectionLabel>
    <ScreenHeading title="Verify your email." subtitle="Use the email address assigned to this Admin account." />
    {canConfirm && verification ? <>
      <OnboardingNote>{`A code was requested for your account email. Check your inbox. ${verification.attempts_remaining} attempts remaining.`}</OnboardingNote>
      <OnboardingField
        label="Email verification code"
        keyboardType="number-pad"
        autoComplete="off"
        maxLength={6}
        secureTextEntry
        editable={!busy}
        value={code}
        onChangeText={(value) => setCode(value.replace(/[^0-9]/g, "").slice(0, 6))}
      />
      <Button fullWidth loading={busy} disabled={busy || !/^\d{6}$/.test(code)} onPress={confirm}>
        Verify email
      </Button>
    </> : verification ? <OnboardingNote>This code expired or ran out of verification attempts.</OnboardingNote> : null}
    {cooldown > 0 ? <OnboardingNote>{`Wait ${cooldown} seconds from the last status check, then refresh before requesting a new code.`}</OnboardingNote> : null}
    <Button fullWidth variant={verification ? "outline" : "primary"} disabled={busy || cooldown > 0} onPress={() => void act(session.sendVerification)}>
      {verification ? "Request a new code" : "Send verification code"}
    </Button>
    <Button fullWidth variant="outline" disabled={busy} onPress={() => void act(session.refresh)}>
      Refresh verification status
    </Button>
  </>;
}

export function MobileInvitationScreen() {
  const session = useMobileSession();
  const theme = useNativeKitTheme();
  const [input, setInput] = useState("");
  const [invitation, setInvitation] = useState<InvitationView | null>(null);
  const [proof, setProof] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [documents, setDocuments] = useState<LegalDocumentView[]>([]);
  const [acceptances, setAcceptances] = useState<LegalAcceptance[]>([]);
  const [legalError, setLegalError] = useState<string | null>(null);
  const [legalLoading, setLegalLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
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
  const needsAdminEmail = session.audience === "admin" && status?.audience === "admin" &&
    status.legal_current && !status.email_verified && status.next_action === "verify_email" &&
    status.allowed_actions.includes("verify_email");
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
  const invitationStep =
    session.state.kind === "continuation"
      ? status?.legal_current === false
        ? 2
        : 3
      : invitation
        ? 2
        : 1;
  const invitationStepLabel =
    session.state.kind === "continuation"
      ? status?.legal_current === false
        ? "Password & consent"
        : needsAdminEmail ? "Verify email" : "Invitation confirmed"
      : invitation
        ? "Password & consent"
        : "Join or sign up";
  if (getOnboardingStep(status))
    return <MobileOnboardingStepScreen key={status?.user_id} />;
  if (session.state.kind === "restoring")
    return <LoadingScreen fullScreen title="Restoring setup" />;
  if (session.state.kind === "business") return <MobileBusinessHome />;
  if (session.state.kind === "completion_recovery")
    return <MobileCompletionRecoveryScreen />;
  return (
    <OnboardingScreen
      footer={(
        <SetupHelp
          busy={busy}
          onExit={session.state.kind === "continuation" ? () => void run(session.logout) : undefined}
          onCancel={session.state.kind === "continuation" ? () => void run(session.clearLocal) : undefined}
        />
      )}
    >
      <OnboardingBrand audience={session.audience} />
      <OnboardingProgressHeader
        label={invitationStepLabel}
        step={invitationStep}
      />
      <OnboardingFeedback message={error ?? legalError ?? session.error} />
      {session.state.kind === "continuation" ? (
        <>
          {!status ? (
            <>
              <OnboardingSectionLabel icon={Mail}>INVITATION</OnboardingSectionLabel>
              <ScreenHeading
                title="Your invitation starts here."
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
              <OnboardingSectionLabel icon={LockKeyhole}>ACCOUNT SETUP</OnboardingSectionLabel>
              <ScreenHeading
                title="Create your secure account."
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
          ) : needsAdminEmail ? (
            <AdminEmailVerification key={status.user_id} verification={status.verification} busy={busy} run={run} />
          ) : (
            <>
              <OnboardingSectionLabel icon={CircleCheck}>INVITATION</OnboardingSectionLabel>
              <ScreenHeading
                title={status.email_verified ? "Invitation confirmed." : "Check your invitation."}
                subtitle={status.email_verified
                  ? "Your invitation code already confirms the invited email address. You do not need a second email code."
                  : "Invitation codes are bound to the invited email address. This flow does not request email verification again."}
              />
              {!status.email_verified ? (
                <OnboardingNote>Ask your organization administrator for an invitation issued to this email address.</OnboardingNote>
              ) : null}
              <Button fullWidth loading={busy} onPress={() => void run(session.refresh)}>Refresh setup</Button>
            </>
          )}
        </>
      ) : (
        <>
          <OnboardingSectionLabel icon={Mail}>INVITATION</OnboardingSectionLabel>
          <ScreenHeading
            title={
              invitation
                ? "Create your secure account."
                : "Your invitation starts here."
            }
            subtitle={
              invitation
                ? `Set a password and accept the current documents to join ${invitation.scope_name}.`
                : "Use the invitation shared by your group or organization administrator. Membership is invite-only."
            }
          />
          {!invitation ? (
            <>
              <Card padding="md" variant="outlined">
                <View style={{ gap: 12 }}>
                  <OnboardingField
                    autoCapitalize="none"
                    autoCorrect={false}
                    label="Invitation code or token"
                    accessibilityLabel="Invitation link or proof"
                    onChangeText={setInput}
                    value={input}
                    placeholder="Paste the code or link"
                    maxLength={180}
                    editable={!busy}
                  />
                  <OnboardingNote>Only an authorized invitation can grant access to the real application.</OnboardingNote>
                </View>
              </Card>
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
                    if (resolved.audience !== session.audience || !resolved.assigned_email)
                      throw new Error("This invitation could not be verified. Request a current invitation from your administrator.");
                    setInvitation(resolved);
                    setProof(nextProof);
                    setInput("");
                  });
                }}
              >
                Continue
              </Button>
            </>
          ) : (
            <>
              <Card padding="md" variant="outlined">
                <View style={{ gap: 14 }}>
                  <OnboardingField
                    label="Invitation email address"
                    accessibilityState={{ disabled: true }}
                    editable={false}
                    value={invitation.assigned_email ?? ""}
                  />
                  <OnboardingField
                    autoCapitalize="none"
                    autoComplete="new-password"
                    keyboardType="default"
                    label="Create password"
                    accessibilityLabel="Password (8–128 characters)"
                    maxLength={128}
                    onChangeText={setPassword}
                    secureTextEntry={!showPasswords}
                    value={password}
                  />
                  <OnboardingField
                    autoCapitalize="none"
                    autoComplete="new-password"
                    keyboardType="default"
                    label="Confirm password"
                    maxLength={128}
                    onChangeText={setConfirm}
                    secureTextEntry={!showPasswords}
                    value={confirm}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={showPasswords ? "Hide passwords" : "Show passwords"}
                    accessibilityState={{ expanded: showPasswords }}
                    onPress={() => setShowPasswords((shown) => !shown)}
                    style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 28 }}
                  >
                    <Eye color={theme.colors.primary} size={14} />
                    <NKText style={{ color: theme.colors.primary, fontSize: 10, lineHeight: 14 }} variant="label">
                      {showPasswords ? "Hide passwords" : "Show passwords"}
                    </NKText>
                  </Pressable>
                  <OnboardingNote>Use at least 8 characters.</OnboardingNote>
                </View>
              </Card>
              {legal}
              <View style={{ flexDirection: "row", gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <Button
                    accessibilityLabel="Back to invitation"
                    disabled={busy}
                    fullWidth
                    leading={<Icon component={ChevronLeft} color={theme.colors.primary} size={16} />}
                    onPress={() => {
                      setInvitation(null);
                      setProof(null);
                      setPassword("");
                      setConfirm("");
                      setAcceptances([]);
                      requestRef.current = null;
                    }}
                    tone="neutral"
                    variant="outline"
                  >Back</Button>
                </View>
                <View style={{ flex: 2 }}>
                  <Button
                    accessibilityLabel="Create account"
                    disabled={
                      !proof ||
                      password.length < 8 ||
                      password.length > 128 ||
                      password !== confirm ||
                      !accepted
                    }
                    fullWidth
                    loading={busy}
                    trailing={<Icon component={ChevronRight} color={theme.colors.onPrimary} size={16} />}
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
                  >Continue securely</Button>
                </View>
              </View>
            </>
          )}
        </>
      )}
    </OnboardingScreen>
  );
}

/** One current step per screen; current API gates always bound presentation choices. */
export function MobileOnboardingStepScreen({
  step,
  onNavigateStep,
}: {
  step?: OnboardingStep;
  onNavigateStep?: (step: OnboardingStep) => void;
} = {}) {
  const session = useMobileSession();
  const theme = useNativeKitTheme();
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
  const [stepFeedback, setStepFeedback] = useState<{
    message: string;
    tone: OnboardingFeedbackTone;
  } | null>(null);
  const reportStepFeedback = useCallback<OnboardingFeedbackHandler>(
    (message, tone = "danger") => {
      setStepFeedback(message ? { message, tone } : null);
    },
    [],
  );
  const canonical = getOnboardingStep(status);
  const selected = step ?? localStep ?? canonical;
  const current = selected ? getAllowedOnboardingStep(status, selected) : null;
  useEffect(() => {
    setError(null);
    setStepFeedback(null);
  }, [current]);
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
  const securityReady =
    !!status.gates.totp_verified &&
    !!status.gates.recovery_codes_acknowledged &&
    !!status.gates.wallet_pin_configured &&
    !!status.capabilities?.complete;
  const progressStep = current === "profile" ? 4 : current === "security" ? 5 : 6;
  const progressLabel = current === "profile" ? "Your profile" : current === "security" ? "Account security" : "Review";
  const profileSectionLabel = session.audience === "admin" ? "ADMIN PROFILE" : "MEMBER PROFILE";
  return (
    <OnboardingScreen
      screenKey={current}
      footer={(
        <SetupHelp
          busy={busy}
          onExit={() => {
            void leave(session.logout);
          }}
          onCancel={() => {
            void leave(session.clearLocal);
          }}
        />
      )}
    >
      <OnboardingBrand audience={session.audience} />
      <OnboardingProgressHeader
        label={progressLabel}
        step={progressStep}
        testID="onboarding-progress-card"
      />
      <OnboardingFeedback
        message={error ?? stepFeedback?.message ?? session.error}
        tone={error || session.error ? "danger" : stepFeedback?.tone}
      />
      <OnboardingSectionLabel
        icon={current === "profile" ? UserRound : current === "security" ? ShieldCheck : ClipboardList}
      >
        {current === "profile"
          ? profileSectionLabel
          : current === "security"
            ? "MFA PROTECTION"
            : "FINAL REVIEW"}
      </OnboardingSectionLabel>
      {current === "profile" ? (
        <ProfileEditor
          onFeedback={reportStepFeedback}
          onContinue={() => navigate("security")}
        />
      ) : current === "security" ? (
        <>
          {status.capabilities?.totp ? (
            <MobileSecuritySetup key={status.user_id} onFeedback={reportStepFeedback} />
          ) : (
            <OnboardingNote>Security setup is not available yet. Your account remains pending.</OnboardingNote>
          )}
        </>
      ) : (
        <MobileSummarySetup
          key={`summary-${status.user_id}`}
          onBack={() => navigate("security")}
          onFeedback={reportStepFeedback}
        />
      )}
      {current === "security" ? (
        <View style={{ flexDirection: "row", gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Button
              accessibilityLabel="Back to Profile"
              fullWidth
              leading={<Icon component={ChevronLeft} color={theme.colors.primary} size={16} />}
              tone="neutral"
              variant="outline"
              onPress={() => navigate("profile")}
            >Back</Button>
          </View>
          <View style={{ flex: 2 }}>
            <Button
              accessibilityLabel="Continue to Summary"
              disabled={!securityReady}
              fullWidth
              trailing={<Icon component={ChevronRight} color={theme.colors.onPrimary} size={16} />}
              onPress={() => navigate("summary")}
            >Next</Button>
          </View>
        </View>
      ) : null}
    </OnboardingScreen>
  );
}
