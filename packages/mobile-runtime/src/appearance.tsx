import AsyncStorage from "@react-native-async-storage/async-storage";
import { Appearance, Platform } from "react-native";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type MobileAppearanceMode = "system" | "light" | "dark";

interface MobileAppearanceContextValue {
  error: string | null;
  mode: MobileAppearanceMode;
  setMode: (mode: MobileAppearanceMode) => Promise<void>;
  walletAmountsVisible: boolean;
  toggleWalletAmounts: () => void;
}

const preferenceKey = "undugu.mobile.appearance";
const MobileAppearanceContext =
  createContext<MobileAppearanceContextValue | null>(null);

function applyNativeScheme(mode: MobileAppearanceMode) {
  if (Platform.OS !== "web") {
    Appearance.setColorScheme(mode === "system" ? "auto" : mode);
  }
}

function isAppearanceMode(value: string): value is MobileAppearanceMode {
  return value === "system" || value === "light" || value === "dark";
}

export function MobileAppearanceProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [mode, setModeState] = useState<MobileAppearanceMode>("system");
  const [error, setError] = useState<string | null>(null);
  const [walletAmountsVisible, setWalletAmountsVisible] = useState(true);

  useEffect(() => {
    let isMounted = true;
    void AsyncStorage.getItem(preferenceKey)
      .then((savedMode) => {
        if (!isMounted) return;
        if (savedMode === null) return;
        if (!isAppearanceMode(savedMode)) {
          setError("Saved appearance preference is invalid; using system mode.");
          return;
        }
        setModeState(savedMode);
        applyNativeScheme(savedMode);
      })
      .catch(() => {
        if (isMounted) {
          setError("Saved appearance preference could not be read; using system mode.");
        }
      });
    return () => {
      isMounted = false;
    };
  }, []);

  const setMode = useCallback(async (nextMode: MobileAppearanceMode) => {
    setError(null);
    setModeState(nextMode);
    applyNativeScheme(nextMode);
    try {
      await AsyncStorage.setItem(preferenceKey, nextMode);
    } catch {
      setError(
        "This appearance change is active for now but could not be saved on this device.",
      );
    }
  }, []);

  const toggleWalletAmounts = useCallback(() => {
    setWalletAmountsVisible((visible) => !visible);
  }, []);
  const value = useMemo(
    () => ({ error, mode, setMode, walletAmountsVisible, toggleWalletAmounts }),
    [error, mode, setMode, toggleWalletAmounts, walletAmountsVisible],
  );
  return (
    <MobileAppearanceContext.Provider value={value}>
      {children}
    </MobileAppearanceContext.Provider>
  );
}

export function useMobileAppearance() {
  const context = useContext(MobileAppearanceContext);
  if (!context) {
    throw new Error(
      "useMobileAppearance must be used within MobileAppearanceProvider.",
    );
  }
  return context;
}

export function useOptionalMobileAppearance() {
  return useContext(MobileAppearanceContext);
}
