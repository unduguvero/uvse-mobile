import { ApiError } from "@undugu/api";
import type { OnboardingSummary } from "@undugu/contracts";
import { ChevronLeft, ChevronRight } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { Button } from "@uvse/nativekit/components/buttons";
import { Icon } from "@uvse/nativekit-icons";
import { InlineAlert } from "@uvse/nativekit/components/feedback";
import { SessionTOTPInput as TOTPInput } from "./session-activity";
import { Card, Divider, NKText } from "@uvse/nativekit/components/layouts";
import { useNativeKitTheme } from "@uvse/nativekit/providers";
import { View } from "react-native";
import { createMobileIdempotencyKey } from "./idempotency";
import { useMobileSession } from "./session";
import { OnboardingCheckbox, OnboardingField } from "./onboarding-chrome";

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
      <View style={{ gap: 8 }}>
        <NKText style={{ fontSize: 12, lineHeight: 16 }} variant="label">{title}</NKText>
        {rows.map(({ label, value }) => (
          <View key={label} style={{ gap: 6 }}>
            <Divider />
            <View
              style={{
                flexDirection: "row",
                gap: 12,
                justifyContent: "space-between",
              }}
            >
              <NKText style={{ flex: 1, fontSize: 10, lineHeight: 14 }} tone="muted">
                {label}
              </NKText>
              <NKText
                style={{ flex: 1.2, textAlign: "right", fontSize: 10, lineHeight: 14 }}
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

export function MobileSummarySetup({
  onBack,
  onFeedback,
}: {
  onBack?: () => void;
  onFeedback?: (message: string | null) => void;
} = {}) {
  const session = useMobileSession();
  const theme = useNativeKitTheme();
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
    onFeedback?.(error);
  }, [error, onFeedback]);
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
          Review your details.
        </NKText>
        <NKText tone="muted">
          Check your profile, account placement, legal acceptance and security
          setup before confirming.
        </NKText>
      </View>
      {summary ? (
        <>
          <OnboardingSummaryCard
            testID="summary-card-account"
            title="Account details"
            rows={[
              { label: "Invitation", value: summary.account.invited_role.replaceAll("_", " ") },
              { label: "Email", value: summary.personal.email },
              { label: "Full name", value: summary.personal.full_name },
              { label: "Username", value: `@${summary.personal.username}` },
              { label: "Phone", value: summary.personal.phone },
              { label: "Organization", value: summary.account.organization_name ?? "Platform administration" },
              { label: "Identity document", value: summary.kyc_status.replaceAll("_", " ") },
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
              <TOTPInput
                disabled={busy}
                label="Authenticator code for confirmation"
                length={6}
                value={code}
                onChange={setCode}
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
          <OnboardingCheckbox
            checked={confirmed}
            label="I confirm these account details are correct"
            disabled={busy}
            onChange={setConfirmed}
          />
          <View style={{ flexDirection: "row", gap: 8 }}>
            {onBack ? (
              <View style={{ flex: 1 }}>
                <Button
                  accessibilityLabel="Back to Security"
                  fullWidth
                  leading={<Icon component={ChevronLeft} color={theme.colors.primary} size={16} />}
                  tone="neutral"
                  variant="outline"
                  disabled={busy}
                  onPress={onBack}
                >Back</Button>
              </View>
            ) : null}
            <View style={{ flex: 2 }}>
              <Button
                disabled={
                  busy ||
                  !confirmed ||
                  !fresh ||
                  !summary.status.ready_for_confirmation
                }
                loading={busy}
                fullWidth
                trailing={<Icon component={ChevronRight} color={theme.colors.onPrimary} size={16} />}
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
            </View>
          </View>
        </>
      ) : null}
      {error && !onFeedback ? <InlineAlert message={error} tone="danger" /> : null}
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
