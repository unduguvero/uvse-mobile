import { LegalMarkdown } from "./legal-markdown";
import { ApiError } from "@undugu/api";
import type {
  AuthenticatedSessionResponse,
  ContextChoice,
  LegalAcceptance,
  LegalDocumentView,
  LoginPreviewResponse,
  SelectedContext,
} from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { Icon } from "@uvse/nativekit-icons";
import { InlineAlert } from "@uvse/nativekit/components/feedback";
import {
  RadioGroup,
  CheckboxField,
} from "@uvse/nativekit/components/inputs";
import { Card, NKText, Surface } from "@uvse/nativekit/components/layouts";
import { Accordion } from "@uvse/nativekit/components/people";
import { useNativeKitTheme } from "@uvse/nativekit/providers";
import { ChevronRight, KeyRound, ShieldCheck, UsersRound } from "lucide-react-native";
import { useEffect, useRef, useState, type ComponentProps } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useMobileSession } from "./session";
import { setFactorRecoveryEmail } from "./factor-recovery-draft";
import {
  SessionTextInput as TextInput,
  SessionTOTPInput as TOTPInput,
} from "./session-activity";

type Stage = "credentials" | "authenticator" | "workspace" | "password_reset";

type CompactLoginFieldProps = ComponentProps<typeof TextInput> & {
  label: string;
};

function CompactLoginField({ label, ...props }: CompactLoginFieldProps) {
  const theme = useNativeKitTheme();
  const [focused, setFocused] = useState(false);
  const { onBlur, onFocus } = props;
  return (
    <View style={{ gap: 6 }}>
      <NKText
        style={{ color: theme.colors.foreground, fontSize: 10, lineHeight: 12 }}
        variant="label"
      >
        {label}
      </NKText>
      <View
        style={{
          height: 40,
          justifyContent: "center",
          paddingHorizontal: 12,
          borderWidth: 1,
          borderRadius: 10,
          borderColor: focused ? theme.colors.focus : theme.colors.border,
          backgroundColor: theme.colors.surface,
        }}
      >
        <TextInput
          {...props}
          accessibilityLabel={label}
          autoCorrect={false}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          placeholderTextColor={theme.colors.muted}
          style={[
            {
              minHeight: 36,
              paddingVertical: 0,
              color: theme.colors.foreground,
              fontFamily: theme.typography.body,
              fontSize: 12,
              lineHeight: 16,
            },
            props.style,
          ]}
        />
      </View>
    </View>
  );
}

function ReturningLoginHero({
  audience,
  stage,
}: {
  audience: "admin" | "client";
  stage: Stage;
}) {
  const theme = useNativeKitTheme();
  const copy =
    stage === "credentials"
      ? {
          eyebrow: "SECURE SIGN IN",
          subtitle:
            audience === "admin"
              ? "Access your organization workspace securely."
              : "Access your community securely.",
          title: "Welcome back.",
        }
      : stage === "password_reset"
        ? {
            eyebrow: "PASSWORD RESET",
            subtitle: "Enter the one-time code sent to your verified email.",
            title: "Reset your password",
          }
        : stage === "authenticator"
        ? {
            eyebrow: "AUTHENTICATOR CHECK",
            subtitle: "Enter your six-digit code to continue.",
            title: "Verify it’s you",
          }
        : {
            eyebrow: "YOUR ACCESS",
            subtitle: "Continue with a role and scope assigned to you.",
            title: "Choose your workspace",
          };
  return (
    <View style={{ gap: 18 }}>
      <View
        style={{
          width: 54,
          height: 54,
          alignItems: "center",
          justifyContent: "center",
          borderRadius: 18,
          backgroundColor: theme.colors.secondary,
        }}
      >
        <Icon
          component={stage === "authenticator" ? KeyRound : stage === "workspace" ? UsersRound : ShieldCheck}
          color={theme.colors.onSecondary}
          size={24}
        />
      </View>
      <View style={{ gap: 8 }}>
        <NKText style={{ fontSize: 10, lineHeight: 12, letterSpacing: 0.8 }} variant="label" tone="success">
          {copy.eyebrow}
        </NKText>
        <NKText
          accessibilityRole="header"
          style={{ fontSize: 28, lineHeight: 34, letterSpacing: -0.6 }}
          variant="title"
        >
          {copy.title}
        </NKText>
        <NKText style={{ fontSize: 12, lineHeight: 18 }} tone="muted">
          {copy.subtitle}
        </NKText>
      </View>
    </View>
  );
}

