import { ApiError } from "@undugu/api";
import type {
  AuthenticatedSessionResponse,
  ContextChoice,
  LegalAcceptance,
  LoginPreviewResponse,
  SelectedContext,
} from "@undugu/contracts";
import { palette, typography } from "@undugu/design-tokens";
import { useEffect, useRef, useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { Pressable, Text, View } from "react-native";
import {
  MobileBrand,
  MobileButton,
  MobileField,
  MobileLegalConsent,
  MobileNotice,
  MobileScreen,
  TaieriPattern,
  useMobileTheme,
} from "@undugu/ui-kit";
import { useMobileSession } from "./session";

type Stage = "credentials" | "authenticator" | "workspace";

function ReturningLoginHero({
  audience,
  stage,
}: {
  audience: "admin" | "client";
  stage: Stage;
}) {
  const theme = useMobileTheme();
  const copy =
    stage === "credentials"
      ? {
          eyebrow: "SECURE ACCESS",
          icon: "shield-checkmark-outline" as const,
          subtitle:
            audience === "admin"
              ? "Access your organization workspace securely."
              : "Access your community securely.",
          title: "Welcome back.",
        }
      : stage === "authenticator"
        ? {
            eyebrow: "AUTHENTICATOR CHECK",
            icon: "key-outline" as const,
            subtitle: "Enter your six-digit code to continue.",
            title: "Verify it’s you",
          }
        : {
            eyebrow: "YOUR ACCESS",
            icon: "people-outline" as const,
            subtitle: "Continue with a role and scope assigned to you.",
            title: "Choose your workspace",
          };
  return (
    <View style={{ gap: 16 }}>
      <MobileBrand audience={audience} />
      <LinearGradient
        colors={[theme.colors.cardGradientStart, theme.colors.cardGradientEnd]}
        end={{ x: 1, y: 1 }}
        start={{ x: 0, y: 0 }}
        style={{
          borderRadius: 24,
          gap: 15,
          minHeight: 164,
          overflow: "hidden",
          padding: 20,
          position: "relative",
        }}
      >
        <TaieriPattern
          accentColor={palette.sneezeweeds}
          opacity={0.12}
          primaryColor={palette.white}
          size={220}
          style={{ right: -74, top: -52 }}
        />
        <View
          style={{
            alignItems: "center",
            backgroundColor: palette.sneezeweeds,
            borderRadius: 15,
            height: 44,
            justifyContent: "center",
            width: 44,
          }}
        >
          <Ionicons color={palette.fenceGreen} name={copy.icon} size={24} />
        </View>
        <View style={{ gap: 5 }}>
          <Text
            style={{
              color: palette.sneezeweeds,
              fontFamily: typography.fonts.body,
              fontSize: 10,
              fontWeight: "800",
              letterSpacing: 1.2,
            }}
          >
            {copy.eyebrow}
          </Text>
          <Text
            accessibilityRole="header"
            style={{
              color: palette.white,
              fontFamily: typography.fonts.heading,
              fontSize: 26,
              lineHeight: 31,
            }}
          >
            {copy.title}
          </Text>
          <Text
            style={{
              color: palette.radiantDawn,
              fontFamily: typography.fonts.body,
              fontSize: 13,
              lineHeight: 19,
            }}
          >
            {copy.subtitle}
          </Text>
        </View>
      </LinearGradient>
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

export function MobileReturningLogin({
  onBack,
  onResumeSetup,
  onRecovery,
  onAuthenticated,
}: {
  onBack: () => void;
  onResumeSetup: () => void;
  onRecovery: () => void;
  onAuthenticated: () => void;
}) {
  const session = useMobileSession();
  const theme = useMobileTheme();
  const audience = session.audience;
  const [stage, setStage] = useState<Stage>("credentials");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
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
    try {
      await command(ticket);
    } catch (failure) {
      if (current(ticket)) setError(safeFailure(failure));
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
    <MobileScreen style={{ gap: 16, paddingBottom: 28, paddingTop: 24 }}>
      <ReturningLoginHero audience={audience} stage={stage} />
      {error ? <MobileNotice message={error} tone="error" /> : null}

      {stage === "credentials" ? (
        <>
          <MobileField
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            label="Email address"
            onChangeText={setEmail}
            value={email}
          />
          <MobileField
            autoCapitalize="none"
            autoComplete="current-password"
            label="Password"
            onChangeText={setPassword}
            secureTextEntry
            value={password}
          />
          <MobileButton
            disabled={!email.includes("@") || password.length === 0}
            label="Continue"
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
          />
          <MobileButton
            label="Lost your authenticator?"
            variant="secondary"
            onPress={onRecovery}
          />
        </>
      ) : null}

      {stage === "authenticator" ? (
        <>
          <MobileField
            autoComplete="off"
            autoCorrect={false}
            keyboardType="number-pad"
            label="Authenticator code"
            maxLength={6}
            onChangeText={(value) =>
              setCode(value.replace(/[^0-9]/g, "").slice(0, 6))
            }
            value={code}
          />
          <MobileButton
            disabled={!/^\d{6}$/.test(code) || !challengeToken}
            label="Verify code"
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
          />
          <MobileButton
            label="Lost your authenticator?"
            variant="secondary"
            onPress={onRecovery}
          />
          <MobileButton
            label="Back to sign in"
            onPress={() => {
              setChallengeToken(null);
              setCode("");
              setStage("credentials");
            }}
            variant="secondary"
          />
        </>
      ) : null}

      {stage === "workspace" && preview ? (
        <>
          {choices.map((choice) => {
            const active = sameContext(choice.reference, selected);
            const label = choice.organization_name
              ? `${choice.organization_name} · ${choice.role.replaceAll("_", " ")}`
              : `Platform workspace · ${choice.role.replaceAll("_", " ")}`;
            return (
              <Pressable
                accessibilityRole="radio"
                accessibilityState={{ checked: active }}
                key={`${choice.reference.kind}:${choice.reference.id}`}
                onPress={() => setSelected(choice.reference)}
                style={{
                  backgroundColor: theme.colors.surface,
                  borderColor: active
                    ? theme.colors.primary
                    : theme.colors.border,
                  borderRadius: 14,
                  borderWidth: active ? 2 : 1,
                  gap: 5,
                  padding: 16,
                }}
              >
                <Text style={{ color: theme.colors.text, fontWeight: "700" }}>
                  {label}
                </Text>
                <Text style={{ color: theme.colors.muted, fontSize: 12 }}>
                  {choice.organization_kind?.replaceAll("_", " ") ??
                    "Platform scope"}
                </Text>
              </Pressable>
            );
          })}
          {cursor ? (
            <MobileButton
              label="Load more workspaces"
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
              variant="secondary"
            />
          ) : null}
          {preview.missing_gates.includes("current_legal") ? (
            <MobileLegalConsent
              documents={preview.legal_documents}
              onChange={setAcceptances}
              value={acceptances}
            />
          ) : null}
          {incompleteGates.length > 0 ? (
            <>
              <MobileNotice message="Your account setup needs attention before sign-in can finish. Resume account setup to review the required steps." />
              <MobileButton
                label="Resume setup"
                onPress={onResumeSetup}
                variant="secondary"
              />
            </>
          ) : null}
          <MobileButton
            disabled={
              !selected ||
              !proofToken ||
              !legalReady ||
              !preview.allowed_actions.includes("complete_login") ||
              incompleteGates.length > 0
            }
            label="Continue to workspace"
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
          />
        </>
      ) : null}

      {stage === "credentials" ? (
        <MobileButton
          label="Resume setup"
          onPress={onResumeSetup}
          variant="secondary"
        />
      ) : null}
      <MobileButton label="Back" onPress={onBack} variant="secondary" />
    </MobileScreen>
  );
}
