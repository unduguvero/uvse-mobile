export const REDACTED_VALUE = "[REDACTED]";

const sensitiveFieldNames = new Set([
  "proof",
  "code",
  "codes",
  "recovery_codes",
  "otpauth_uri",
  "confirmation",
  "invitation_proof",
  "access",
  "access_token",
  "api_key",
  "authorization",
  "back_image",
  "confirm_password",
  "confirm_pin",
  "current_password",
  "current_pin",
  "doc_number",
  "front_image",
  "id_number",
  "new_password",
  "otp",
  "password",
  "pin",
  "recipient_details",
  "refresh",
  "refresh_token",
  "secret",
  "source_wallet_pin",
  "token",
  "verification_code",
  "verification_token",
]);

const sensitiveFieldFragments = [
  "proof",
  "authorization",
  "api_key",
  "password",
  "recipient_details",
  "secret",
  "source_wallet_pin",
  "token",
];

function normalizeKey(key: PropertyKey): string {
  return String(key).trim().toLowerCase().replaceAll("-", "_");
}

function isSensitiveKey(key: PropertyKey): boolean {
  const normalized = normalizeKey(key);
  return (
    sensitiveFieldNames.has(normalized) ||
    normalized.endsWith("_pin") ||
    normalized.endsWith("_otp") ||
    sensitiveFieldFragments.some((fragment) => normalized.includes(fragment))
  );
}

export function redactSensitiveData<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => redactSensitiveData(item)) as T;
  }

  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        isSensitiveKey(key) ? REDACTED_VALUE : redactSensitiveData(item),
      ]),
    ) as T;
  }

  return value;
}