function MultiFactorNotice() {
  const theme = useNativeKitTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        minHeight: 98,
        padding: 18,
        borderRadius: 16,
        backgroundColor: theme.colors.secondary,
        borderWidth: 1,
        borderColor: theme.colors.border,
      }}
    >
      <View
        style={{
          width: 36,
          height: 36,
          alignItems: "center",
          justifyContent: "center",
          borderRadius: 13,
          backgroundColor: theme.colors.surface,
        }}
      >
        <Icon component={KeyRound} color={theme.colors.primary} size={20} />
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <NKText style={{ fontSize: 12, lineHeight: 15 }} variant="label">
          Multi-factor protection
        </NKText>
        <NKText style={{ fontSize: 12, lineHeight: 17 }} tone="muted">
          Your authenticator confirms sensitive access and actions.
        </NKText>
      </View>
    </View>
  );
}

function sameContext(
  left: SelectedContext | null,
  right: SelectedContext | null,
) {
  return left?.kind === right?.kind && left?.id === right?.id;
}

function safeFailure(failure: unknown) {
  return failure instanceof ApiError
    ? failure.message
    : "Unable to connect. Please retry.";
}

function validPreview(value: LoginPreviewResponse, audience: string) {
  return (
    value.audience === audience &&
    /^[0-9a-f-]{36}$/i.test(value.user_id) &&
    Number.isFinite(Date.parse(value.expires_at)) &&
    Date.parse(value.expires_at) > Date.now() &&
    Array.isArray(value.contexts) &&
    value.contexts.every(
      (choice) =>
        /^[0-9a-f-]{36}$/i.test(choice.reference.id) &&
        (audience === "client"
          ? choice.reference.kind === "membership"
          : choice.reference.kind === "admin_assignment" ||
            choice.reference.kind === "platform_grant"),
    ) &&
    Array.isArray(value.missing_gates) &&
    Array.isArray(value.legal_documents)
  );
}

function contextKey(context: SelectedContext | null) {
  return context ? `${context.kind}:${context.id}` : "";
}

