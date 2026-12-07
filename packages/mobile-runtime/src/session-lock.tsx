import * as LocalAuthentication from "expo-local-authentication";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AppState, Modal, Platform, View } from "react-native";
import { Button } from "@uvse/nativekit/components/buttons";
import { NKText } from "@uvse/nativekit/components/layouts";
import { useNativeKitTheme } from "@uvse/nativekit/providers";
import { MobileSessionActivityContext } from "./session-activity-context";

export const SESSION_IDLE_TIMEOUT_MS = 5 * 60 * 1000;

export function MobileSessionLock({
  active,
  children,
  onSignIn,
  sessionId,
}: {
  active: boolean;
  children: ReactNode;
  onSignIn: () => Promise<void>;
  sessionId: string | null;
}) {
  const theme = useNativeKitTheme();
  const activeRef = useRef(active);
  activeRef.current = active;
  const lockedRef = useRef(false);
  const lastActivityAt = useRef(Date.now());
  const previousSessionId = useRef<string | null>(null);
  const [locked, setLocked] = useState(false);
  const [activityRevision, setActivityRevision] = useState(0);
  const [biometricAvailable, setBiometricAvailable] = useState<boolean | null>(
    null,
  );
  const [authenticating, setAuthenticating] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState<string | null>(null);
  lockedRef.current = locked;

  useEffect(() => {
    if (!active) {
      previousSessionId.current = null;
      lastActivityAt.current = Date.now();
      setLocked(false);
      setError(null);
      return;
    }
    if (previousSessionId.current !== sessionId) {
      previousSessionId.current = sessionId;
      lastActivityAt.current = Date.now();
      setLocked(
        AppState.currentState === "background" ||
          AppState.currentState === "inactive",
      );
      setError(null);
    }
  }, [active, sessionId]);

  useEffect(() => {
    if (!active) return;
    const subscription = AppState.addEventListener("change", (nextState) => {
      if (nextState !== "active" && activeRef.current) {
        setError(null);
        setLocked(true);
      }
    });
    return () => subscription?.remove();
  }, [active]);

  useEffect(() => {
    if (!active || locked) return;
    const remaining = SESSION_IDLE_TIMEOUT_MS - (Date.now() - lastActivityAt.current);
    if (remaining <= 0) {
      setLocked(true);
      return;
    }
    const timer = setTimeout(() => setLocked(true), remaining);
    return () => clearTimeout(timer);
  }, [active, activityRevision, locked, sessionId]);

  useEffect(() => {
    if (!locked) {
      setBiometricAvailable(null);
      setAuthenticating(false);
      setSigningIn(false);
      return;
    }
    if (Platform.OS === "web") {
      setBiometricAvailable(false);
      return;
    }
    let current = true;
    void Promise.all([
      LocalAuthentication.hasHardwareAsync(),
      LocalAuthentication.isEnrolledAsync(),
    ])
      .then(([hasHardware, isEnrolled]) => {
        if (current) setBiometricAvailable(hasHardware && isEnrolled);
      })
      .catch(() => {
        if (!current) return;
        setBiometricAvailable(false);
        setError(
          "Device biometric status could not be checked. Sign in with your password and authenticator.",
        );
      });
    return () => {
      current = false;
    };
  }, [locked]);

  const recordActivity = useCallback(() => {
    if (!activeRef.current || lockedRef.current) return;
    lastActivityAt.current = Date.now();
    setActivityRevision((revision) => revision + 1);
  }, []);

  const unlockWithBiometrics = async () => {
    if (authenticating || signingIn) return;
    setAuthenticating(true);
    setError(null);
    try {
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: "Unlock Undugu Vero",
        cancelLabel: "Cancel",
        disableDeviceFallback: true,
        ...(Platform.OS === "android"
          ? { biometricsSecurityLevel: "strong" as const }
          : {}),
      });
      if (result.success) {
        lastActivityAt.current = Date.now();
        setActivityRevision((revision) => revision + 1);
        setLocked(false);
      } else {
        setError(
          result.error === "user_cancel" ||
            result.error === "system_cancel" ||
            result.error === "app_cancel"
            ? "Biometric unlock was canceled. Try again or sign in with your password and authenticator."
            : "Biometric verification did not succeed. Try again or sign in with your password and authenticator.",
        );
      }
    } catch {
      setError(
        "Biometric verification is unavailable. Sign in with your password and authenticator.",
      );
    } finally {
      setAuthenticating(false);
    }
  };

  const signIn = async () => {
    if (authenticating || signingIn) return;
    setSigningIn(true);
    setError(null);
    try {
      await onSignIn();
    } catch {
      setError(
        "Unable to end this session. Your session remains locked; please retry.",
      );
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <MobileSessionActivityContext.Provider value={recordActivity}>
      <View style={{ flex: 1 }} onTouchStart={recordActivity}>
        <View
          style={{ flex: 1 }}
          pointerEvents={locked ? "none" : "auto"}
          accessibilityElementsHidden={locked}
          importantForAccessibility={locked ? "no-hide-descendants" : "auto"}
        >
          {children}
        </View>
        <Modal
          animationType="none"
          onRequestClose={() => undefined}
          presentationStyle="fullScreen"
          statusBarTranslucent
          transparent={false}
          visible={locked}
        >
          <View
            testID="mobile-session-lock"
            style={{
              flex: 1,
              justifyContent: "center",
              padding: theme.spacing.lg,
              backgroundColor: theme.colors.canvas,
            }}
          >
            <View style={{ width: "100%", maxWidth: 440, alignSelf: "center", gap: theme.spacing.md }}>
              <NKText accessibilityRole="header" variant="title">
                Session locked
              </NKText>
              <NKText tone="muted">
                Unlock with device biometrics or sign in again with your password
                and authenticator. Your wallet PIN cannot unlock the app.
              </NKText>
              {biometricAvailable ? (
                <Button
                  disabled={authenticating || signingIn}
                  fullWidth
                  loading={authenticating}
                  onPress={() => void unlockWithBiometrics()}
                >
                  Unlock with biometrics
                </Button>
              ) : null}
              {biometricAvailable === false ? (
                <NKText tone="muted">
                  Biometrics are unavailable. Sign in with your password and
                  authenticator to continue.
                </NKText>
              ) : null}
              {biometricAvailable === null ? (
                <NKText tone="muted">Checking device biometrics...</NKText>
              ) : null}
              {error ? (
                <NKText accessibilityRole="alert">{error}</NKText>
              ) : null}
              <Button
                disabled={authenticating || signingIn}
                fullWidth
                loading={signingIn}
                onPress={() => void signIn()}
                variant="secondary"
              >
                Sign in with password and authenticator
              </Button>
            </View>
          </View>
        </Modal>
      </View>
    </MobileSessionActivityContext.Provider>
  );
}
