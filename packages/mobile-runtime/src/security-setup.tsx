import { ApiError } from "@undugu/api";
import type { EnrollmentView, RecoveryView } from "@undugu/contracts";
import { useEffect, useRef, useState } from "react";
import { AppState, View } from "react-native";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert } from "@uvse/nativekit/components/feedback";
import {
  CheckboxField,
  OTPInput,
  TextField,
} from "@uvse/nativekit/components/inputs";
import { NKText } from "@uvse/nativekit/components/layouts";
import { useMobileSession } from "./session";
import {
  copySecurityMaterial,
  downloadRecoveryCodes,
  recoveryCodesText,
  SecurityMaterialError,
} from "./security-material";

function SecurityHeading({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <View style={{ gap: 6 }}>
      <NKText accessibilityRole="header" variant="title">
        {title}
      </NKText>
      <NKText tone="muted">{subtitle}</NKText>
    </View>
  );
}

/** One-time security material stays in this mounted setup view, never persisted. */
export function MobileSecuritySetup() {
  const session = useMobileSession();
  const status =
    session.state.kind === "continuation" ? session.state.status : null;
  const [enrollment, setEnrollment] = useState<EnrollmentView | null>(null);
  const [recovery, setRecovery] = useState<RecoveryView | null>(null);
  const [savedCodes, setSavedCodes] = useState(false);
  const [code, setCode] = useState("");
  const [pin, setPin] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [provedUntil, setProvedUntil] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [materialNotice, setMaterialNotice] = useState<string | null>(null);
  const materialTask = useRef(0);
  const materialHandoff = useRef(false);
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
      if (state === "active") return;
      viewGeneration.current += 1;
      setEnrollment(null);
      setRecovery((value) =>
        value && retainedBundle.current === value.bundle_id
          ? { bundle_id: value.bundle_id, codes: [] }
          : null,
      );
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
    if (status?.gates.totp_verified) setEnrollment(null);
    if (status?.gates.recovery_codes_acknowledged) {
      retainedBundle.current = null;
      setRecovery(null);
      setSavedCodes(false);
    }
  }, [status?.gates.totp_verified, status?.gates.recovery_codes_acknowledged]);
  if (!status || !status.gates.profile_complete || !status.capabilities?.totp)
    return null;
  const securitySubject = status.user_id;
  const fresh = provedUntil > now;
  const configured = status.gates.totp_verified;
  async function run(command: (isCurrent: () => boolean) => Promise<void>) {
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
      if (isCurrent()) setBusy(false);
    }
  }
  async function handoffRecovery(download: boolean) {
    if (!recovery?.codes.length || busy) return;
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
      if (isCurrent()) {
        materialHandoff.current = false;
        setBusy(false);
      }
    }
  }
  const codeField = (
    <OTPInput
      label="Authenticator code"
      value={code}
      onChange={(value) =>
        setCode(value.replace(/[^0-9]/g, "").slice(0, 6))
      }
      disabled={busy}
      length={6}
    />
  );
  return (
    <View style={{ gap: 20 }}>
      {recovery ? (
        <>
          <SecurityHeading
            title="Save your recovery codes"
            subtitle="Each code can be used once. Store these somewhere private before continuing. These codes are shown only in this view."
          />
          {recovery.codes.map((value) => (
            <NKText
              key={value}
              selectable
              variant="mono"
            >
              {value}
            </NKText>
          ))}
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
          ) : (
            <InlineAlert message="Codes are hidden after leaving the app. If you saved them, verify your authenticator and acknowledge below. Otherwise, replace them after verification." />
          )}
          <CheckboxField
            checked={savedCodes}
            label="I saved these recovery codes somewhere safe"
            description="Keep the codes somewhere private. Each can only be used once."
            disabled={busy}
            onChange={setSavedCodes}
          />
          {!fresh ? (
            <>
              <InlineAlert message="Enter a new authenticator code to continue. Your recovery codes remain available in this view." />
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
            title="Secure your account"
            subtitle="Use an authenticator app to generate your sign-in codes. Email verification codes cannot replace authenticator codes."
          />
          {!enrollment ? (
            <Button
              loading={busy}
              fullWidth
              onPress={() => {
                void run(async (isCurrent) => {
                  const result = await session.startTotp();
                  if (result && isCurrent()) setEnrollment(result);
                });
              }}
            >
              Set up authenticator
            </Button>
          ) : (
            <>
              <InlineAlert message="Add this setup key manually in your authenticator app. Never share it." />
              <NKText variant="mono" selectable>
                {enrollment.secret}
              </NKText>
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
              <InlineAlert
                message={`Setup expires at ${new Date(enrollment.expires_at).toLocaleTimeString()}.`}
              />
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
                      setCode("");
                      setRecovery(result);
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
            subtitle="If you lost the one-time code view, generate a replacement bundle. Earlier recovery codes will stop working."
          />
          <Button
            loading={busy}
            fullWidth
            onPress={() => {
              void run(async (isCurrent) => {
                const result = await session.regenerateRecovery();
                if (result && isCurrent()) {
                  setRecovery(result);
                  setSavedCodes(false);
                }
              });
            }}
          >
            Generate replacement recovery codes
          </Button>
        </>
      ) : !status.gates.wallet_pin_configured &&
        status.capabilities?.wallet_pin ? (
        <>
          <SecurityHeading
            title="Set your Wallet PIN"
            subtitle="Choose a six-digit PIN. You must set this PIN to complete your account setup."
          />
          <TextField
            label="Wallet PIN (6 digits)"
            value={pin}
            onChangeText={(value) =>
              setPin(value.replace(/[^0-9]/g, "").slice(0, 6))
            }
            keyboardType="number-pad"
            secureTextEntry
            autoComplete="off"
            maxLength={6}
            editable={!busy}
            accessibilityLabel="Wallet PIN (6 digits)"
          />
          <TextField
            label="Confirm Wallet PIN"
            value={confirmation}
            onChangeText={(value) =>
              setConfirmation(value.replace(/[^0-9]/g, "").slice(0, 6))
            }
            keyboardType="number-pad"
            secureTextEntry
            autoComplete="off"
            maxLength={6}
            editable={!busy}
            accessibilityLabel="Confirm Wallet PIN"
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
          <InlineAlert
            message={
              status.capabilities.complete
                ? "Security setup is complete. Review your account details below to activate it."
                : "Final account confirmation is still being prepared. Your account remains pending."
            }
          />
        </>
      )}
      {materialNotice ? <InlineAlert message={materialNotice} /> : null}
      {error && error !== session.error ? (
        <InlineAlert tone="danger" message={error} />
      ) : null}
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
