import { nativeTheme } from "@undugu/design-tokens";
import type {
  ActiveLegalDocumentSchema,
  LegalConsentAcceptanceSchema,
} from "@undugu/contracts";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  useColorScheme,
  type TextInputProps,
} from "react-native";
import type { ComponentProps } from "react";

export function useMobileTheme() {
  const colorScheme = useColorScheme();
  return nativeTheme[colorScheme === "light" ? "light" : "dark"];
}

export function MobileScreen({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: ComponentProps<typeof ScrollView>["contentContainerStyle"];
}) {
  const theme = useMobileTheme();
  return (
    <ScrollView
      contentContainerStyle={[
        {
          flexGrow: 1,
          gap: 20,
          padding: 24,
          paddingBottom: 48,
          paddingTop: 36,
        },
        style,
      ]}
      keyboardShouldPersistTaps="handled"
      style={{ backgroundColor: theme.colors.background, flex: 1 }}
    >
      {children}
    </ScrollView>
  );
}

export function MobileHeading({
  subtitle,
  title,
}: {
  subtitle?: string;
  title: string;
}) {
  const theme = useMobileTheme();
  return (
    <View style={{ gap: 8 }}>
      <Text
        accessibilityRole="header"
        style={{
          color: theme.colors.text,
          fontSize: 30,
          fontWeight: "700",
          lineHeight: 38,
        }}
      >
        {title}
      </Text>
      {subtitle ? (
        <Text
          style={{
            color: theme.colors.muted,
            fontSize: 16,
            lineHeight: 23,
          }}
        >
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}

export function MobileField({
  label,
  ...props
}: TextInputProps & { label: string }) {
  const theme = useMobileTheme();
  return (
    <View style={{ gap: 8 }}>
      <Text
        style={{
          color: theme.colors.text,
          fontWeight: "600",
          fontSize: 14,
        }}
      >
        {label}
      </Text>
      <TextInput
        accessibilityLabel={label}
        autoCapitalize="none"
        placeholderTextColor={theme.colors.muted}
        style={{
          backgroundColor: theme.colors.input,
          borderColor: theme.colors.border,
          borderRadius: theme.radii.control,
          borderWidth: 1,
          color: theme.colors.text,
          fontSize: 16,
          minHeight: 52,
          paddingHorizontal: 14,
          paddingVertical: 12,
        }}
        {...props}
      />
    </View>
  );
}

export function MobileButton({
  disabled = false,
  label,
  loading = false,
  onPress,
  variant = "primary",
}: {
  disabled?: boolean;
  label: string;
  loading?: boolean;
  onPress: () => void;
  variant?: "primary" | "secondary";
}) {
  const theme = useMobileTheme();
  const primary = variant === "primary";
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled || loading}
      onPress={onPress}
      style={{
        alignItems: "center",
        backgroundColor: primary ? theme.colors.primary : theme.colors.surfaceRaised,
        borderColor: theme.colors.border,
        borderRadius: 999,
        borderWidth: primary ? 0 : 1,
        flexDirection: "row",
        gap: 10,
        justifyContent: "center",
        minHeight: 52,
        opacity: disabled || loading ? 0.6 : 1,
        paddingHorizontal: 18,
        paddingVertical: 14,
      }}
    >
      {loading ? (
        <ActivityIndicator
          accessibilityLabel="Working"
          color={primary ? theme.colors.onPrimary : theme.colors.text}
        />
      ) : null}
      <Text
        style={{
          color: primary ? theme.colors.onPrimary : theme.colors.text,
          fontWeight: "600",
          fontSize: 15,
          textAlign: "center",
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function MobileNotice({
  message,
  tone = "info",
}: {
  message: string;
  tone?: "error" | "info" | "success";
}) {
  const theme = useMobileTheme();
  const foreground =
    tone === "error"
      ? theme.colors.danger
      : tone === "success"
        ? theme.colors.success
        : theme.colors.text;
  return (
    <View
      accessibilityRole={tone === "error" ? "alert" : "text"}
      style={{
        backgroundColor: theme.colors.surfaceRaised,
        borderColor: tone === "error" ? theme.colors.danger : theme.colors.border,
        borderRadius: theme.radii.card,
        borderWidth: 1,
        padding: 14,
      }}
    >
      <Text
        style={{
          color: foreground,
          fontSize: 14,
          lineHeight: 21,
        }}
      >
        {message}
      </Text>
    </View>
  );
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value))
    : null;
}

function portableTextToPlainText(document: ActiveLegalDocumentSchema): string {
  return document.body
    .map((block) => {
      if (block._type !== "block" || !Array.isArray(block.children)) {
        return "";
      }
      const markDefs = Array.isArray(block.markDefs)
        ? block.markDefs
            .map(asRecord)
            .filter(
              (item): item is Record<string, unknown> => item !== null,
            )
        : [];
      return block.children
        .map((child) => {
          const span = asRecord(child);
          if (!span || typeof span.text !== "string") return "";
          const marks = Array.isArray(span.marks) ? span.marks : [];
          const links = markDefs
            .filter(
              (definition) =>
                typeof definition._key === "string" &&
                marks.includes(definition._key) &&
                typeof definition.href === "string",
            )
            .map((definition) => ` (${definition.href})`);
          return `${span.text}${links.join("")}`;
        })
        .join("");
    })
    .filter(Boolean)
    .join("\n\n");
}

export function MobileLegalConsent({
  documents,
  value,
  onChange,
}: {
  documents: ActiveLegalDocumentSchema[];
  value: LegalConsentAcceptanceSchema[];
  onChange: (nextValue: LegalConsentAcceptanceSchema[]) => void;
}) {
  const theme = useMobileTheme();
  return (
    <View style={{ gap: 16 }}>
      {documents.map((document) => {
        const accepted = value.some(
          (consent) =>
            consent.kind === document.kind &&
            consent.version === document.version &&
            consent.content_hash === document.content_hash &&
            consent.accepted,
        );
        const effectiveDate = new Date(document.effective_at);
        const effectiveDateLabel = Number.isNaN(effectiveDate.getTime())
          ? document.effective_at
          : effectiveDate.toLocaleDateString();
        return (
          <View
            key={`${document.kind}:${document.version}:${document.content_hash}`}
            style={{
              backgroundColor: theme.colors.surfaceRaised,
              borderColor: theme.colors.border,
              borderRadius: theme.radii.card,
              borderWidth: 1,
              gap: 12,
              padding: 16,
            }}
          >
            <Text
              accessibilityRole="header"
              style={{
                color: theme.colors.text,
                fontSize: 18,
                fontWeight: "700",
              }}
            >
              {document.title}
            </Text>
            <Text style={{ color: theme.colors.muted, fontSize: 14 }}>
              Version {document.version} · Effective {effectiveDateLabel}
            </Text>
            <Text
              accessibilityRole="text"
              style={{
                color: theme.colors.text,
                fontSize: 14,
                lineHeight: 21,
              }}
            >
              {portableTextToPlainText(document)}
            </Text>
            <Pressable
              accessibilityLabel={`Accept ${document.title}, version ${document.version}`}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: accepted }}
              onPress={() => {
                const withoutDocument = value.filter(
                  (consent) => consent.kind !== document.kind,
                );
                onChange(
                  accepted
                    ? withoutDocument
                    : [
                        ...withoutDocument,
                        {
                          accepted: true,
                          content_hash: document.content_hash,
                          kind: document.kind,
                          version: document.version,
                        },
                      ],
                );
              }}
              style={{
                borderColor: accepted ? theme.colors.primary : theme.colors.border,
                borderRadius: theme.radii.control,
                borderWidth: 1,
                minHeight: 48,
                justifyContent: "center",
                paddingHorizontal: 14,
              }}
            >
              <Text style={{ color: theme.colors.text, fontWeight: "600" }}>
                {accepted ? "Accepted" : "I accept this document"}
              </Text>
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

export function MobileLegalConsentSection({
  documents,
  error,
  isLoading,
  onChange,
  onRetry,
  value,
}: {
  documents: ActiveLegalDocumentSchema[];
  error: string | null;
  isLoading: boolean;
  onChange: (nextValue: LegalConsentAcceptanceSchema[]) => void;
  onRetry: () => void;
  value: LegalConsentAcceptanceSchema[];
}) {
  if (error) {
    return (
      <View style={{ gap: 12 }}>
        <MobileNotice message={error} tone="error" />
        <MobileButton
          label="Retry loading legal documents"
          onPress={onRetry}
          variant="secondary"
        />
      </View>
    );
  }
  if (isLoading || documents.length === 0) {
    return <MobileNotice message="Loading current legal documents…" />;
  }
  return (
    <>
      <MobileHeading
        subtitle="Review the current legal documents and accept each one to continue."
        title="Consent documents"
      />
      <MobileLegalConsent
        documents={documents}
        onChange={onChange}
        value={value}
      />
    </>
  );
}

export function MobileLoading({ label }: { label: string }) {
  const theme = useMobileTheme();
  return (
    <View
      accessibilityLabel={label}
      accessibilityRole="progressbar"
      style={{
        alignItems: "center",
        backgroundColor: theme.colors.background,
        flex: 1,
        gap: 12,
        justifyContent: "center",
      }}
    >
      <ActivityIndicator color={theme.colors.primary} />
      <Text style={{ color: theme.colors.muted }}>{label}</Text>
    </View>
  );
}
