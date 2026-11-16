import { ApiError } from "@undugu/api";
import type { OnboardingSummary } from "@undugu/contracts";
import { typography } from "@undugu/design-tokens";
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

function OnboardingSummaryCard({
  rows,
  testID,
  title,
}: {
  rows: { label: string; value: string }[];
  testID: string;
  title: string;
}) {
  const theme = useMobileTheme();
  return (
    <View
      testID={testID}
      style={{
        backgroundColor: theme.colors.surface,
        borderColor: theme.colors.border,
        borderRadius: 20,
        borderWidth: 1,
        gap: 12,
        padding: 16,
      }}
    >
      <Text
        style={{
          color: theme.colors.text,
          fontFamily: typography.fonts.body,
          fontSize: 15,
          fontWeight: "700",
        }}
      >
        {title}
      </Text>
      {rows.map(({ label, value }) => (
        <View
          key={label}
          style={{
            borderTopColor: theme.colors.border,
            borderTopWidth: 1,
            flexDirection: "row",
            gap: 12,
            justifyContent: "space-between",
            paddingTop: 10,
          }}
        >
          <Text
            style={{
              color: theme.colors.muted,
              flex: 1,
              fontFamily: typography.fonts.body,
              fontSize: 12,
            }}
          >
            {label}
          </Text>
          <Text
            style={{
              color: theme.colors.text,
              flex: 1.2,
              fontFamily: typography.fonts.body,
              fontSize: 12,
              fontWeight: "600",
              textAlign: "right",
            }}
          >
            {value}
          </Text>
        </View>
      ))}
    </View>
  );
}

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
          <OnboardingSummaryCard
            testID="summary-card-personal"
            title="Your details"
            rows={[
              { label: "Full name", value: summary.personal.full_name },
              { label: "Email", value: summary.personal.email },
              { label: "Phone", value: summary.personal.phone },
            ]}
          />
          <OnboardingSummaryCard
            testID="summary-card-membership"
            title="Membership and access"
            rows={[
              {
                label: "Role",
                value: summary.account.invited_role.replaceAll("_", " "),
              },
              {
                label: "Organization",
                value:
                  summary.account.organization_name ??
                  "Platform administration",
              },
              {
                label: "Identity documents",
                value: summary.kyc_status.replaceAll("_", " "),
              },
            ]}
          />
          <OnboardingSummaryCard
            testID="summary-card-security"
            title="Security and agreements"
            rows={[
              {
                label: "Authenticator",
                value: summary.security.totp_verified
                  ? "Verified"
                  : "Incomplete",
              },
              {
                label: "Recovery codes",
                value: summary.security.recovery_codes_acknowledged
                  ? "Saved"
                  : "Incomplete",
              },
              {
                label: "Wallet PIN",
                value: summary.security.wallet_pin_configured
                  ? "Configured"
                  : "Incomplete",
              },
              ...summary.legal_acceptances.map((legal) => ({
                label: legal.title,
                value: `${legal.version} · accepted ${new Date(legal.accepted_at).toLocaleDateString()}`,
              })),
            ]}
          />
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
