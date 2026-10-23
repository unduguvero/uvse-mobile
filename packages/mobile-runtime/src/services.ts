import {
  ApiError,
  createApiClient,
  createUnduguApi,
  type AppAuthAudience,
} from "@undugu/api";
import {
  createMemoryTokenStorage,
  createSecureStoreTokenStorage,
  createTokenManager,
  type TokenManager,
  type TokenStorage,
} from "@undugu/auth";
import type { CboMembershipApprovalCreateSchema } from "@undugu/contracts";
import * as Application from "expo-application";
import * as Crypto from "expo-crypto";
import * as Device from "expo-device";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { resolveMobileApiBaseUrl } from "./api-url";

const accessTokenTtlMs = 5 * 60 * 1000;
export const biometricBindingKey = "undugu.security.biometric-binding";

function shouldClearSession(error: unknown) {
  return error instanceof ApiError && error.status === 401;
}

export interface MobileApiServices {
  anonymousApi: ReturnType<typeof createUnduguApi>;
  appApi: ReturnType<typeof createUnduguApi>;
  appTokenManager: TokenManager;
  securityApi: ReturnType<typeof createUnduguApi>;
  memberPreapprovalSecurityApi: ReturnType<typeof createUnduguApi>;
  hasLocalBiometricBinding: () => Promise<boolean>;
  adminOnboardingApi: ReturnType<typeof createUnduguApi>;
  adminOnboardingTokenManager: TokenManager;
  onboardingApi: ReturnType<typeof createUnduguApi>;
  onboardingTokenManager: TokenManager;
  clearApprovalIdempotencyKey: (
    cboId: string,
    payload: CboMembershipApprovalCreateSchema,
  ) => Promise<void>;
  getApprovalIdempotencyKey: (
    cboId: string,
    payload: CboMembershipApprovalCreateSchema,
  ) => Promise<string | null>;
  clearPendingOnboardingToken: () => Promise<void>;
  readPendingOnboardingToken: () => Promise<string | null>;
  readSelectedWorkspace: () => Promise<string | null>;
  savePendingOnboardingToken: (token: string) => Promise<void>;
  saveApprovalIdempotencyKey: (
    cboId: string,
    payload: CboMembershipApprovalCreateSchema,
    key: string,
  ) => Promise<void>;
  writeSelectedWorkspace: (assignmentId: string) => Promise<void>;
}

function getApiBaseUrl() {
  return resolveMobileApiBaseUrl(
    process.env.EXPO_PUBLIC_API_URL,
    Platform.OS,
    __DEV__,
  );
}

function createTokenStorage(key: string): TokenStorage {
  if (Platform.OS === "web") {
    return createMemoryTokenStorage();
  }

  return createSecureStoreTokenStorage(SecureStore, { key });
}

function createTokenPair(payload: { access: string; refresh: string }) {
  return {
    accessToken: payload.access,
    expiresAt: Date.now() + accessTokenTtlMs,
    refreshToken: payload.refresh,
  };
}

async function getSecurityTelemetryHeaders(): Promise<HeadersInit> {
  let deviceId = "";
  if (Platform.OS === "android") {
    deviceId = Application.getAndroidId();
  } else if (Platform.OS === "ios") {
    deviceId = (await Application.getIosIdForVendorAsync()) ?? "";
  }
  const deviceIdHash = deviceId
    ? await Crypto.digestStringAsync(
        Crypto.CryptoDigestAlgorithm.SHA256,
        deviceId,
      )
    : "";
  return {
    "X-Device-Telemetry": JSON.stringify({
      device_id_hash: deviceIdHash,
      is_emulator: Device.isDevice === false,
      manufacturer: Device.manufacturer ?? "",
      os_version: Device.osVersion ?? "",
      platform:
        Platform.OS === "android" || Platform.OS === "ios"
          ? Platform.OS
          : "other",
    }),
  };
}

