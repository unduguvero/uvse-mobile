import { describe, expect, it } from "vitest";
import { resolveMobileApiBaseUrl } from "./api-url";

describe("mobile API URL configuration", () => {
  it("requires an API URL outside development", () => {
    expect(() => resolveMobileApiBaseUrl(undefined, "ios", false)).toThrow(
      "EXPO_PUBLIC_API_URL must be set outside development.",
    );
  });

  it("requires HTTPS outside development", () => {
    expect(() =>
      resolveMobileApiBaseUrl("http://api.example.test", "android", false),
    ).toThrow("EXPO_PUBLIC_API_URL must use HTTPS outside development.");
  });

  it("normalizes a configured API URL", () => {
    expect(
      resolveMobileApiBaseUrl("https://api.example.test/", "web", false),
    ).toBe("https://api.example.test");
  });

  it("uses the Android emulator host for local development", () => {
    expect(resolveMobileApiBaseUrl(undefined, "android", true)).toBe(
      "http://10.0.2.2:8100",
    );
  });

  it("uses loopback for other local development targets", () => {
    expect(resolveMobileApiBaseUrl(undefined, "web", true)).toBe(
      "http://127.0.0.1:8100",
    );
  });
  it.each([
    "https://api.example.test/api",
    "https://user:secret@api.example.test",
    "https://api.example.test/?token=private",
    "https://api.example.test/#private",
    "file:///api",
  ])("rejects non-origin configuration: %s", (url) => {
    expect(() => resolveMobileApiBaseUrl(url, "android", true)).toThrow(
      "API origin",
    );
  });
});
