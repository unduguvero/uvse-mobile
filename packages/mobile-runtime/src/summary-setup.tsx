import { ApiError } from "@undugu/api";
import type { OnboardingSummary } from "@undugu/contracts";
import { useEffect, useRef, useState } from "react";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert } from "@uvse/nativekit/components/feedback";
import { CheckboxField, OTPInput } from "@uvse/nativekit/components/inputs";
import { Card, Divider, NKText } from "@uvse/nativekit/components/layouts";
import { View } from "react-native";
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
  return (
    <Card
      testID={testID}
      padding="md"
      variant="outlined"
    >
      <View style={{ gap: 12 }}>
        <NKText variant="heading">{title}</NKText>
        {rows.map(({ label, value }) => (
          <View key={label} style={{ gap: 10 }}>
            <Divider />
            <View
              style={{
                flexDirection: "row",
                gap: 12,
                justifyContent: "space-between",
              }}
            >
              <NKText style={{ flex: 1 }} tone="muted" variant="caption">
                {label}
              </NKText>
              <NKText
                style={{ flex: 1.2, textAlign: "right" }}
                variant="label"
              >
                {value}
              </NKText>
            </View>
          </View>
        ))}
      </View>
    </Card>
  );
}

export function MobileSummarySetup() {
  const session = useMobileSession();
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
      <View style={{ gap: 8 }}>
        <NKText accessibilityRole="header" variant="title">
          Review your account
        </NKText>
        <NKText tone="muted">
          Check your profile, account placement, legal acceptance and security
          setup before confirming.
        </NKText>
      </View>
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
              <OTPInput
                label="Authenticator code for confirmation"
                value={code}
                onChange={(value) =>
                  setCode(value.replace(/[^0-9]/g, "").slice(0, 6))
                }
                length={6}
                disabled={busy}
              />
              <Button
                disabled={busy || !/^[0-9]{6}$/.test(code)}
                loading={busy}
                fullWidth
                onPress={() => {
                  void run(async () => {
                    await session.proveTotp(code);
                    setCode("");
                  });
                }}
              >
                Verify authenticator for confirmation
              </Button>
            </>
          ) : null}
          <CheckboxField
            checked={confirmed}
            label="I confirm these account details are correct"
            description="Confirm your profile, membership, legal acceptance and security details."
            disabled={busy}
            onChange={setConfirmed}
          />
          <Button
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
          >
            {session.completionPending
              ? "Retry account confirmation"
              : "Confirm and activate account"}
          </Button>
        </>
      ) : null}
      {error ? <InlineAlert message={error} tone="danger" /> : null}
      <Button
        disabled={busy}
        fullWidth
        variant="secondary"
        onPress={() => {
          void load();
        }}
      >
        Reload account summary
      </Button>
    </View>
  );
}