export function createMobileApiServices(
  audience: AppAuthAudience,
): MobileApiServices {
  const baseUrl = getApiBaseUrl();
  const anonymousApi = createUnduguApi(
    createApiClient({
      baseUrl,
      headersProvider: getSecurityTelemetryHeaders,
    }),
  );
  const appTokenManager = createTokenManager({
    clearTokensOnRefreshFailure: shouldClearSession,
    refreshTokens: (refreshToken) =>
      anonymousApi.refreshTokensForAudience(audience, refreshToken),
    storage: createTokenStorage(`undugu.auth.tokens.${audience}`),
  });
  const onboardingTokenManager = createTokenManager({
    clearTokensOnRefreshFailure: shouldClearSession,
    refreshTokens: async (refreshToken) =>
      createTokenPair(
        await anonymousApi.refreshMemberOnboarding(refreshToken),
      ),
    storage: createTokenStorage("undugu.auth.tokens.onboarding"),
  });
  const adminOnboardingTokenManager = createTokenManager({
    clearTokensOnRefreshFailure: shouldClearSession,
    refreshTokens: async (refreshToken) =>
      createTokenPair(
        await anonymousApi.refreshAdminOnboarding(refreshToken),
      ),
    storage: createTokenStorage("undugu.auth.tokens.admin-onboarding"),
  });
  const appApi = createUnduguApi(
    createApiClient({ baseUrl, tokenManager: appTokenManager }),
  );
  const securityApi = createUnduguApi(
    createApiClient({
      baseUrl,
      headersProvider: getSecurityTelemetryHeaders,
      tokenManager: appTokenManager,
    }),
  );
  const onboardingApi = createUnduguApi(
    createApiClient({
      baseUrl,
      headersProvider: getSecurityTelemetryHeaders,
      tokenManager: onboardingTokenManager,
    }),
  );
  const memberPreapprovalSecurityApi = createUnduguApi(
    createApiClient({
      baseUrl,
      headersProvider: getSecurityTelemetryHeaders,
      tokenManager: onboardingTokenManager,
    }),
  );
  const adminOnboardingApi = createUnduguApi(
    createApiClient({
      baseUrl,
      headersProvider: getSecurityTelemetryHeaders,
      tokenManager: adminOnboardingTokenManager,
    }),
  );

  function approvalStorageKey(
    cboId: string,
    payload: CboMembershipApprovalCreateSchema,
  ) {
    const identity = [
      cboId,
      payload.profile_id,
      payload.invitation_correlation_id ?? "",
      payload.target_group_id ?? "",
      payload.referrer_profile_id ?? "",
    ].join(".");
    return `undugu.admin.approval.${encodeURIComponent(identity)}`;
  }

  async function getLocalItem(key: string) {
    if (Platform.OS === "web") {
      return typeof window === "undefined"
        ? null
        : window.localStorage.getItem(key);
    }
    return SecureStore.getItemAsync(key);
  }

  async function setLocalItem(key: string, value: string) {
    if (Platform.OS === "web") {
      if (typeof window !== "undefined") {
        window.localStorage.setItem(key, value);
      }
      return;
    }
    await SecureStore.setItemAsync(key, value);
  }

  async function deleteLocalItem(key: string) {
    if (Platform.OS === "web") {
      if (typeof window !== "undefined") {
        window.localStorage.removeItem(key);
      }
      return;
    }
    await SecureStore.deleteItemAsync(key);
  }

  async function readSelectedWorkspace() {
    return getLocalItem("undugu.admin.selected-workspace");
  }

  async function hasLocalBiometricBinding() {
    if (Platform.OS === "web") return false;
    const binding = await SecureStore.getItemAsync(biometricBindingKey, {
      authenticationPrompt: "Unlock Undugu Vero",
      requireAuthentication: true,
    });
    return binding !== null;
  }

  const pendingOnboardingTokenKey = "undugu.auth.onboarding.challenge";
  async function readPendingOnboardingToken() {
    if (Platform.OS === "web") {
      return null;
    }
    return getLocalItem(pendingOnboardingTokenKey);
  }

  async function savePendingOnboardingToken(token: string) {
    if (Platform.OS === "web") {
      return;
    }
    await setLocalItem(pendingOnboardingTokenKey, token);
  }

  async function clearPendingOnboardingToken() {
    if (Platform.OS === "web") {
      return;
    }
    await deleteLocalItem(pendingOnboardingTokenKey);
  }

  async function writeSelectedWorkspace(assignmentId: string) {
    await setLocalItem("undugu.admin.selected-workspace", assignmentId);
  }

  return {
    anonymousApi,
    appApi,
    appTokenManager,
    securityApi,
    memberPreapprovalSecurityApi,
    hasLocalBiometricBinding,
    adminOnboardingApi,
    adminOnboardingTokenManager,
    clearApprovalIdempotencyKey: async (cboId, payload) => {
      await deleteLocalItem(approvalStorageKey(cboId, payload));
    },
    clearPendingOnboardingToken,
    getApprovalIdempotencyKey: (cboId, payload) =>
      getLocalItem(approvalStorageKey(cboId, payload)),
    onboardingApi,
    onboardingTokenManager,
    readPendingOnboardingToken,
    readSelectedWorkspace,
    saveApprovalIdempotencyKey: async (cboId, payload, key) => {
      await setLocalItem(approvalStorageKey(cboId, payload), key);
    },
    savePendingOnboardingToken,
    writeSelectedWorkspace,
  };
}