function LoginLegalConsent({
  documents,
  onChange,
  value,
}: {
  documents: LegalDocumentView[];
  onChange: (nextValue: LegalAcceptance[]) => void;
  value: LegalAcceptance[];
}) {
  const [expandedDocument, setExpandedDocument] = useState<string | null>(null);
  return (
    <View style={{ gap: 12 }}>
      {documents.map((document) => {
        const key = `${document.id}:${document.document_type}:${document.version}:${document.content_hash}`;
        const expanded = expandedDocument === key;
        const accepted = value.some(
          (item) =>
            item.accepted &&
            item.document_id === document.id &&
            item.document_type === document.document_type &&
            item.version === document.version &&
            item.content_hash === document.content_hash,
        );
        return (
          <Card key={key} padding="md" variant="outlined">
            <View style={{ gap: 10 }}>
              <NKText accessibilityRole="header" variant="heading">
                {document.title}
              </NKText>
              <NKText variant="caption" tone="muted">
                Version {document.version}
              </NKText>
              <Accordion
                onOpenChange={(open) => setExpandedDocument(open ? key : null)}
                open={expanded}
                title={`${expanded ? "Hide" : "Read"} ${document.title}`}
              >
                <LegalMarkdown content={document.content} />
              </Accordion>
              <CheckboxField
                checked={accepted}
                description="Required before sign-in can finish."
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

export function MobileReturningLogin({
  onBack,
  onJoin,
  onResumeSetup,
  onRecovery,
  onAuthenticated,
  onFormerMemberReceipts,
  onFormerMemberPasswordReset,
}: {
  onBack: () => void;
  onJoin: () => void;
  onResumeSetup: () => void;
  onRecovery: () => void;
  onAuthenticated: () => void;
  onFormerMemberReceipts?: () => void;
  onFormerMemberPasswordReset?: () => void;
}) {
  const session = useMobileSession();
  const audience = session.audience;
  const insets = useSafeAreaInsets();
  const theme = useNativeKitTheme();
  const [stage, setStage] = useState<Stage>("credentials");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [resetCode, setResetCode] = useState("");
  const [resetPassword, setResetPassword] = useState("");
  const [confirmResetPassword, setConfirmResetPassword] = useState("");
  const [resetChallengeId, setResetChallengeId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [challengeToken, setChallengeToken] = useState<string | null>(null);
  const [proofToken, setProofToken] = useState<string | null>(null);
  const [preview, setPreview] = useState<LoginPreviewResponse | null>(null);
  const [choices, setChoices] = useState<ContextChoice[]>([]);
  const [selected, setSelected] = useState<SelectedContext | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [acceptances, setAcceptances] = useState<LegalAcceptance[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resumeAvailable, setResumeAvailable] = useState(false);
  const operation = useRef(0);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      operation.current += 1;
    };
  }, []);

  function current(ticket: number) {
    return mounted.current && operation.current === ticket;
  }

  async function run(command: (ticket: number) => Promise<void>) {
    if (busy) return;
    const ticket = ++operation.current;
    setBusy(true);
    setError(null);
    setNotice(null);
    setResumeAvailable(false);
    try {
      await command(ticket);
    } catch (failure) {
      if (current(ticket)) {
        setError(safeFailure(failure));
        setResumeAvailable(
          failure instanceof ApiError && failure.code === "login_denied",
        );
      }
    } finally {
      if (current(ticket)) setBusy(false);
    }
  }

  function acceptPreview(
    nextProof: string,
    value: LoginPreviewResponse,
    append: boolean,
  ) {
    if (!validPreview(value, audience))
      throw new Error("The sign-in response is invalid or has expired.");
    setProofToken(nextProof);
    setPreview(value);
    setChoices((previous) => {
      const incoming = append
        ? [...previous, ...value.contexts]
        : value.contexts;
      const unique = new Map(
        incoming.map((choice) => [
          `${choice.reference.kind}:${choice.reference.id}`,
          choice,
        ]),
      );
      return [...unique.values()];
    });
    setSelected((previous) => {
      if (
        previous &&
        value.contexts.some((item) => sameContext(item.reference, previous))
      )
        return previous;
      const preferred = value.selected_context ?? value.preferred_context;
      return value.contexts.some((item) =>
        sameContext(item.reference, preferred),
      )
        ? preferred
        : append
          ? previous
          : null;
    });
    setCursor(value.next_cursor);
    setAcceptances([]);
    setStage("workspace");
  }

  const legalReady =
    preview?.missing_gates.includes("current_legal") !== true ||
    (preview.legal_documents.length === 2 &&
      preview.legal_documents.every((document) =>
        acceptances.some(
          (item) =>
            item.accepted &&
            item.document_id === document.id &&
            item.document_type === document.document_type &&
            item.version === document.version &&
            item.content_hash === document.content_hash,
        ),
      ));
  const incompleteGates = (preview?.missing_gates ?? []).filter(
    (gate) => gate !== "current_legal",
  );

  return (
    <Surface level="canvas" style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          gap: 12,
          paddingHorizontal: 34,
          paddingBottom: 20 + insets.bottom,
          paddingTop: 7 + insets.top,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <ReturningLoginHero audience={audience} stage={stage} />
        {error ? (
          <InlineAlert
            message={error}
            title="Sign-in could not continue"
            tone="danger"
          />
        ) : null}
        {notice ? <InlineAlert message={notice} tone="info" /> : null}

        {stage === "credentials" ? (
          <>
            <View style={{ gap: 12, marginTop: 18 }}>
              <CompactLoginField
                autoCapitalize="none"
                autoComplete="email"
                editable={!busy}
                keyboardType="email-address"
                label="Email address"
                onChangeText={setEmail}
                placeholder="you@example.com"
                value={email}
              />
              <CompactLoginField
                autoComplete="current-password"
                editable={!busy}
                label="Password"
                onChangeText={setPassword}
                placeholder="Enter your password"
                secureTextEntry
                value={password}
              />
            </View>
            <Button
              accessibilityLabel="Continue"
              disabled={!email.includes("@") || password.length === 0}
              fullWidth
              loading={busy}
              onPress={() => {
                void run(async (ticket) => {
                  const result = await session.authentication.login({
                    audience,
                    email: email.trim(),
                    password,
                  });
                  if (!current(ticket)) return;
                  if (
                    result.purpose !== "login_totp" ||
                    result.required_factor !== "totp" ||
                    typeof result.challenge_token !== "string"
                  )
                    throw new Error("The sign-in challenge was invalid.");
                  setChallengeToken(result.challenge_token);
                  setPassword("");
                  setCode("");
                  setStage("authenticator");
                });
              }}
              size="sm"
              trailing={<Icon component={ChevronRight} color={theme.colors.onPrimary} size={16} />}
            >
              Continue securely
            </Button>
            <Button
              accessibilityLabel="Forgot your password?"
              disabled={!email.includes("@") || busy}
              fullWidth
              loading={busy}
              onPress={() => {
                void run(async (ticket) => {
                  const result = await session.authentication.startPasswordReset({
                    audience,
                    email: email.trim(),
                  });
                  if (!current(ticket)) return;
                  setResetChallengeId(result.challenge_id);
                  setResetCode("");
                  setResetPassword("");
                  setConfirmResetPassword("");
                  setStage("password_reset");
                  setNotice("If this account is eligible, a reset code has been sent to its verified email.");
                });
              }}
              tone="neutral"
              variant="outline"
            >
              Forgot your password?
            </Button>
            {resumeAvailable ? (
              <Button
                fullWidth
                onPress={onResumeSetup}
                tone="neutral"
                variant="outline"
              >
                Resume setup
              </Button>
            ) : null}
            <View style={{ marginTop: 20 }}>
              <MultiFactorNotice />
            </View>
            <View style={{ gap: 8 }}>
              <NKText variant="label">New here?</NKText>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Join with an invitation"
                onPress={onJoin}
                style={{
                  minHeight: 44,
                  alignItems: "center",
                  justifyContent: "center",
                  paddingHorizontal: 16,
                  borderRadius: 12,
                  backgroundColor: theme.colors.accent,
                }}
              >
                <NKText
                  style={{ color: theme.colors.onAccent, fontWeight: "700" }}
                  variant="label"
                >
                  Join with an invitation
                </NKText>
              </Pressable>
            </View>
            {audience === "client" && onFormerMemberReceipts ? (
              <Button
                disabled={busy}
                fullWidth
                onPress={onFormerMemberReceipts}
                tone="neutral"
                variant="outline"
              >
                Former-member receipts
              </Button>
            ) : null}
            {audience === "client" && onFormerMemberPasswordReset ? (
              <Button
                disabled={busy}
                fullWidth
                onPress={onFormerMemberPasswordReset}
                tone="neutral"
                variant="outline"
              >
                Former-member password recovery
              </Button>
            ) : null}
          </>
        ) : null}

        {stage === "password_reset" ? (
          <>
            <TOTPInput
              disabled={busy}
              label="Password reset code"
              length={6}
              onChange={setResetCode}
              value={resetCode}
            />
            <CompactLoginField
              autoComplete="new-password"
              editable={!busy}
              label="New password"
              maxLength={128}
              onChangeText={setResetPassword}
              placeholder="At least 8 characters"
              secureTextEntry
              value={resetPassword}
            />
            <CompactLoginField
              autoComplete="new-password"
              editable={!busy}
              label="Confirm new password"
              maxLength={128}
              onChangeText={setConfirmResetPassword}
              placeholder="Re-enter your password"
              secureTextEntry
              value={confirmResetPassword}
            />
            <Button
              accessibilityLabel="Reset password"
              disabled={
                busy ||
                !resetChallengeId ||
                !/^\d{6}$/.test(resetCode) ||
                resetPassword.length < 8 ||
                resetPassword !== confirmResetPassword
              }
              fullWidth
              loading={busy}
              onPress={() => {
                void run(async (ticket) => {
                  await session.authentication.confirmPasswordReset({
                    challenge_id: resetChallengeId!,
                    code: resetCode,
                    new_password: resetPassword,
                  });
                  if (!current(ticket)) return;
                  setPassword("");
                  setResetCode("");
                  setResetPassword("");
                  setConfirmResetPassword("");
                  setResetChallengeId(null);
                  setStage("credentials");
                  setNotice("Password updated. Sign in with your new password.");
                });
              }}
            >
              Update password
            </Button>
            <Button
              disabled={busy}
              fullWidth
              onPress={() => {
                setResetChallengeId(null);
                setResetCode("");
                setResetPassword("");
                setConfirmResetPassword("");
                setStage("credentials");
                setNotice(null);
              }}
              tone="neutral"
              variant="outline"
            >
              Back to sign in
            </Button>
          </>
        ) : null}

        {stage === "authenticator" ? (
          <>
            <TOTPInput
              disabled={busy}
              label="Authenticator code"
              length={6}
              onChange={setCode}
              value={code}
            />
            <Button
              disabled={!/^\d{6}$/.test(code) || !challengeToken}
              fullWidth
              loading={busy}
              onPress={() => {
                void run(async (ticket) => {
                  const result = await session.authentication.proveTotp({
                    audience,
                    challenge_token: challengeToken!,
                    code,
                  });
                  if (!current(ticket)) return;
                  if (
                    result.purpose !== "login_selection" ||
                    typeof result.proof_token !== "string"
                  )
                    throw new Error("The sign-in proof was invalid.");
                  acceptPreview(result.proof_token, result.preview, false);
                  setChallengeToken(null);
                  setCode("");
                });
              }}
            >
              Verify code
            </Button>
            <Button
              fullWidth
              onPress={() => {
                setFactorRecoveryEmail(email);
                onRecovery();
              }}
              tone="neutral"
              variant="outline"
            >
              Lost your authenticator?
            </Button>
            <Button
              fullWidth
              onPress={() => {
                setChallengeToken(null);
                setCode("");
                setStage("credentials");
              }}
              tone="neutral"
              variant="outline"
            >
              Back to sign in
            </Button>
          </>
        ) : null}

        {stage === "workspace" && preview ? (
          <>
            <RadioGroup
              label="Choose your workspace"
              onChange={(value) => {
                const choice = choices.find(
                  (item) => contextKey(item.reference) === value,
                );
                if (choice) setSelected(choice.reference);
              }}
              options={choices.map((choice) => ({
                description:
                  choice.organization_kind?.replaceAll("_", " ") ??
                  "Platform scope",
                label: choice.organization_name
                  ? `${choice.organization_name} · ${choice.role.replaceAll("_", " ")}`
                  : `Platform workspace · ${choice.role.replaceAll("_", " ")}`,
                value: contextKey(choice.reference),
              }))}
              value={contextKey(selected)}
            />
            {cursor ? (
              <Button
                fullWidth
                loading={busy}
                onPress={() => {
                  void run(async (ticket) => {
                    if (!proofToken)
                      throw new Error("Sign in again to continue.");
                    const result = await session.authentication.contexts({
                      audience,
                      proof_token: proofToken,
                      cursor,
                      limit: 50,
                    });
                    if (current(ticket)) acceptPreview(proofToken, result, true);
                  });
                }}
                tone="neutral"
                variant="outline"
              >
                Load more workspaces
              </Button>
            ) : null}
            {preview.missing_gates.includes("current_legal") ? (
              <LoginLegalConsent
                documents={preview.legal_documents}
                onChange={setAcceptances}
                value={acceptances}
              />
            ) : null}
            {incompleteGates.length > 0 ? (
              <>
                <InlineAlert
                  message="Resume account setup to review the remaining required steps."
                  title="Setup required"
                  tone="warning"
                />
                <Button fullWidth onPress={onResumeSetup} variant="outline">
                  Resume setup
                </Button>
              </>
            ) : null}
            <Button
              disabled={
                !selected ||
                !proofToken ||
                !legalReady ||
                !preview.allowed_actions.includes("complete_login") ||
                incompleteGates.length > 0
              }
              fullWidth
              loading={busy}
              onPress={() => {
                void run(async (ticket) => {
                  if (!selected || !proofToken)
                    throw new Error("Choose a workspace to continue.");
                  const legal_acceptances = preview.missing_gates.includes(
                    "current_legal",
                  )
                    ? preview.legal_documents.map((document) => ({
                        document_id: document.id,
                        document_type: document.document_type,
                        version: document.version,
                        content_hash: document.content_hash,
                        accepted: true,
                      }))
                    : [];
                  const response = (await session.authentication.complete({
                    audience,
                    proof_token: proofToken,
                    context: selected,
                    legal_acceptances,
                  })) as AuthenticatedSessionResponse;
                  if (!current(ticket)) return;
                  if (response.user_id !== preview.user_id)
                    throw new Error(
                      "The workspace response did not match this account.",
                    );
                  await session.completeReturningLogin(response, preview.user_id);
                  if (current(ticket)) onAuthenticated();
                });
              }}
            >
              Continue to workspace
            </Button>
          </>
        ) : null}

        {stage === "workspace" ? (
          <Button fullWidth onPress={onBack} tone="neutral" variant="outline">
            Back
          </Button>
        ) : null}
      </ScrollView>
    </Surface>
  );
}
