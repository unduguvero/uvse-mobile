import { ApiError } from "@undugu/api";
import type { EnrollmentView, RecoveryView } from "@undugu/contracts";
import { useEffect, useRef, useState } from "react";
import { AppState, View } from "react-native";
import { ShieldCheck } from "lucide-react-native";
import { Button } from "@uvse/nativekit/components/buttons";
import {
  SessionPasswordField as PasswordField,
  SessionTOTPInput as TOTPInput,
} from "./session-activity";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { Accordion } from "@uvse/nativekit/components/people";
import { useNativeKitTheme } from "@uvse/nativekit/providers";
import { useMobileSession } from "./session";
import {
  OnboardingCheckbox,
  OnboardingField,
  type OnboardingFeedbackHandler,
} from "./onboarding-chrome";
import {
  copySecurityMaterial,
  downloadRecoveryCodes,
  recoveryCodesText,
  SecurityMaterialError,
} from "./security-material";

function SecurityHeading({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <View style={{ gap: 6 }}>
      <NKText
        accessibilityRole="header"
        style={{ fontSize: 25, lineHeight: 30, letterSpacing: -0.55 }}
        variant="title"
      >
        {title}
      </NKText>
      <NKText style={{ fontSize: 12, lineHeight: 18 }} tone="muted">
        {subtitle}
      </NKText>
    </View>
  );
}

