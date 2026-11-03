import { createApiClient, createOnboardingApi } from "@undugu/api";
import {
  createMobileSessionManager,
  createMemorySessionStorage,
  createSecureSessionStorage,
  type MobileSessionStorage,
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
    storage?: MobileSessionStorage;
  } = {},
) {
  const storage =
    options.storage ??
    (Platform.OS === "web"
      ? createMemorySessionStorage()
      : createSecureSessionStorage(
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
  const sessionManager = createMobileSessionManager(storage, audience);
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
    accessTokenProvider: () => sessionManager.getAccessToken(),
  });
  return {
    sessionManager,
    api: createOnboardingApi(publicClient, protectedClient),
  };
}
export type MobileApiServices = ReturnType<typeof createMobileServices>;
