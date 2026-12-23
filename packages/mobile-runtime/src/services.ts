import {
  createApiClient,
  createAuthenticationApi,
  createCapitalSettlementApi,
  createEmergencyReviewApi,
  createFormerMemberReceiptsApi,
  createFormerMemberLatePayoutApi,
  createGrowProgramsApi,
  createInvestmentApi,
  createMgrGovernanceApi,
  createMgrGuaranteeApi,
  createMgrMemberNoticesApi,
  createOnboardingApi,
  createProviderCorrectionsApi,
  createReleaseAdminCasesApi,
  createReleaseAdminCapitalApi,
  createCapitalPrivateEvidenceApi,
  createReleaseAdminCollectiveInstallmentsApi,
  createReleaseClientCasesApi,
  createReleaseClientGoalsApi,
  createReleaseCollectiveGovernanceApi,
  createReleaseGrowMatchingApi,
  createGrowMatchingSponsorApi,
  createReleaseOrganizationSavingsApi,
  createReleaseWelfareApi,
  createSupportApi,
} from "@undugu/api";
import { createCommunityApi } from "@undugu/api";
import { createFinanceApi } from "@undugu/api";
import { createIdentityLinksApi } from "@undugu/api";
import type { RequestCredential } from "@undugu/api";
import {
  createMobileSessionManager,
  createMemorySessionStorage,
  createSecureSessionStorage,
  type MobileSessionStorage,
  type MobileAudience,
} from "@undugu/auth";
import { createCredentialLifecycle } from "./credential-lifecycle";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { resolveMobileApiBaseUrl } from "./api-url";

const legacyApiOrigin = "https://uvse-production-api.hcode.site";

export function createMobileServices(
  audience: MobileAudience,
  options: {
    baseUrl?: string;
    fetchImpl?: typeof fetch;
    storage?: MobileSessionStorage;
  } = {},
) {
  const baseUrl =
    options.baseUrl ??
    resolveMobileApiBaseUrl(
      process.env.EXPO_PUBLIC_API_URL,
      Platform.OS,
      __DEV__,
    );
  const origin = new URL(baseUrl).origin;
  // Preserve existing production keys and namespace every other backend, even
  // when its build is installed over the production app with the same ID.
  const originPrefix = origin === legacyApiOrigin
    ? ""
    : `api.${origin.replace(/[^a-z0-9.-]/g, (character) => `_${character.charCodeAt(0).toString(16)}_`)}.`;
  const storage =
    options.storage ??
    (Platform.OS === "web"
      ? createMemorySessionStorage()
      : createSecureSessionStorage(
          {
            getItemAsync: (key) => SecureStore.getItemAsync(originPrefix + key),
            deleteItemAsync: (key) => SecureStore.deleteItemAsync(originPrefix + key),
            setItemAsync: (key, value) =>
              SecureStore.setItemAsync(originPrefix + key, value, {
                keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
              }),
          },
          audience,
        ));
  const rawSessionManager = createMobileSessionManager(storage, audience);
  const publicClient = createApiClient({
    baseUrl,
    fetchImpl: options.fetchImpl,
  });
  const publicAuthentication = createAuthenticationApi(publicClient);
  const credentialLifecycle = createCredentialLifecycle({
    audience,
    sessionManager: rawSessionManager,
    refresh: (body) => publicAuthentication.refresh(body),
  });
  credentialLifecycle.attach();
  const protectedClient = createApiClient({
    baseUrl,
    fetchImpl: options.fetchImpl,
    accessTokenProvider: () => credentialLifecycle.getRequestCredential(),
  });
  const bindProtectedClient = (credential: RequestCredential) => createApiClient({
    baseUrl,
    fetchImpl: options.fetchImpl,
    accessTokenProvider: async () => credential,
  });
  const sessionManager = {
    ...rawSessionManager,
    async set(...args: Parameters<typeof rawSessionManager.set>) {
      const saved = await rawSessionManager.set(...args);
      if (saved) await credentialLifecycle.synchronize();
      return saved;
    },
    async clear() {
      await rawSessionManager.clear();
      await credentialLifecycle.synchronize();
    },
    async clearIfCurrent(
      ...args: Parameters<typeof rawSessionManager.clearIfCurrent>
    ) {
      const cleared = await rawSessionManager.clearIfCurrent(...args);
      if (cleared) await credentialLifecycle.synchronize();
      return cleared;
    },
    async prepareConfirmation(
      ...args: Parameters<typeof rawSessionManager.prepareConfirmation>
    ) {
      const saved = await rawSessionManager.prepareConfirmation(...args);
      if (saved) await credentialLifecycle.synchronize();
      return saved;
    },
    async clearConfirmation(
      ...args: Parameters<typeof rawSessionManager.clearConfirmation>
    ) {
      await rawSessionManager.clearConfirmation(...args);
      await credentialLifecycle.synchronize();
    },
  };
  return {
    sessionManager,
    credentialLifecycle,
    api: createOnboardingApi(publicClient, protectedClient),
    authentication: createAuthenticationApi(publicClient, protectedClient),
    community: createCommunityApi(protectedClient),
    finance: createFinanceApi(protectedClient, bindProtectedClient),
    providerCorrections: createProviderCorrectionsApi(protectedClient),
    capitalSettlement: createCapitalSettlementApi(protectedClient),
    emergencyReview: createEmergencyReviewApi(protectedClient),
    growPrograms: createGrowProgramsApi(protectedClient),
    investment: createInvestmentApi(protectedClient),
    mgrGovernance: createMgrGovernanceApi(protectedClient),
    mgrGuarantee: createMgrGuaranteeApi(protectedClient),
    mgrMemberNotices: createMgrMemberNoticesApi(protectedClient),
    releaseAdminCases: createReleaseAdminCasesApi(protectedClient, bindProtectedClient),
    releaseAdminCapital: createReleaseAdminCapitalApi(protectedClient),
    capitalEvidence: createCapitalPrivateEvidenceApi(protectedClient),
    releaseAdminCollectiveInstallments: createReleaseAdminCollectiveInstallmentsApi(protectedClient),
    releaseClientCases: createReleaseClientCasesApi(protectedClient, bindProtectedClient),
    releaseClientGoals: createReleaseClientGoalsApi(protectedClient),
    collectiveGovernance: createReleaseCollectiveGovernanceApi(protectedClient),
    growMatching: createReleaseGrowMatchingApi(protectedClient),
    matchingSponsor: createGrowMatchingSponsorApi(protectedClient),
    organizationSavings: createReleaseOrganizationSavingsApi(protectedClient),
    welfareDiscovery: createReleaseWelfareApi(protectedClient),
    support: createSupportApi(protectedClient),
    formerMemberReceipts: createFormerMemberReceiptsApi(publicClient),
    formerMemberLatePayouts: createFormerMemberLatePayoutApi(
      publicClient,
      bindProtectedClient,
    ),
    identityLinks: createIdentityLinksApi(protectedClient),
  };
}
export type MobileApiServices = ReturnType<typeof createMobileServices>;
