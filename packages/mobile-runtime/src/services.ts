import { createApiClient, createOnboardingApi } from "@undugu/api";
import {
  createContinuationManager,
  createMemoryContinuationStorage,
  createSecureContinuationStorage,
  type ContinuationStorage,
  type MobileAudience,
} from "@undugu/auth";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { resolveMobileApiBaseUrl } from "./api-url";
export function createMobileServices(
  audience: MobileAudience,
  options: {
    baseUrl?: string;
    fetchImpl?: typeof fetch;
    storage?: ContinuationStorage;
  } = {},
) {
  const storage =
    options.storage ??
    (Platform.OS === "web"
      ? createMemoryContinuationStorage()
      : createSecureContinuationStorage(
          {
            getItemAsync: (key) => SecureStore.getItemAsync(key),
            deleteItemAsync: (key) => SecureStore.deleteItemAsync(key),
            setItemAsync: (key, value) =>
              SecureStore.setItemAsync(key, value, {
                keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
              }),
          },
          audience,
        ));
  const continuation = createContinuationManager(storage, audience);
  const baseUrl =
    options.baseUrl ??
    resolveMobileApiBaseUrl(
      process.env.EXPO_PUBLIC_API_URL,
      Platform.OS,
      __DEV__,
    );
  const publicClient = createApiClient({
    baseUrl,
    fetchImpl: options.fetchImpl,
  });
  const protectedClient = createApiClient({
    baseUrl,
    fetchImpl: options.fetchImpl,
    accessTokenProvider: () => continuation.getAccessToken(),
  });
  return {
    continuation,
    api: createOnboardingApi(publicClient, protectedClient),
  };
}
export type MobileApiServices = ReturnType<typeof createMobileServices>;
