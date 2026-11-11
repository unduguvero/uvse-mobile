import { ApiError } from "@undugu/api";
import type { OnboardingSummary } from "@undugu/contracts";
import { useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import {
  MobileButton,
  MobileField,
  MobileHeading,
  MobileNotice,
  useMobileTheme,
} from "@undugu/ui-kit";
import { createMobileIdempotencyKey } from "./idempotency";
import { useMobileSession } from "./session";

export function MobileSummarySetup() {
  const session = useMobileSession();
  const theme = useMobileTheme();
  const status =
    session.state.kind === "continuation" ? session.state.status : null;
  const [summary, setSummary] = useState<OnboardingSummary | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const mounted = useRef(false);
  const operation = useRef(0);
  const key = useRef<{ version: number; key: string } | null>(null);
  useEffect(() => {
    mounted.current = true;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      mounted.current = false;
      operation.current += 1;
      clearInterval(timer);
    };
  }, []);
  async function load() {
    const ticket = ++operation.current;
    setConfirmed(false);
    setError(null);
    setSummary(null);
    try {
      const result = await session.readSummary();
      if (!result || !mounted.current || operation.current !== ticket) return;
      setSummary(result);
      if (key.current?.version !== result.state_version)
        key.current = {
          version: result.state_version,
          key: createMobileIdempotencyKey(),
        };
    } catch (failure) {
      if (mounted.current && operation.current === ticket)
        setError(
          failure instanceof ApiError
            ? failure.message
            : "Unable to load your account summary. Please retry.",
        );
    }
  }
  useEffect(() => {
    void load();
  }, [status?.state_version, session.services]);
  async function run(command: () => Promise<unknown>) {
    const ticket = ++operation.current;
    setBusy(true);
    setError(null);
    try {
      await command();
    } catch (failure) {
      if (mounted.current && operation.current === ticket) {
        setConfirmed(false);
        setError(
          failure instanceof ApiError
            ? failure.message
            : "Unable to confirm your account. Please retry.",
        );
      }
    } finally {
      if (mounted.current && operation.current === ticket) setBusy(false);
    }
  }
  const fresh =
    !!status?.mfa_recent &&
    !!status.mfa_proof_expires_at &&
    Date.parse(status.mfa_proof_expires_at) > now;
  return (
    <View style={{ gap: 16 }}>
      <MobileHeading
        title="Review your account"
        subtitle="Check your profile, account placement, legal acceptance and security setup before confirming."
      />
      {summary ? (
        <>
          <MobileNotice
            message={`${summary.personal.full_name}\n${summary.personal.email}\n${summary.personal.phone}`}
          />
          <MobileNotice
            message={`${summary.account.invited_role.replaceAll("_", " ")} · ${summary.account.organization_name ?? "Platform administration"}`}
          />
          <MobileNotice
            message={`Identity documents: ${summary.kyc_status.replaceAll("_", " ")} (optional)`}
          />
          <MobileNotice message="Authenticator verified · Recovery codes acknowledged · Wallet PIN configured" />
          {summary.legal_acceptances.map((legal) => (
            <MobileNotice
              key={legal.document_id}
              message={`${legal.title} · ${legal.version} · accepted ${new Date(legal.accepted_at).toLocaleDateString()}`}
            />
          ))}
          {!fresh ? (
            <>
              <MobileField
                label="Authenticator code for confirmation"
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
                label="Verify authenticator for confirmation"
                disabled={busy || !/^[0-9]{6}$/.test(code)}
                loading={busy}
                onPress={() => {
                  void run(async () => {
                    await session.proveTotp(code);
                    setCode("");
                  });
                }}
              />
            </>
          ) : null}
          <Pressable
            accessibilityRole="checkbox"
            accessibilityLabel="I confirm these account details are correct"
            accessibilityState={{ checked: confirmed, disabled: busy }}
            disabled={busy}
            onPress={() => setConfirmed((value) => !value)}
            style={{
              padding: 16,
              borderWidth: 1,
              borderColor: theme.colors.border,
              borderRadius: 12,
            }}
          >
            <Text style={{ color: theme.colors.text }}>
              {confirmed ? "✓ " : "☐ "}I confirm these account details are
              correct
            </Text>
          </Pressable>
          <MobileButton
            label={
              session.completionPending
                ? "Retry account confirmation"
                : "Confirm and activate account"
            }
            disabled={
              busy ||
              !confirmed ||
              !fresh ||
              !summary.status.ready_for_confirmation
            }
            loading={busy}
            onPress={() => {
              if (!key.current) return;
              void run(() =>
                session.confirmSummary(summary.state_version, key.current!.key),
              );
            }}
          />
        </>
      ) : null}
      {error ? <MobileNotice message={error} tone="error" /> : null}
      <MobileButton
        label="Reload account summary"
        disabled={busy}
        variant="secondary"
        onPress={() => {
          void load();
        }}
      />
    </View>
  );
}