/** One-time security material stays in this mounted setup view, never persisted. */
export function MobileSecuritySetup({
  onFeedback,
}: { onFeedback?: OnboardingFeedbackHandler } = {}) {
  const session = useMobileSession();
  const theme = useNativeKitTheme();
  const status =
    session.state.kind === "continuation" ? session.state.status : null;
  const [enrollment, setEnrollment] = useState<Pick<EnrollmentView, "enrollment_id" | "expires_at" | "secret"> | null>(null);
  const [foreground, setForeground] = useState(AppState.currentState !== "background" && AppState.currentState !== "inactive");
  const [showSetupKey, setShowSetupKey] = useState(false);
  const [recovery, setRecovery] = useState<RecoveryView | null>(null);
  const [recoveryExpanded, setRecoveryExpanded] = useState(true);
  const [replacementRecovery, setReplacementRecovery] = useState(false);
  const [savedCodes, setSavedCodes] = useState(false);
  const [code, setCode] = useState("");
  const [pin, setPin] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [provedUntil, setProvedUntil] = useState(0);
  const [now, setNow] = useState(Date.now());
  const fresh = provedUntil > now;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [materialNotice, setMaterialNotice] = useState<string | null>(null);
  const materialTask = useRef(0);
  const materialHandoff = useRef(false);
  const actionPending = useRef(false);
  // Only a nonsecret acknowledgement identifier survives an explicit handoff.
  const retainedBundle = useRef<string | null>(null);
  const currentSubject = useRef<string | null>(null);
  currentSubject.current = status?.user_id ?? null;
  const mounted = useRef(false);
  const viewGeneration = useRef(0);
  useEffect(() => {
    mounted.current = true;
    const interval = setInterval(() => setNow(Date.now()), 1000);
    const subscription = AppState.addEventListener("change", (state) => {
      const active = state === "active";
      setForeground(active);
      if (active) {
        setNow(Date.now());
        return;
      }
      viewGeneration.current += 1;
      // Keep the pending server enrollment in this view. Returning from an
      // authenticator app must not issue a different key or challenge.
      setShowSetupKey(false);
      setRecovery((value) =>
        value && retainedBundle.current === value.bundle_id
          ? { bundle_id: value.bundle_id, codes: [] }
          : null,
      );
      setRecoveryExpanded(false);
      setSavedCodes(false);
      setCode("");
      setPin("");
      setConfirmation("");
      setProvedUntil(0);
      setBusy(materialHandoff.current);
      setError(null);
      setMaterialNotice(null);
    });
    return () => {
      mounted.current = false;
      viewGeneration.current += 1;
      materialTask.current += 1;
      retainedBundle.current = null;
      clearInterval(interval);
      subscription?.remove();
    };
  }, []);
  useEffect(() => {
    if (!enrollment || Date.parse(enrollment.expires_at) > now) return;
    setEnrollment(null);
    setShowSetupKey(false);
    setCode("");
  }, [enrollment, now]);
  useEffect(() => {
    if (status?.gates.totp_verified) {
      setEnrollment(null);
      setShowSetupKey(false);
    }
    if (status?.gates.recovery_codes_acknowledged) {
      retainedBundle.current = null;
      setRecovery(null);
      setSavedCodes(false);
    }
  }, [status?.gates.totp_verified, status?.gates.recovery_codes_acknowledged]);
  useEffect(() => {
    if (error) {
      onFeedback?.(error, "danger");
      return;
    }
    if (materialNotice) {
      onFeedback?.(materialNotice, "info");
      return;
    }
    if (recovery && (!fresh || !recovery.codes.length)) {
      onFeedback?.(
        recovery.codes.length
          ? "Enter a new authenticator code to continue. Recovery codes remain available here."
          : "Recovery codes are hidden. Verify your authenticator to acknowledge saved codes, or request a replacement bundle.",
        "warning",
      );
      return;
    }
    if (enrollment) {
      onFeedback?.(
        `Authenticator setup expires at ${new Date(enrollment.expires_at).toLocaleTimeString()}.`,
        "warning",
      );
      return;
    }
    onFeedback?.(null);
  }, [enrollment, error, fresh, materialNotice, onFeedback, recovery]);
  if (!foreground || !status || !status.gates.profile_complete || !status.capabilities?.totp)
    return null;
  const securitySubject = status.user_id;
  const configured = status.gates.totp_verified;
  async function run(command: (isCurrent: () => boolean) => Promise<void>) {
    if (actionPending.current) return;
    actionPending.current = true;
    const epoch = viewGeneration.current;
    const isCurrent = () => mounted.current && viewGeneration.current === epoch;
    setBusy(true);
    setError(null);
    try {
      await command(isCurrent);
    } catch (failure) {
      if (isCurrent() && failure instanceof ApiError && failure.status === 403)
        setProvedUntil(0);
      if (isCurrent())
        setError(
          failure instanceof ApiError
            ? failure.message
            : "Unable to connect. Please retry.",
        );
    } finally {
      actionPending.current = false;
      if (isCurrent()) setBusy(false);
    }
  }
  async function handoffRecovery(download: boolean) {
    if (!recovery?.codes.length || actionPending.current) return;
    actionPending.current = true;
    const bundleId = recovery.bundle_id;
    const codes = [...recovery.codes];
    const subject = securitySubject;
    const ticket = ++materialTask.current;
    const isCurrent = () =>
      mounted.current &&
      materialTask.current === ticket &&
      currentSubject.current === subject;
    retainedBundle.current = bundleId;
    materialHandoff.current = true;
    setBusy(true);
    setError(null);
    setMaterialNotice(null);
    function abandon() {
      retainedBundle.current = null;
      setRecovery((value) =>
        value?.bundle_id === bundleId && !value.codes.length ? null : value,
      );
    }
    try {
      const result = download
        ? await downloadRecoveryCodes(codes, isCurrent)
        : await copySecurityMaterial(recoveryCodesText(codes), isCurrent);
      if (!isCurrent()) return;
      if (result === "saved" || result === true) {
        setMaterialNotice(
          download
            ? "Recovery codes saved to codes.txt."
            : "Recovery codes copied. Store them somewhere private.",
        );
      } else {
        abandon();
        if (result === "cancelled")
          setMaterialNotice("Download cancelled. No file was saved.");
      }
    } catch (failure) {
      if (isCurrent()) {
        abandon();
        setError(
          failure instanceof SecurityMaterialError
            ? failure.message
            : "Unable to save recovery codes. Please retry.",
        );
      }
    } finally {
      actionPending.current = false;
      if (isCurrent()) {
        materialHandoff.current = false;
        setBusy(false);
      }
    }
  }
  const codeField = (
    <TOTPInput
      disabled={busy}
      label="Authenticator code"
      length={6}
      value={code}
      onChange={setCode}
    />
  );
  return (
    <View style={{ gap: 20 }}>
      {recovery ? (
        <>
          <SecurityHeading
            title={replacementRecovery ? "Save replacement recovery codes" : "Save your recovery codes"}
            subtitle={
              replacementRecovery
                ? "This replacement invalidates every earlier recovery code. Store the new codes somewhere private."
                : "These codes are issued once after authenticator setup. Store them somewhere private before continuing; leaving this view hides them."
            }
          />
          {recovery.codes.length ? (
            <Accordion
              open={recoveryExpanded}
              onOpenChange={setRecoveryExpanded}
              title={recoveryExpanded ? "Hide recovery codes" : "Show recovery codes"}
            >
              <Surface level="surface" style={{ gap: 8, padding: 12, borderRadius: 12 }}>
                {recovery.codes.map((value) => (
                  <NKText key={value} selectable style={{ fontSize: 12, lineHeight: 18 }} variant="mono">
                    {value}
                  </NKText>
                ))}
              </Surface>
            </Accordion>
          ) : null}
          {recovery.codes.length ? (
            <View style={{ flexDirection: "row", gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Button
                  fullWidth
                  variant="secondary"
                  disabled={busy}
                  onPress={() => {
                    void handoffRecovery(false);
                  }}
                >
                  Copy recovery codes
                </Button>
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  fullWidth
                  variant="secondary"
                  disabled={busy}
                  onPress={() => {
                    void handoffRecovery(true);
                  }}
                >
                  Download codes.txt
                </Button>
              </View>
            </View>
          ) : null}
          <OnboardingCheckbox
            checked={savedCodes}
            label="I saved these recovery codes somewhere safe"
            disabled={busy}
            onChange={setSavedCodes}
          />
          {!fresh ? (
            <>
              {codeField}
              <Button
                disabled={!/^[0-9]{6}$/.test(code)}
                loading={busy}
                fullWidth
                onPress={() => {
                  void run(async (isCurrent) => {
                    const result = await session.proveTotp(code);
                    if (result?.verified && isCurrent()) {
                      setCode("");
                      setProvedUntil(Date.now() + 300000);
                    }
                  });
                }}
              >
                Verify authenticator
              </Button>
            </>
          ) : null}
          {!recovery.codes.length ? (
            <Button
              variant="secondary"
              fullWidth
              disabled={!fresh || busy}
              onPress={() => {
                void run(async (isCurrent) => {
                  const result = await session.regenerateRecovery();
                  if (result && isCurrent()) {
                    retainedBundle.current = null;
                    setRecovery(result);
                    setRecoveryExpanded(true);
                    setReplacementRecovery(true);
                    setSavedCodes(false);
                  }
                });
              }}
            >
              Replace recovery codes
            </Button>
          ) : null}
          <Button
            disabled={!savedCodes || !fresh}
            loading={busy}
            fullWidth
            onPress={() => {
              void run(async (isCurrent) => {
                await session.acknowledgeRecovery(recovery.bundle_id);
                if (isCurrent()) {
                  setRecovery(null);
                  setSavedCodes(false);
                }
              });
            }}
          >
            Continue to Wallet PIN
          </Button>
        </>
      ) : !configured ? (
        <>
          <SecurityHeading
            title="Add another layer of security."
            subtitle="Use an authenticator app to generate your sign-in codes. Email verification codes cannot replace authenticator codes."
          />
          {!enrollment ? (
            <Button
              loading={busy}
              fullWidth
              onPress={() => {
                void run(async (isCurrent) => {
                  const result = await session.startTotp();
                  if (result && isCurrent()) {
                    const { enrollment_id, expires_at, secret } = result;
                    setEnrollment({ enrollment_id, expires_at, secret });
                    setShowSetupKey(true);
                  }
                });
              }}
            >
              Set up authenticator
            </Button>
          ) : (
            <>
              <Surface level="surface" style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: 12 }}>
                <View style={{ width: 40, height: 40, alignItems: "center", justifyContent: "center", borderRadius: 10, backgroundColor: theme.colors.primary }}>
                  <ShieldCheck color={theme.colors.onPrimary} size={24} />
                </View>
                <View style={{ flex: 1, gap: 3 }}>
                  <NKText style={{ fontSize: 12, lineHeight: 15 }} variant="label">Authenticator setup</NKText>
                  <NKText style={{ fontSize: 10, lineHeight: 14 }} tone="muted">
                    Add the setup key in your authenticator app and enter its code here. Keep the key private.
                  </NKText>
                </View>
              </Surface>
              {showSetupKey ? (
                <>
                  <OnboardingField
                    label="Authenticator setup key"
                    value={enrollment.secret}
                    editable={false}
                    selectTextOnFocus
                    style={{ fontFamily: theme.typography.mono, fontSize: 11 }}
                  />
                  <Button
                    variant="secondary"
                    fullWidth
                    disabled={busy || Date.parse(enrollment.expires_at) <= now}
                    onPress={() => {
                      void run(async (isCurrent) => {
                        const copied = await copySecurityMaterial(
                          enrollment.secret,
                          () =>
                            isCurrent() &&
                            Date.parse(enrollment.expires_at) > Date.now(),
                        );
                        if (copied && isCurrent())
                          setMaterialNotice("Setup key copied. Keep it private.");
                      });
                    }}
                  >
                    Copy setup key
                  </Button>
                </>
              ) : (
                <Button
                  variant="secondary"
                  fullWidth
                  disabled={busy || Date.parse(enrollment.expires_at) <= now}
                  onPress={() => setShowSetupKey(true)}
                >
                  Show setup key
                </Button>
              )}
              {codeField}
              <Button
                disabled={
                  !/^[0-9]{6}$/.test(code) ||
                  Date.parse(enrollment.expires_at) <= now
                }
                loading={busy}
                fullWidth
                onPress={() => {
                  void run(async (isCurrent) => {
                    const result = await session.confirmTotp(
                      enrollment.enrollment_id,
                      code,
                    );
                    if (result && isCurrent()) {
                      setEnrollment(null);
                      setShowSetupKey(false);
                      setCode("");
                      setRecovery(result);
                      setRecoveryExpanded(true);
                      setReplacementRecovery(false);
                      setSavedCodes(false);
                      setProvedUntil(Date.now() + 300000);
                    }
                  });
                }}
              >
                Verify authenticator
              </Button>
              <Button
                variant="secondary"
                fullWidth
                disabled={busy}
                onPress={() => {
                  void run(async (isCurrent) => {
                    await session.cancelTotp(enrollment.enrollment_id);
                    if (isCurrent()) {
                      setEnrollment(null);
                      setShowSetupKey(false);
                      setCode("");
                    }
                  });
                }}
              >
                Cancel authenticator setup
              </Button>
            </>
          )}
        </>
      ) : !fresh &&
        (!status.gates.recovery_codes_acknowledged ||
          !status.gates.wallet_pin_configured) ? (
        <>
          <SecurityHeading
            title="Verify your authenticator"
            subtitle="Enter a new code from your authenticator before continuing security setup. A previously used code cannot be reused."
          />
          {codeField}
          <Button
            disabled={!/^[0-9]{6}$/.test(code)}
            loading={busy}
            fullWidth
            onPress={() => {
              void run(async (isCurrent) => {
                const result = await session.proveTotp(code);
                if (result?.verified && isCurrent()) {
                  setCode("");
                  setProvedUntil(Date.now() + 300000);
                }
              });
            }}
          >
            Verify authenticator
          </Button>
        </>
      ) : !status.gates.recovery_codes_acknowledged ? (
        <>
          <SecurityHeading
            title="Recovery codes need your acknowledgement"
            subtitle="If you did not save the one-time code view, request one replacement bundle. Every earlier recovery code will stop working."
          />
          <Button
            loading={busy}
            fullWidth
            onPress={() => {
              void run(async (isCurrent) => {
                const result = await session.regenerateRecovery();
                if (result && isCurrent()) {
                  setRecovery(result);
                  setRecoveryExpanded(true);
                  setReplacementRecovery(true);
                  setSavedCodes(false);
                }
              });
            }}
          >
            Replace recovery codes
          </Button>
        </>
      ) : !status.gates.wallet_pin_configured &&
        status.capabilities?.wallet_pin ? (
        <>
          <SecurityHeading
            title="Set your Wallet PIN"
            subtitle="Choose a six-digit PIN. You must set this PIN to complete your account setup."
          />
          <PasswordField
            label="Wallet PIN (6 digits)"
            value={pin}
            onChangeText={(value) =>
              setPin(value.replace(/[^0-9]/g, "").slice(0, 6))
            }
            keyboardType="number-pad"
            autoComplete="off"
            maxLength={6}
            editable={!busy}
            accessibilityLabel="Wallet PIN (6 digits)"
            placeholder="6-digit PIN"
          />
          <PasswordField
            label="Confirm Wallet PIN"
            value={confirmation}
            onChangeText={(value) =>
              setConfirmation(value.replace(/[^0-9]/g, "").slice(0, 6))
            }
            keyboardType="number-pad"
            autoComplete="off"
            maxLength={6}
            editable={!busy}
            accessibilityLabel="Confirm Wallet PIN"
            placeholder="Re-enter PIN"
          />
          <Button
            disabled={!/^[0-9]{6}$/.test(pin) || pin !== confirmation}
            loading={busy}
            fullWidth
            onPress={() => {
              void run(async (isCurrent) => {
                try {
                  await session.createPin(pin, confirmation);
                } finally {
                  if (isCurrent()) {
                    setPin("");
                    setConfirmation("");
                  }
                }
              });
            }}
          >
            Save Wallet PIN
          </Button>
        </>
      ) : (
        <>
          <SecurityHeading
            title="Security setup saved"
            subtitle="Your authenticator, recovery acknowledgement and Wallet PIN are saved."
          />
          <NKText style={{ fontSize: 11, lineHeight: 15 }} tone="muted">
            {status.capabilities.complete
              ? "Security setup is complete. Review your account details below to activate it."
              : "Final account confirmation is still being prepared. Your account remains pending."}
          </NKText>
        </>
      )}
      {error || session.error ? (
        <Button
          variant="secondary"
          loading={busy}
          fullWidth
          onPress={() => {
            void run(async () => {
              await session.refresh();
            });
          }}
        >
          Retry security setup
        </Button>
      ) : null}
    </View>
  );
}
