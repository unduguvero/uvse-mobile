import { nativeTheme, palette, typography } from "@undugu/design-tokens";
import type { LegalDocumentView, OpenApiOperations } from "@undugu/contracts";
type LegalConsentAcceptance =
  OpenApiOperations["/api/v1/auth/register"]["post"]["requestBody"]["legal_acceptances"][number];

import {
  ActivityIndicator,
  AppState,
  Image,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  useColorScheme,
  type TextInputProps,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Circle, Path } from "react-native-svg";
import { useEffect, useState, type ComponentProps } from "react";

import ClientLogo from "../../assets/undugu-logo.svg";

// Metro requires static assets.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const adminLogo = require("../../assets/uvse-admin.png");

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
      className="flex-1 bg-whiteChalk dark:bg-blindForest"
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
      style={{ backgroundColor: theme.colors.background }}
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
          fontFamily: typography.fonts.heading,
          lineHeight: 38,
        }}
      >
        {title}
      </Text>
      {subtitle ? (
        <Text
          style={{
            color: theme.colors.muted,
            fontFamily: typography.fonts.body,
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

export function MobileBrand({ audience }: { audience: "admin" | "client" }) {
  const label =
    audience === "admin" ? "Undugu Vero Admin" : "Undugu Vero Client";
  return (
    <View
      accessibilityLabel={label}
      accessibilityRole="text"
      className="flex-row items-center gap-3"
    >
      <View className="h-11 w-11 items-center justify-center rounded-xl bg-white p-1">
        <MobileBrandMark audience={audience} size={36} />
      </View>
      <Text
        className="text-xs font-bold uppercase tracking-widest text-emeraldGreen dark:text-sneezeweeds"
        style={{ fontFamily: typography.fonts.body }}
      >
        {label}
      </Text>
    </View>
  );
}

function MobileBrandMark({
  audience,
  size,
}: {
  audience: "admin" | "client";
  size: number;
}) {
  if (audience === "admin") {
    return (
      <Image
        accessibilityElementsHidden
        importantForAccessibility="no"
        resizeMode="contain"
        source={adminLogo}
        style={{ height: size, width: size }}
      />
    );
  }

  return (
    <ClientLogo
      accessibilityElementsHidden
      height={size}
      importantForAccessibility="no"
      width={size}
    />
  );
}

export function MobileIconButton({
  accessibilityLabel,
  disabled = false,
  icon,
  label,
  onPress,
  variant = "surface",
}: {
  accessibilityLabel: string;
  disabled?: boolean;
  icon: keyof typeof Ionicons.glyphMap;
  label?: string;
  onPress?: () => void;
  variant?: "primary" | "subtle" | "surface";
}) {
  const theme = useMobileTheme();
  const unavailable = disabled || !onPress;
  const primary = variant === "primary";
  const backgroundColor = primary
    ? theme.colors.primary
    : variant === "surface"
      ? theme.colors.surface
      : "transparent";
  const foregroundColor = primary
    ? theme.colors.onPrimary
    : theme.colors.primary;

  return (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      accessibilityState={{ disabled: unavailable }}
      className={`min-h-11 flex-row items-center justify-center gap-2 rounded-control ${
        label ? "px-3" : "w-11"
      }`}
      disabled={unavailable}
      onPress={onPress}
      style={({ pressed }) => ({
        backgroundColor,
        borderColor:
          variant === "surface" ? theme.colors.border : "transparent",
        borderWidth: variant === "surface" ? 1 : 0,
        opacity: unavailable ? 0.58 : pressed ? 0.78 : 1,
      })}
    >
      <Ionicons color={foregroundColor} name={icon} size={20} />
      {label ? (
        <Text
          style={{
            color: foregroundColor,
            fontFamily: typography.fonts.body,
            fontSize: 13,
            fontWeight: "700",
          }}
        >
          {label}
        </Text>
      ) : null}
    </Pressable>
  );
}

export function TaieriPattern({
  accentColor,
  opacity = 0.16,
  primaryColor,
  size = 220,
  style,
}: {
  accentColor: string;
  opacity?: number;
  primaryColor: string;
  size?: number;
  style?: ComponentProps<typeof View>["style"];
}) {
  return (
    <Svg
      accessibilityElementsHidden
      height={size}
      importantForAccessibility="no"
      pointerEvents="none"
      style={[{ opacity, position: "absolute" }, style]}
      viewBox="0 0 1080 1080"
      width={size}
    >
      <Circle
        cx="548"
        cy="653"
        fill="none"
        r="328"
        stroke={primaryColor}
        strokeWidth="82"
      />
      <Path
        d="M155.762 564.927C190.424 564.927 218.524 536.827 218.524 502.165C218.524 467.502 190.424 439.403 155.762 439.403C121.1 439.403 93 467.502 93 502.165C93 536.827 121.1 564.927 155.762 564.927Z"
        fill={primaryColor}
      />
      <Path
        d="M494.361 301.222C529.023 301.222 557.123 273.123 557.123 238.46C557.123 203.798 529.023 175.698 494.361 175.698C459.698 175.698 431.599 203.798 431.599 238.46C431.599 273.123 459.698 301.222 494.361 301.222Z"
        fill={accentColor}
      />
      <Path
        d="M925.238 538.667C959.901 538.667 988 510.567 988 475.905C988 441.242 959.901 413.143 925.238 413.143C890.576 413.143 862.476 441.242 862.476 475.905C862.476 510.567 890.576 538.667 925.238 538.667Z"
        fill={accentColor}
      />
      <Path
        d="M688.267 690.661L719.464 631.943C719.464 631.943 773.717 691.238 784.852 816.5C784.852 816.5 748.718 874.587 693.991 901.11C693.991 901.11 740.262 809.514 688.267 690.661Z"
        fill={accentColor}
      />
      <Path
        d="M933.957 379.688L898.137 348.386C876.184 329.216 842.098 335.098 827.865 360.518L579.233 792.393L478.342 644.863L341.789 861.352C292.63 819.283 278.922 777.687 278.922 777.687L477.029 468.342L575.977 612.772L729.705 297.546C737.583 281.002 727.184 261.516 709.064 258.785L633.593 247.389L903.022 58L933.957 379.688Z"
        fill={primaryColor}
      />
    </Svg>
  );
}

export function MobileWelcome({
  audience,
  onJoin,
  onSignIn,
  onResumeSetup,
}: {
  audience: "admin" | "client";
  onJoin: () => void;
  onSignIn: () => void;
  onResumeSetup: () => void;
}) {
  const theme = useMobileTheme();
  const appName =
    audience === "admin" ? "Undugu Vero Admin" : "Undugu Vero Client";
  const audienceCopy =
    audience === "admin"
      ? "Manage your assigned workspace with clarity and confidence."
      : "Grow your personal finances with your community.";

  return (
    <MobileScreen
      style={{
        flexGrow: 1,
        justifyContent: "space-between",
        paddingBottom: 30,
      }}
    >
      <LinearGradient
        colors={[palette.tobikoOrange, palette.tangerine, palette.sneezeweeds]}
        end={{ x: 1, y: 1 }}
        start={{ x: 0, y: 0 }}
        style={{
          borderRadius: 24,
          justifyContent: "flex-end",
          minHeight: 280,
          overflow: "hidden",
          padding: 22,
          position: "relative",
        }}
      >
        <TaieriPattern
          accentColor={palette.lemonPulp}
          opacity={0.18}
          primaryColor={palette.white}
          size={260}
          style={{ right: -48, top: -58 }}
        />
        <View
          className="absolute -right-7 -top-7 h-32 w-32 rounded-full"
          style={{ backgroundColor: palette.lemonPulp, opacity: 0.35 }}
        />
        <View
          className="absolute right-20 top-12 h-16 w-16 rounded-full"
          style={{ backgroundColor: palette.leafGreen, opacity: 0.28 }}
        />
        <View className="relative z-10 gap-2">
          <View className="mb-1 h-12 w-12 items-center justify-center rounded-2xl bg-white p-1">
            <MobileBrandMark audience={audience} size={40} />
          </View>
          <Text
            className="text-xs uppercase tracking-widest text-white"
            style={{ fontFamily: typography.fonts.body, fontWeight: "700" }}
          >
            {appName}
          </Text>
          <Text
            accessibilityRole="header"
            className="text-3xl leading-9 text-white"
            style={{ fontFamily: typography.fonts.heading }}
          >
            Welcome to a clearer way to grow
          </Text>
          <Text
            className="text-sm leading-5 text-white"
            style={{ fontFamily: typography.fonts.body }}
          >
            {audienceCopy}
          </Text>
        </View>
      </LinearGradient>

      <View className="gap-4 rounded-card border border-radiantDawn bg-white p-4 dark:border-norfolkGreen dark:bg-norfolkGreen">
        <View className="flex-row items-center gap-3">
          <View className="h-10 w-10 items-center justify-center rounded-full bg-emeraldGreen">
            <Ionicons
              color={palette.ivory}
              name="shield-checkmark-outline"
              size={20}
            />
          </View>
          <View className="flex-1 gap-0.5">
            <Text
              className="text-sm text-blindForest dark:text-ivory"
              style={{ fontFamily: typography.fonts.body, fontWeight: "700" }}
            >
              Security built around you
            </Text>
            <Text
              className="text-xs leading-4 text-seaGrey dark:text-radiantDawn"
              style={{ fontFamily: typography.fonts.body }}
            >
              Individual accounts, strong verification and protected sessions.
            </Text>
          </View>
        </View>
        <Text
          className="text-center text-sm leading-5 text-seaGrey dark:text-radiantDawn"
          style={{ fontFamily: typography.fonts.body }}
        >
          {audience === "admin"
            ? "Use your staff invitation to join or resume your account setup."
            : "Join with an invitation or resume your personal account setup."}
        </Text>
      </View>

      <View className="gap-3">
        <View className="flex-row gap-3">
          <Pressable
            accessibilityRole="button"
            className="min-h-12 flex-1 items-center justify-center rounded-control bg-emeraldGreen px-4 py-3"
            onPress={onJoin}
            testID={`${audience}-welcome-join`}
          >
            <Text
              className="text-sm text-white"
              style={{ fontFamily: typography.fonts.body, fontWeight: "700" }}
            >
              Join
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            className="min-h-12 flex-1 items-center justify-center rounded-control bg-sneezeweeds px-4 py-3"
            onPress={onSignIn}
            testID={`${audience}-welcome-sign-in`}
          >
            <Text
              className="text-sm text-basaltBlack"
              style={{ fontFamily: typography.fonts.body, fontWeight: "700" }}
            >
              Sign in
            </Text>
          </Pressable>
        </View>
        <Pressable
          accessibilityRole="button"
          className="min-h-10 items-center justify-center px-4 py-2"
          onPress={onResumeSetup}
          testID={`${audience}-welcome-resume-setup`}
        >
          <Text
            className="text-sm text-seaGrey underline dark:text-radiantDawn"
            style={{ fontFamily: typography.fonts.body, fontWeight: "600" }}
          >
            Resume setup
          </Text>
        </Pressable>
        <Text
          className="text-center text-xs leading-4 text-seaGrey dark:text-radiantDawn"
          style={{ fontFamily: typography.fonts.body }}
        >
          You will review and explicitly accept the current Terms of Service and
          Privacy Policy during invitation signup.
        </Text>
      </View>
    </MobileScreen>
  );
}

export function MobileField({
  label,
  secureTextEntry,
  style,
  ...props
}: TextInputProps & { label: string }) {
  const theme = useMobileTheme();
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!secureTextEntry) return;
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") setVisible(false);
    });
    return () => subscription.remove();
  }, [secureTextEntry]);
  useEffect(() => {
    if (!props.value || !secureTextEntry) setVisible(false);
  }, [props.value, secureTextEntry]);
  return (
    <View style={{ gap: 8 }}>
      <Text
        style={{
          color: theme.colors.text,
          fontFamily: typography.fonts.body,
          fontWeight: "700",
          fontSize: 14,
        }}
      >
        {label}
      </Text>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <TextInput
          accessibilityLabel={label}
          autoCapitalize="none"
          placeholderTextColor={theme.colors.muted}
          {...props}
          secureTextEntry={!!secureTextEntry && !visible}
          style={[
            {
              flex: 1,
              backgroundColor: theme.colors.input,
              borderColor: theme.colors.border,
              borderRadius: theme.radii.control,
              borderWidth: 1,
              color: theme.colors.text,
              fontFamily: typography.fonts.body,
              fontSize: 16,
              minHeight: 52,
              paddingHorizontal: 14,
              paddingVertical: 12,
            },
            style,
          ]}
        />
        {secureTextEntry ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${visible ? "Hide" : "Show"} ${label}`}
            accessibilityState={{ disabled: props.editable === false }}
            disabled={props.editable === false}
            onPress={() => setVisible((value) => !value)}
            style={{
              minHeight: 48,
              minWidth: 48,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Ionicons
              accessibilityElementsHidden
              importantForAccessibility="no"
              name={visible ? "eye-off-outline" : "eye-outline"}
              size={24}
              color={theme.colors.text}
            />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

export function MobileCodeField({
  label = "Six-digit verification code",
  testID,
  value,
  onChangeText,
}: {
  label?: string;
  testID?: string;
  value: string;
  onChangeText: (value: string) => void;
}) {
  const theme = useMobileTheme();
  const [focused, setFocused] = useState(false);
  const digits = Array.from({ length: 6 }, (_, index) => value[index] ?? "");
  return (
    <View className="gap-2">
      <Text
        className="text-sm text-basaltBlack dark:text-ivory"
        style={{ fontFamily: typography.fonts.body, fontWeight: "700" }}
      >
        {label}
      </Text>
      <View className="relative flex-row gap-2">
        {digits.map((digit, index) => (
          <View
            className="h-12 flex-1 items-center justify-center rounded-control border-2 bg-white dark:bg-norfolkGreen"
            key={index}
            style={{
              borderColor:
                focused &&
                (index === value.length || (index === 5 && value.length === 6))
                  ? theme.colors.primary
                  : theme.colors.border,
            }}
          >
            <Text
              className="text-lg text-basaltBlack dark:text-ivory"
              style={{
                fontFamily: typography.fonts.mono,
                fontWeight: "700",
              }}
            >
              {digit}
            </Text>
          </View>
        ))}
        <TextInput
          accessibilityHint="Enter the six digit code. You can paste the full code."
          accessibilityLabel={label}
          autoComplete="one-time-code"
          caretHidden
          keyboardType="number-pad"
          maxLength={6}
          onBlur={() => setFocused(false)}
          onChangeText={(nextValue) =>
            onChangeText(nextValue.replace(/\D/g, ""))
          }
          onFocus={() => setFocused(true)}
          selectionColor="transparent"
          style={{
            bottom: 0,
            backgroundColor: "transparent",
            color: "transparent",
            fontSize: 1,
            height: "100%",
            left: 0,
            opacity: 1,
            position: "absolute",
            padding: 0,
            right: 0,
            top: 0,
            width: "100%",
          }}
          testID={testID}
          textContentType="oneTimeCode"
          underlineColorAndroid="transparent"
          value={value}
        />
      </View>
    </View>
  );
}

export function MobileButton({
  accessibilityLabel,
  disabled = false,
  label,
  loading = false,
  onPress,
  testID,
  variant = "primary",
}: {
  accessibilityLabel?: string;
  disabled?: boolean;
  label: string;
  loading?: boolean;
  onPress: () => void;
  testID?: string;
  variant?: "primary" | "secondary";
}) {
  const theme = useMobileTheme();
  const primary = variant === "primary";
  return (
    <Pressable
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityRole="button"
      disabled={disabled || loading}
      onPress={onPress}
      style={{
        alignItems: "center",
        backgroundColor: primary
          ? theme.colors.primary
          : theme.colors.surfaceRaised,
        borderColor: theme.colors.border,
        borderRadius: theme.radii.control,
        borderWidth: primary ? 0 : 1,
        flexDirection: "row",
        gap: 10,
        justifyContent: "center",
        minHeight: 52,
        opacity: disabled || loading ? 0.6 : 1,
        paddingHorizontal: 18,
        paddingVertical: 14,
      }}
      testID={testID}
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
          fontFamily: typography.fonts.body,
          fontWeight: "700",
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
        borderColor:
          tone === "error" ? theme.colors.danger : theme.colors.border,
        borderRadius: theme.radii.card,
        borderWidth: 1,
        padding: 14,
      }}
    >
      <Text
        style={{
          color: foreground,
          fontFamily: typography.fonts.body,
          fontSize: 14,
          lineHeight: 21,
        }}
      >
        {message}
      </Text>
    </View>
  );
}

/** Session exits are deliberately opened by someone who needs setup help. */
export function MobileSetupHelp({
  busy = false,
  onCancel,
  onExit,
}: {
  busy?: boolean;
  onCancel: () => void;
  onExit: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  return (
    <View style={{ gap: 12 }}>
      <MobileButton
        label={expanded ? "Hide help" : "Need help?"}
        variant="secondary"
        onPress={() => setExpanded(!expanded)}
      />
      {expanded ? (
        <>
          <MobileNotice message="Your saved account details remain available when you resume. Cancel removes this device’s saved session." />
          <MobileButton
            label="Exit setup"
            loading={busy}
            variant="secondary"
            onPress={onExit}
          />
          <MobileButton
            label="Cancel setup on this device"
            disabled={busy}
            variant="secondary"
            onPress={onCancel}
          />
        </>
      ) : null}
    </View>
  );
}

export function MobileLegalConsent({
  documents,
  value,
  onChange,
}: {
  documents: LegalDocumentView[];
  value: LegalConsentAcceptance[];
  onChange: (nextValue: LegalConsentAcceptance[]) => void;
}) {
  const theme = useMobileTheme();
  const [expandedDocument, setExpandedDocument] = useState<string | null>(null);
  return (
    <View style={{ gap: 16 }}>
      {documents.map((document) => {
        const documentKey = `${document.id}:${document.document_type}:${document.version}:${document.content_hash}`;
        const expanded = expandedDocument === documentKey;
        const accepted = value.some(
          (consent) =>
            consent.document_id === document.id &&
            consent.document_type === document.document_type &&
            consent.version === document.version &&
            consent.content_hash === document.content_hash &&
            consent.accepted,
        );
        const effectiveDate = new Date(document.published_at);
        const effectiveDateLabel = Number.isNaN(effectiveDate.getTime())
          ? document.published_at
          : effectiveDate.toLocaleDateString();
        return (
          <View
            key={documentKey}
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
                fontFamily: typography.fonts.heading,
                fontSize: 18,
              }}
            >
              {document.title}
            </Text>
            <Text style={{ color: theme.colors.muted, fontSize: 14 }}>
              Version {document.version}
              {expanded ? ` · Published ${effectiveDateLabel}` : ""}
            </Text>
            <MobileButton
              label={`${expanded ? "Close" : "Read"} ${document.title}`}
              variant="secondary"
              onPress={() => setExpandedDocument(expanded ? null : documentKey)}
            />
            {expanded ? (
              <Text
                accessibilityRole="text"
                style={{
                  color: theme.colors.text,
                  fontSize: 14,
                  lineHeight: 21,
                }}
              >
                {document.content}
              </Text>
            ) : null}
            <Pressable
              accessibilityLabel={`Accept ${document.title}, version ${document.version}`}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: accepted }}
              onPress={() => {
                const withoutDocument = value.filter(
                  (consent) => consent.document_type !== document.document_type,
                );
                onChange(
                  accepted
                    ? withoutDocument
                    : [
                        ...withoutDocument,
                        {
                          accepted: true,
                          content_hash: document.content_hash,
                          document_id: document.id,
                          document_type: document.document_type,
                          version: document.version,
                        },
                      ],
                );
              }}
              style={{
                borderColor: accepted
                  ? theme.colors.primary
                  : theme.colors.border,
                borderRadius: theme.radii.control,
                borderWidth: 1,
                minHeight: 48,
                justifyContent: "center",
                paddingHorizontal: 14,
              }}
            >
              <Text
                style={{
                  color: theme.colors.text,
                  fontFamily: typography.fonts.body,
                  fontWeight: "700",
                }}
              >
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
  documents: LegalDocumentView[];
  error: string | null;
  isLoading: boolean;
  onChange: (nextValue: LegalConsentAcceptance[]) => void;
  onRetry: () => void;
  value: LegalConsentAcceptance[];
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
        subtitle="Read and accept each document to continue."
        title="Your consent"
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
      <Text
        style={{ color: theme.colors.muted, fontFamily: typography.fonts.body }}
      >
        {label}
      </Text>
    </View>
  );
}
