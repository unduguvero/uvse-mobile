export function resolveMobileApiBaseUrl(
  configuredUrl: string | undefined,
  platform: string,
  isDevelopment: boolean,
): string {
  const normalizedUrl = configuredUrl?.trim();
  if (normalizedUrl) {
    const apiUrl = new URL(normalizedUrl);
    if (
      !["https:", "http:"].includes(apiUrl.protocol) ||
      apiUrl.username ||
      apiUrl.password ||
      apiUrl.search ||
      apiUrl.hash ||
      (apiUrl.pathname !== "" && apiUrl.pathname !== "/")
    ) {
      throw new Error(
        "EXPO_PUBLIC_API_URL must be an HTTP(S) API origin without credentials, path, query or fragment.",
      );
    }
    if (!isDevelopment && apiUrl.protocol !== "https:") {
      throw new Error(
        "EXPO_PUBLIC_API_URL must use HTTPS outside development.",
      );
    }
    return apiUrl.origin;
  }

  if (!isDevelopment) {
    throw new Error("EXPO_PUBLIC_API_URL must be set outside development.");
  }

  return platform === "android"
    ? "http://10.0.2.2:8100"
    : "http://127.0.0.1:8100";
}
