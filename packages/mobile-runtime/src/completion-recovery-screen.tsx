import { ApiError } from "@undugu/api";
import type { CompletionRecoveryView } from "@undugu/contracts";
import { useEffect, useRef, useState } from "react";
import { Button } from "@uvse/nativekit/components/buttons";
import {
  SessionPasswordField as PasswordField,
  SessionTOTPInput as TOTPInput,
} from "./session-activity";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { BrandHeader } from "@uvse/nativekit/components/people";
import { AppState, ScrollView, View } from "react-native";
import { useMobileSession } from "./session";
import { OnboardingFeedback } from "./onboarding-chrome";

export function MobileCompletionRecoveryScreen() {
  const session = useMobileSession();
  const [challenge, setChallenge] = useState<CompletionRecoveryView | null>(
    null,
  );
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const mounted = useRef(false);
  const generation = useRef(0);
  useEffect(() => {
    mounted.current = true;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active") return;
      generation.current += 1;
      setPassword("");
      setCode("");
      setChallenge(null);
      setBusy(false);
    });
    return () => {
      mounted.current = false;
      generation.current += 1;
      clearInterval(timer);
      listener.remove();
    };
  }, []);
  async function run(command: (isCurrent: () => boolean) => Promise<void>) {
    const epoch = ++generation.current;
    const current = () => mounted.current && generation.current === epoch;
    setBusy(true);
    setError(null);
    try {
      await command(current);
    } catch (failure) {
      if (current()) {
        if (failure instanceof ApiError && [401, 403].includes(failure.status))
          setChallenge(null);
        setError(
          failure instanceof ApiError
            ? failure.message
            : "Unable to recover the session. Please retry.",
        );
      }
    } finally {
      if (current()) {
        setPassword("");
        setCode("");
        setBusy(false);
      }
    }
  }
  const challengeExpired =
    !!challenge && Date.parse(challenge.expires_at) <= now;
  const feedbackMessage =
    error ??
    session.error ??
    (challengeExpired
      ? "This recovery challenge expired. Start a new recovery request."
      : null);
  const feedbackTone = error || session.error ? "danger" : "warning";
  return (
    <Surface level="canvas" style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          gap: 20,
          padding: 24,
          paddingBottom: 48,
          paddingTop: 36,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <BrandHeader
          compact
          identity={{
            name:
              session.audience === "admin"
                ? "Undugu Vero Admin"
                : "Undugu Vero Client",
            tagline:
              session.audience === "admin"
                ? "Secure recovery for invited staff."
                : "Secure recovery for community members.",
          }}
        />
        <OnboardingFeedback message={feedbackMessage} tone={feedbackTone} />
        <View style={{ gap: 8 }}>
          <NKText accessibilityRole="header" variant="title">
            Recover account confirmation
          </NKText>
          <NKText tone="muted">
            If setup completed but its response was lost, use your password and
            a new authenticator code to recover the initial authorized session.
          </NKText>
        </View>
        <OnboardingFeedback
          message="This recovery is available for ten minutes after confirmation. It does not repeat account activation."
          tone="info"
        />
        {challenge ? (
          <>
            <TOTPInput
              label="New authenticator code"
              value={code}
              onChange={(value) =>
                setCode(value.replace(/[^0-9]/g, "").slice(0, 6))
              }
              disabled={busy}
              length={6}
            />
            <Button
              disabled={
                busy ||
                !/^[0-9]{6}$/.test(code) ||
                Date.parse(challenge.expires_at) <= now
              }
              loading={busy}
              fullWidth
              onPress={() => {
                void run(async () => {
                  await session.finishCompletionRecovery(challenge, code);
                });
              }}
            >
              Recover authorized session
            </Button>
            <Button
              disabled={busy}
              variant="secondary"
              fullWidth
              onPress={() => {
                setChallenge(null);
                setCode("");
              }}
            >
              Start a new recovery request
            </Button>
          </>
        ) : (
          <>
            <PasswordField
              label="Account password"
              value={password}
              onChangeText={setPassword}
              autoComplete="current-password"
              editable={!busy}
            />
            <Button
              disabled={busy || !password}
              loading={busy}
              fullWidth
              onPress={() => {
                void run(async (current) => {
                  const result = await session.startCompletionRecovery(password);
                  if (result && current()) setChallenge(result);
                });
              }}
            >
              Verify password for recovery
            </Button>
          </>
        )}
        <Button
          disabled={busy}
          variant="secondary"
          fullWidth
          onPress={() => {
            void run(async () => {
              await session.retrySetup();
            });
          }}
        >
          Check whether setup is still pending
        </Button>
        <Button
          disabled={busy}
          variant="secondary"
          fullWidth
          onPress={() => {
            void session.clearLocal();
          }}
        >
          Remove setup session from this device
        </Button>
      </ScrollView>
    </Surface>
  );
}
