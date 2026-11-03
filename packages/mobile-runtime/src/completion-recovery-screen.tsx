import { ApiError } from "@undugu/api";
import type { CompletionRecoveryView } from "@undugu/contracts";
import { useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import {
  MobileBrand,
  MobileButton,
  MobileField,
  MobileHeading,
  MobileNotice,
  MobileScreen,
} from "@undugu/ui-kit";
import { useMobileSession } from "./session";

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
  return (
    <MobileScreen>
      <MobileBrand audience={session.audience} />
      <MobileHeading
        title="Recover account confirmation"
        subtitle="If setup completed but its response was lost, use your password and a new authenticator code to recover the initial authorized session."
      />
      <MobileNotice message="This recovery is available for ten minutes after confirmation. It does not repeat account activation." />
      {challenge ? (
        <>
          <MobileField
            label="New authenticator code"
            value={code}
            onChangeText={(value) =>
              setCode(value.replace(/[^0-9]/g, "").slice(0, 6))
            }
            keyboardType="number-pad"
            autoComplete="off"
            autoCorrect={false}
            maxLength={6}
            editable={!busy}
          />
          <MobileButton
            label="Recover authorized session"
            disabled={
              busy ||
              !/^[0-9]{6}$/.test(code) ||
              Date.parse(challenge.expires_at) <= now
            }
            loading={busy}
            onPress={() => {
              void run(async () => {
                await session.finishCompletionRecovery(challenge, code);
              });
            }}
          />
          {Date.parse(challenge.expires_at) <= now ? (
            <MobileNotice message="This recovery challenge expired. Start a new recovery request." />
          ) : null}
          <MobileButton
            label="Start a new recovery request"
            disabled={busy}
            variant="secondary"
            onPress={() => {
              setChallenge(null);
              setCode("");
            }}
          />
        </>
      ) : (
        <>
          <MobileField
            label="Account password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete="current-password"
            editable={!busy}
          />
          <MobileButton
            label="Verify password for recovery"
            disabled={busy || !password}
            loading={busy}
            onPress={() => {
              void run(async (current) => {
                const result = await session.startCompletionRecovery(password);
                if (result && current()) setChallenge(result);
              });
            }}
          />
        </>
      )}
      {(error ?? session.error) ? (
        <MobileNotice message={error ?? session.error ?? ""} tone="error" />
      ) : null}
      <MobileButton
        label="Check whether setup is still pending"
        disabled={busy}
        variant="secondary"
        onPress={() => {
          void run(async () => {
            await session.retrySetup();
          });
        }}
      />
      <MobileButton
        label="Remove setup session from this device"
        disabled={busy}
        variant="secondary"
        onPress={() => {
          void session.clearLocal();
        }}
      />
    </MobileScreen>
  );
}
