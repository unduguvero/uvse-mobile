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
import { InlineAlert } from "@uvse/nativekit/components/feedback";
import {
  OTPInput,
  PasswordField,
  RadioGroup,
  TextField,
  CheckboxField,
} from "@uvse/nativekit/components/inputs";
import { Card, NKText, Surface } from "@uvse/nativekit/components/layouts";
import { Accordion, BrandHeader } from "@uvse/nativekit/components/people";
import { useEffect, useRef, useState } from "react";
import { ScrollView, View } from "react-native";
import { useMobileSession } from "./session";

type Stage = "credentials" | "authenticator" | "workspace";

function ReturningLoginHero({
  audience,
  stage,
}: {
  audience: "admin" | "client";
  stage: Stage;
}) {
  const copy =
    stage === "credentials"
      ? {
          eyebrow: "SECURE ACCESS",
          subtitle:
            audience === "admin"
              ? "Access your organization workspace securely."
              : "Access your community securely.",
          title: "Welcome back.",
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
    <View style={{ gap: 16 }}>
      <BrandHeader
        identity={{
          name: audience === "admin" ? "Undugu Vero Admin" : "Undugu Vero Client",
          tagline:
            audience === "admin"
              ? "Secure access for invited staff."
              : "Secure access for community members.",
        }}
        compact
      />
      <Card padding="lg" variant="flat">
        <View style={{ gap: 8 }}>
          <NKText variant="label" tone="success">
            {copy.eyebrow}
          </NKText>
          <NKText accessibilityRole="header" variant="title">
            {copy.title}
          </NKText>
          <NKText tone="muted">{copy.subtitle}</NKText>
        </View>
      </Card>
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
                <NKText>{document.content}</NKText>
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
    <Surface level="canvas" style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          gap: 16,
          padding: 24,
          paddingBottom: 32,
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

        {stage === "credentials" ? (
          <>
            <TextField
              autoCapitalize="none"
              autoComplete="email"
              editable={!busy}
              keyboardType="email-address"
              label="Email address"
              onChangeText={setEmail}
              value={email}
            />
            <PasswordField
              autoComplete="current-password"
              editable={!busy}
              label="Password"
              onChangeText={setPassword}
              value={password}
            />
            <Button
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
            >
              Continue
            </Button>
            <Button fullWidth onPress={onRecovery} variant="outline">
              Lost your authenticator?
            </Button>
          </>
        ) : null}

        {stage === "authenticator" ? (
          <>
            <OTPInput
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
            <Button fullWidth onPress={onRecovery} variant="outline">
              Lost your authenticator?
            </Button>
            <Button
              fullWidth
              onPress={() => {
                setChallengeToken(null);
                setCode("");
                setStage("credentials");
              }}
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

        {stage === "credentials" ? (
          <Button fullWidth onPress={onResumeSetup} variant="outline">
            Resume setup
          </Button>
        ) : null}
        <Button fullWidth onPress={onBack} variant="outline">
          Back
        </Button>
      </ScrollView>
    </Surface>
  );
}
