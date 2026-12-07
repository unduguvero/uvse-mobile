import { ApiError, KycViewSchema } from "@undugu/api";
import type { KycDocumentType, KycView, OpenApiOperations } from "@undugu/contracts";
import {
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  FileText,
  Image as ImageIcon,
  Trash2,
} from "lucide-react-native";
import { Icon } from "@uvse/nativekit-icons";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert } from "@uvse/nativekit/components/feedback";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { AnimatedProgressBar } from "@uvse/nativekit/components/motion";
import { useNativeKitTheme } from "@uvse/nativekit/providers";
import { useEffect, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { pickKycDocument, PrivateDocumentError } from "./private-document";
import { useMobileSession } from "./session";
import { OnboardingFeedback, OnboardingNote } from "./onboarding-chrome";
import { SessionTextInput as TextInput } from "./session-activity";

const statusLabels: Record<KycView["status"], string> = {
  not_submitted: "Identity documents not submitted",
  skipped: "Identity documents skipped",
  submitted: "Documents submitted",
  pending_verification: "Awaiting document review",
  verified: "Identity documents verified",
  needs_changes: "Please update your identity documents",
  rejected: "Identity documents not accepted",
};

const documentLabels: Record<KycDocumentType, string> = {
  national_id_front: "National ID front",
  national_id_back: "National ID back",
  national_id_combined: "Combined National ID PDF",
  passport: "Passport identity page",
  kra_pin_certificate: "KRA PIN certificate",
};

const identityDocumentTypes: readonly KycDocumentType[] = [
  "national_id_front",
  "national_id_back",
  "national_id_combined",
  "passport",
];

type IdentityType = "national_id" | "passport";
type UploadMode = "separate" | "combined";
type Step = 1 | 2 | 3 | 4;
type KycSubmitBody = OpenApiOperations["/api/v1/onboarding/{audience}/kyc/submit"]["post"]["requestBody"];

function labelForIdentityType(type: IdentityType) {
  return type === "national_id" ? "National ID" : "Passport";
}

function masked(value: string) {
  const trimmed = value.trim();
  if (trimmed.length <= 2) return trimmed;
  return `${"•".repeat(Math.min(8, trimmed.length - 2))}${trimmed.slice(-2)}`;
}

function NumberField({
  label,
  value,
  onChangeText,
  placeholder,
  theme,
  autoCapitalize = "none",
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  theme: ReturnType<typeof useNativeKitTheme>;
  autoCapitalize?: "none" | "characters";
}) {
  return (
    <View style={{ gap: 6 }}>
      <NKText variant="label">{label}</NKText>
      <TextInput
        accessibilityLabel={label}
        autoCapitalize={autoCapitalize}
        autoCorrect={false}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={theme.colors.muted}
        returnKeyType="done"
        style={{
          minHeight: 48,
          paddingHorizontal: 12,
          borderRadius: 12,
          borderWidth: 1,
          borderColor: theme.colors.border,
          backgroundColor: theme.colors.canvas,
          color: theme.colors.foreground,
        }}
        value={value}
      />
    </View>
  );
}

export function MobileKycSetup({
  onBack,
  onClose,
  onContinue,
  onFeedback,
  sheetMode = false,
}: {
  onBack?: () => void;
  onClose?: () => void;
  onContinue?: () => void;
  onFeedback?: (message: string | null) => void;
  sheetMode?: boolean;
} = {}) {
  const session = useMobileSession();
  const theme = useNativeKitTheme();
  const owner =
    session.state.kind === "continuation"
      ? session.state.status?.user_id
      : session.state.kind === "business"
        ? session.state.session?.user_id
        : undefined;
  const [snapshot, setSnapshot] = useState<KycView | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [documentType, setDocumentType] = useState<IdentityType>("national_id");
  const [documentTypeOpen, setDocumentTypeOpen] = useState(false);
  const [uploadMode, setUploadMode] = useState<UploadMode>("separate");
  const [documentNumber, setDocumentNumber] = useState("");
  const [kraPin, setKraPin] = useState("");
  const [combinedSidesConfirmed, setCombinedSidesConfirmed] = useState(false);
  const [replaceExisting, setReplaceExisting] = useState(false);
  const [step, setStep] = useState<Step>(1);
  const mounted = useRef(false);
  const operation = useRef(0);

  useEffect(() => {
    mounted.current = true;
    const ticket = ++operation.current;
    void session
      .readKyc()
      .then((result) => {
        if (result && mounted.current && operation.current === ticket)
          setSnapshot(result);
      })
      .catch(() => {
        if (mounted.current && operation.current === ticket)
          setError("Identity document status could not be loaded. You can continue setup and retry later.");
      });
    return () => {
      mounted.current = false;
      operation.current += 1;
    };
  }, [owner, session.services]);

  useEffect(() => onFeedback?.(error), [error, onFeedback]);

  async function run<T>(command: (isCurrent: () => boolean) => Promise<T>) {
    const ticket = ++operation.current;
    const isCurrent = () => mounted.current && operation.current === ticket;
    setBusy(true);
    setError(null);
    try {
      const result = await command(isCurrent);
      const parsedSnapshot = KycViewSchema.safeParse(result);
      if (isCurrent() && parsedSnapshot.success)
        setSnapshot(parsedSnapshot.data);
      return result;
    } catch (failure) {
      if (isCurrent()) {
        const message =
          failure instanceof ApiError && failure.code === "kyc_revision_conflict"
            ? "Your document status changed. Reload it before trying again."
            : failure instanceof ApiError || failure instanceof PrivateDocumentError
              ? failure.message
              : "Unable to save your identity documents. Please retry.";
        setError(message);
      }
      return undefined;
    } finally {
      if (isCurrent()) setBusy(false);
    }
  }

  function documentsForCurrentIdentity() {
    if (documentType === "passport") return ["passport"] as const;
    return uploadMode === "combined"
      ? (["national_id_combined"] as const)
      : (["national_id_front", "national_id_back"] as const);
  }

  function uploaded(type: KycDocumentType) {
    return snapshot?.documents.find((document) => document.document_type === type);
  }

  function canEdit() {
    return !snapshot || ["not_submitted", "skipped", "needs_changes", "rejected"].includes(snapshot.status);
  }

  const documentTypeSelector = (
    <View style={{ gap: 6 }}>
      <NKText variant="label">Identity document</NKText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Document type: ${labelForIdentityType(documentType)}`}
        accessibilityState={{ expanded: documentTypeOpen }}
        onPress={() => setDocumentTypeOpen((open) => !open)}
        style={{
          minHeight: 44,
          paddingHorizontal: 12,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          borderRadius: 10,
          borderWidth: 1,
          borderColor: theme.colors.border,
          backgroundColor: theme.colors.canvas,
        }}
      >
        <NKText variant="body">{labelForIdentityType(documentType)}</NKText>
        <Icon component={ChevronDown} color={theme.colors.foreground} size={16} />
      </Pressable>
      {documentTypeOpen ? (
        <View style={{ gap: 6 }}>
          {([
            ["national_id", "National ID"],
            ["passport", "Passport"],
          ] as const).map(([value, label]) => (
            <Pressable
              key={value}
              accessibilityRole="radio"
              accessibilityLabel={label}
              accessibilityState={{ checked: documentType === value }}
              onPress={() => {
                setDocumentType(value);
                setDocumentTypeOpen(false);
                setCombinedSidesConfirmed(false);
              }}
              style={{
                minHeight: 42,
                paddingHorizontal: 12,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                borderRadius: 10,
                backgroundColor: theme.colors.secondary,
              }}
            >
              <NKText variant="body">{label}</NKText>
              {documentType === value ? (
                <Icon component={CircleCheck} color={theme.colors.primary} size={16} />
              ) : null}
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );

  const pickerButtons = (
    document: KycDocumentType,
    label: string,
    sources: readonly ("camera" | "gallery" | "file")[],
  ) => {
    const current = uploaded(document);
    const iconFor = (source: "camera" | "gallery" | "file") =>
      source === "camera" ? Camera : source === "gallery" ? ImageIcon : FileText;
    const titleFor = (source: "camera" | "gallery" | "file") =>
      source === "camera" ? "Camera" : source === "gallery" ? "Photos" : document === "national_id_combined" ? "PDF" : "PDF or image";
    return (
      <View key={document} style={{ gap: 7 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <NKText variant="label">{label}</NKText>
          {current ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Remove ${documentLabels[document]}`}
              disabled={busy || !canEdit()}
              onPress={() => {
                void run(() => session.removeKycDocument(current.id, snapshot?.revision ?? 0));
              }}
              style={{ minHeight: 32, minWidth: 32, alignItems: "center", justifyContent: "center" }}
            >
              <Icon component={Trash2} color={theme.colors.danger} size={16} />
            </Pressable>
          ) : null}
        </View>
        {current ? (
          <OnboardingNote>
            {`${documentLabels[current.document_type]} saved privately${current.media_type === "application/pdf" ? ` · PDF${current.page_count ? ` · ${current.page_count} pages` : ""}` : " · image"}`}
          </OnboardingNote>
        ) : null}
        <View style={{ flexDirection: "row", gap: 6 }}>
          {sources.map((source) => (
            <View key={source} style={{ flex: 1 }}>
              <Button
                fullWidth
                disabled={busy || !snapshot || !canEdit()}
                onPress={() => {
                  void run(async (isCurrent) => {
                    const file = await pickKycDocument(source, {
                      pdfOnly: document === "national_id_combined",
                    });
                    if (!file || !isCurrent() || !snapshot) return null;
                    const result = await session.uploadKyc(
                      document,
                      snapshot.revision,
                      file,
                      replaceExisting,
                    );
                    if (result && isCurrent()) setCombinedSidesConfirmed(false);
                    return result;
                  });
                }}
                variant="secondary"
              >
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5 }}>
                  <Icon component={iconFor(source)} color={theme.colors.primary} size={14} />
                  <NKText variant="caption">{titleFor(source)}</NKText>
                </View>
              </Button>
            </View>
          ))}
        </View>
      </View>
    );
  };

  const identityTargets = documentsForCurrentIdentity();
  const identityDocsComplete = identityTargets.every((type) => uploaded(type));
  const kraCertificate = uploaded("kra_pin_certificate");
  const identityNumberValid =
    documentType === "national_id"
      ? /^[0-9]{1,32}$/.test(documentNumber.trim())
      : /^[A-Za-z0-9][A-Za-z0-9 -]{0,31}$/.test(documentNumber.trim());
  const kraPinValid = kraPin.trim() === "" || /^[Aa][0-9]{9}[A-Za-z]$/.test(kraPin.trim());
  const kraPairValid = (kraPin.trim() === "") === !kraCertificate;
  const combinedNeedsConfirmation =
    documentType === "national_id" && uploadMode === "combined" && !combinedSidesConfirmed;

  function nextStep() {
    if (step < 4) setStep((value) => Math.min(4, value + 1) as Step);
    else onClose?.();
  }

  function previousStep() {
    if (step > 1) setStep((value) => Math.max(1, value - 1) as Step);
    else if (sheetMode) onClose?.();
    else onBack?.();
  }

  const titleByStep: Record<Step, string> = {
    1: "Your identity details",
    2: "Add identity evidence",
    3: "Optional KRA verification",
    4: "Review and submit",
  };

  const optionalSkip =
    !sheetMode &&
    snapshot &&
    snapshot.documents.length === 0 &&
    snapshot.status !== "skipped";

  return (
    <Surface testID="identity-document-card" level="surface" style={{ gap: 12 }}>
      <View style={{ gap: 6 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <NKText variant="caption" tone="muted">
            {`Step ${step} of 4 · ${titleByStep[step]}`}
          </NKText>
          <NKText variant="caption" tone="muted">
            {step === 1 ? "Details" : step === 2 ? "Documents" : step === 3 ? "KRA" : "Submit"}
          </NKText>
        </View>
        <AnimatedProgressBar value={step} max={4} accessibilityLabel={`KYC step ${step} of 4`} />
      </View>
      {error ? (
        sheetMode ? <OnboardingFeedback message={error} /> : !onFeedback ? <InlineAlert tone="danger" message={error} /> : null
      ) : null}
      <NKText variant="heading" accessibilityRole="header">
        {step === 1 ? "Verify your identity." : titleByStep[step]}
      </NKText>
      {snapshot ? (
        <OnboardingNote>{statusLabels[snapshot.status]}</OnboardingNote>
      ) : null}
      {snapshot && snapshot.documents.length > 0 && snapshot.status === "not_submitted" ? (
        <OnboardingNote>
          Selected files are encrypted by the API as drafts. They are not submitted for review until you confirm below.
        </OnboardingNote>
      ) : null}

      {step === 1 ? (
        <>
          {documentTypeSelector}
          <NumberField
            label={documentType === "national_id" ? "National ID number" : "Passport number"}
            value={documentNumber}
            onChangeText={setDocumentNumber}
            placeholder={documentType === "national_id" ? "Enter the number on your ID" : "Enter your passport number"}
            theme={theme}
            autoCapitalize={documentType === "passport" ? "characters" : "none"}
          />
          <OnboardingNote>
            {documentType === "national_id"
              ? "Your National ID number is encrypted before it is stored. Keep the leading zeroes if shown."
              : "Your passport number is encrypted before it is stored."}
          </OnboardingNote>
        </>
      ) : null}

      {step === 2 ? (
        <>
          {documentType === "national_id" ? (
            <View style={{ gap: 8 }}>
              <NKText variant="label">National ID upload format</NKText>
              {([
                ["separate", "Front and back separately"],
                ["combined", "One two-page PDF"],
              ] as const).map(([value, label]) => (
                <Pressable
                  key={value}
                  accessibilityRole="radio"
                  accessibilityLabel={label}
                  accessibilityState={{ checked: uploadMode === value }}
                  disabled={!canEdit()}
                  onPress={() => {
                    setUploadMode(value);
                    setCombinedSidesConfirmed(false);
                  }}
                  style={{ minHeight: 42, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderRadius: 10, backgroundColor: theme.colors.secondary }}
                >
                  <NKText variant="body">{label}</NKText>
                  {uploadMode === value ? <Icon component={CircleCheck} color={theme.colors.primary} size={16} /> : null}
                </Pressable>
              ))}
            </View>
          ) : null}
          {documentType === "national_id" && uploadMode === "separate" ? (
            <>
              {pickerButtons("national_id_front", "Front side", ["camera", "gallery", "file"])}
              {pickerButtons("national_id_back", "Back side", ["camera", "gallery", "file"])}
            </>
          ) : documentType === "national_id" ? (
            <>
              {pickerButtons("national_id_combined", "Two-page PDF", ["file"])}
              <Pressable
                accessibilityRole="checkbox"
                accessibilityLabel="Confirm this PDF contains the front and back of my National ID"
                accessibilityState={{ checked: combinedSidesConfirmed }}
                onPress={() => setCombinedSidesConfirmed((value) => !value)}
                style={{ minHeight: 42, flexDirection: "row", alignItems: "center", gap: 8 }}
              >
                <Icon component={combinedSidesConfirmed ? Check : CircleCheck} color={theme.colors.primary} size={17} />
                <NKText variant="caption">I confirm the PDF contains both ID sides.</NKText>
              </Pressable>
            </>
          ) : (
            pickerButtons("passport", "Passport identity page", ["camera", "gallery", "file"])
          )}
          {snapshot?.documents.some((document) => identityDocumentTypes.includes(document.document_type)) ? (
            <View style={{ gap: 6 }}>
              <OnboardingNote>
                Changing identity document type or upload format may replace the current identity evidence.
              </OnboardingNote>
              <Pressable
                accessibilityRole="checkbox"
                accessibilityLabel="Confirm replacement of existing identity evidence"
                accessibilityState={{ checked: replaceExisting }}
                onPress={() => setReplaceExisting((value) => !value)}
                style={{ minHeight: 40, flexDirection: "row", alignItems: "center", gap: 8 }}
              >
                <Icon component={replaceExisting ? Check : CircleCheck} color={theme.colors.primary} size={17} />
                <NKText variant="caption">Replace current evidence if the format changes</NKText>
              </Pressable>
            </View>
          ) : null}
        </>
      ) : null}

      {step === 3 ? (
        <>
          <NKText tone="muted">
            KRA PIN verification is optional. If you add a PIN, upload its certificate too; if you omit both, identity review can still continue.
          </NKText>
          <NumberField
            label="KRA PIN (optional)"
            value={kraPin}
            onChangeText={setKraPin}
            placeholder="A123456789B"
            theme={theme}
            autoCapitalize="characters"
          />
          {pickerButtons("kra_pin_certificate", "KRA PIN certificate (optional)", ["camera", "gallery", "file"])}
          {kraCertificate ? (
            <OnboardingNote>
              Certificate uploaded. Add the matching PIN before submitting, or remove the certificate to omit KRA verification.
            </OnboardingNote>
          ) : null}
          <OnboardingNote>
            A reviewer checks supplied KRA details manually in the official KRA PIN Checker. The app does not query KRA.
          </OnboardingNote>
        </>
      ) : null}

      {step === 4 ? (
        <>
          <View style={{ gap: 8, padding: 14, borderRadius: 14, backgroundColor: theme.colors.secondary }}>
            <NKText variant="label">Identity type</NKText>
            <NKText variant="body">{labelForIdentityType(documentType)}</NKText>
            <NKText variant="label">{documentType === "national_id" ? "National ID number" : "Passport number"}</NKText>
            <NKText variant="body">{masked(documentNumber)}</NKText>
            <NKText variant="label">Identity evidence</NKText>
            <NKText variant="body">
              {identityTargets.map((type) => uploaded(type) ? documentLabels[type] : "Missing").join(" · ")}
            </NKText>
            <NKText variant="label">KRA PIN verification</NKText>
            <NKText variant="body">{kraPin.trim() ? "PIN and certificate included" : "Omitted"}</NKText>
          </View>
          <OnboardingNote>
            Submitting sends this private evidence for authorized review. This does not create an account, verify identity or change your wallet permissions by itself.
          </OnboardingNote>
          <Button
            fullWidth
            disabled={
              busy ||
              !snapshot ||
              !canEdit() ||
              !identityNumberValid ||
              !identityDocsComplete ||
              !kraPinValid ||
              !kraPairValid ||
              combinedNeedsConfirmation
            }
            loading={busy}
            onPress={() => {
              if (!snapshot) return;
              const body: KycSubmitBody = {
                expected_revision: snapshot.revision,
                document_set_type: documentType,
                confirm_combined_sides: documentType === "national_id" && uploadMode === "combined" && combinedSidesConfirmed,
                national_id_number: documentType === "national_id" ? documentNumber.trim() : null,
                passport_number: documentType === "passport" ? documentNumber.trim() : null,
                kra_pin: kraPin.trim() || null,
              };
              void run(async () => {
                const result = await session.submitKyc(body);
                if (result) {
                  setDocumentNumber("");
                  setKraPin("");
                }
                return result;
              });
            }}
          >
            Submit for identity review
          </Button>
          {!identityNumberValid ? (
            <OnboardingFeedback message={documentType === "national_id" ? "Enter a valid National ID number." : "Enter a valid passport number."} />
          ) : !identityDocsComplete ? (
            <OnboardingFeedback message="Add all required identity evidence before submitting." />
          ) : !kraPinValid ? (
            <OnboardingFeedback message="Enter a valid KRA PIN or leave it blank." />
          ) : !kraPairValid ? (
            <OnboardingFeedback message={kraPin.trim() ? "Upload the KRA PIN certificate or remove the PIN." : "Remove the KRA PIN certificate or enter its PIN."} />
          ) : combinedNeedsConfirmation ? (
            <OnboardingFeedback message="Confirm the combined PDF contains both National ID sides." />
          ) : null}
        </>
      ) : null}

      {optionalSkip ? (
        <Button
          fullWidth
          disabled={busy}
          onPress={() => {
            if (!snapshot) return;
            void run(async () => {
              const result = await session.skipKyc(snapshot.revision);
              if (result && mounted.current) onContinue?.();
              return result;
            });
          }}
          variant="secondary"
        >
          Skip identity documents for now
        </Button>
      ) : null}

      <View style={{ flexDirection: "row", gap: 8 }}>
        <View style={{ flex: 1 }}>
          <Button
            fullWidth
            accessibilityLabel={step === 1 ? (sheetMode ? "Close KYC setup" : "Back to previous onboarding step") : "Back to previous KYC step"}
            leading={<Icon component={ChevronLeft} color={theme.colors.primary} size={16} />}
            tone="neutral"
            variant="outline"
            onPress={previousStep}
          >
            {step === 1 ? (sheetMode ? "Close" : "Back") : "Back"}
          </Button>
        </View>
        <View style={{ flex: 2 }}>
          <Button
            fullWidth
            disabled={busy || (step === 1 && !snapshot)}
            accessibilityLabel={step < 4 ? `Continue to ${titleByStep[(step + 1) as Step]}` : "Continue after KYC"}
            trailing={<Icon component={step < 4 ? ChevronRight : CircleCheck} color={theme.colors.onPrimary} size={16} />}
            onPress={() => {
              if (step < 4) nextStep();
              else if (sheetMode) onClose?.();
              else onContinue?.();
            }}
          >
            {step < 4 ? "Continue" : sheetMode ? "Done" : "Continue"}
          </Button>
        </View>
      </View>
    </Surface>
  );
}
