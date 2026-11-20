import { ApiError } from "@undugu/api";
import type { KycDocumentType, KycView } from "@undugu/contracts";
import { ChevronDown, ChevronLeft, ChevronRight, CircleCheck } from "lucide-react-native";
import { Icon } from "@uvse/nativekit-icons";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert } from "@uvse/nativekit/components/feedback";
import { NKText, Surface } from "@uvse/nativekit/components/layouts";
import { AnimatedProgressBar } from "@uvse/nativekit/components/motion";
import { useNativeKitTheme } from "@uvse/nativekit/providers";
import { useEffect, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { pickPrivateDocument, PrivateDocumentError } from "./private-document";
import { useMobileSession } from "./session";
import { OnboardingFeedback, OnboardingNote } from "./onboarding-chrome";

const statusLabels: Record<KycView["status"], string> = {
  not_submitted: "No identity documents submitted",
  skipped: "Identity documents skipped",
  submitted: "Documents submitted",
  pending_verification: "Awaiting document review",
  verified: "Identity documents verified",
  needs_changes: "Please update your identity documents",
  rejected: "Identity documents not accepted",
};
const documentLabels: Record<KycDocumentType, string> = {
  national_id_front: "ID front",
  national_id_back: "ID back",
  passport: "Passport",
};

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
  const [documentType, setDocumentType] = useState<"national_id" | "passport">(
    "national_id",
  );
  const [documentTypeOpen, setDocumentTypeOpen] = useState(false);
  const [samplePreview, setSamplePreview] = useState(false);
  const [sheetStep, setSheetStep] = useState<1 | 2>(1);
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
          setError(
            "Identity document status could not be loaded. You can continue account setup and retry later.",
          );
      });
    return () => {
      mounted.current = false;
      operation.current += 1;
    };
  }, [owner, session.services]);
  useEffect(() => {
    onFeedback?.(error);
  }, [error, onFeedback]);

  async function run(
    command: (isCurrent: () => boolean) => Promise<KycView | undefined | null>,
  ) {
    const ticket = ++operation.current;
    const isCurrent = () => mounted.current && operation.current === ticket;
    setBusy(true);
    setError(null);
    try {
      const result = await command(isCurrent);
      if (result && isCurrent()) setSnapshot(result);
    } catch (failure) {
      if (isCurrent())
        setError(
          failure instanceof ApiError &&
            failure.code === "kyc_revision_conflict"
            ? "Your document status changed. Reload it before trying again."
            : failure instanceof ApiError ||
                failure instanceof PrivateDocumentError
              ? failure.message
              : "Unable to upload this image. Please retry.",
        );
    } finally {
      if (isCurrent()) setBusy(false);
    }
  }
  const uploadTypes: KycDocumentType[] =
    documentType === "national_id"
      ? ["national_id_front", "national_id_back"]
      : ["passport"];
  const documentTypeSelector = (
    <View style={{ gap: 6 }}>
      <NKText variant="label">Document type</NKText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Document type: ${documentType === "national_id" ? "National ID" : "Passport"}`}
        accessibilityState={{ expanded: documentTypeOpen }}
        onPress={() => setDocumentTypeOpen((open) => !open)}
        style={{
          minHeight: 40,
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
        <NKText variant="body">
          {documentType === "national_id" ? "National ID" : "Passport"}
        </NKText>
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
              }}
              style={{
                minHeight: 40,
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
  const sampleDocumentPreview = samplePreview ? (
    <View
      accessible
      accessibilityLabel="Sample identity preview, selected locally and not uploaded"
      style={{
        minHeight: 122,
        alignItems: "center",
        justifyContent: "center",
        gap: 7,
        padding: 12,
        borderRadius: 14,
        borderWidth: 1,
        borderStyle: "dashed",
        borderColor: theme.colors.primary,
        backgroundColor: theme.colors.secondary,
      }}
    >
      <View
        style={{
          width: 36,
          height: 36,
          alignItems: "center",
          justifyContent: "center",
          borderRadius: 12,
          backgroundColor: theme.colors.surface,
        }}
      >
        <Icon component={CircleCheck} color={theme.colors.primary} size={21} />
      </View>
      <NKText variant="label">sample-identity-preview.pdf</NKText>
      <NKText tone="muted" variant="caption">
        Selected locally · not uploaded
      </NKText>
    </View>
  ) : null;
  const samplePreviewButton = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Use sample document for preview"
      onPress={() => setSamplePreview(true)}
      style={{ minHeight: 30, flexDirection: "row", alignItems: "center", gap: 6 }}
    >
      <NKText style={{ color: theme.colors.primary }} variant="label">
        Use sample document for preview
      </NKText>
      <Icon component={ChevronRight} color={theme.colors.primary} size={15} />
    </Pressable>
  );
  const uploadActions = (
    <>
      {!sheetMode && snapshot &&
      snapshot.documents.length === 0 &&
      snapshot.status !== "skipped" ? (
        <Button
          fullWidth
          disabled={busy}
          onPress={() => {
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
      {uploadTypes.map((type) => (
        <Button
          key={type}
          fullWidth
          disabled={busy || !snapshot}
          onPress={() => {
            void run(async (isCurrent) => {
              const image = await pickPrivateDocument();
              if (!image || !isCurrent() || !snapshot) return null;
              return session.uploadKyc(type, snapshot.revision, image);
            });
          }}
          variant="secondary"
        >
          {`Upload ${documentLabels[type]}`}
        </Button>
      ))}
    </>
  );
  return (
    <Surface
      testID="identity-document-card"
      level="surface"
      style={{ gap: sheetMode ? 10 : 16 }}
    >
      {sheetMode ? (
        <View style={{ gap: 6 }}>
          <NKText variant="caption" tone="muted">
            {`Step ${sheetStep} of 2 · ${sheetStep === 1 ? "Choose a document" : "Upload documents"}`}
          </NKText>
          <AnimatedProgressBar
            value={sheetStep}
            max={2}
            accessibilityLabel={`KYC step ${sheetStep} of 2`}
          />
        </View>
      ) : null}
      {error && sheetMode ? (
        <OnboardingFeedback message={error} />
      ) : error && !onFeedback ? (
        <InlineAlert tone="danger" message={error} />
      ) : null}
      {(!sheetMode || sheetStep === 1) ? (
        <>
          <NKText variant="heading" accessibilityRole="header">
            Verify your identity.
          </NKText>
          <NKText tone="muted">
            Choose an identity document for secure review. You can continue setup
            without submitting documents; review does not change your permissions.
          </NKText>
          {snapshot && snapshot.status !== "not_submitted" ? (
            <OnboardingNote>{statusLabels[snapshot.status]}</OnboardingNote>
          ) : null}
          <View
            style={{
              gap: 12,
              padding: 14,
              borderRadius: 16,
              borderWidth: 1,
              borderColor: theme.colors.border,
              backgroundColor: theme.colors.surface,
            }}
          >
            {documentTypeSelector}
            {sampleDocumentPreview}
            {samplePreviewButton}
          </View>
          <OnboardingNote>
            Sample previews stay on this device. A real document is sent for review only after you choose an upload.
          </OnboardingNote>
          {!sheetMode ? (
            <>
              {snapshot?.documents.map((document) => (
                <OnboardingNote key={document.id}>
                  {`${documentLabels[document.document_type]} uploaded`}
                </OnboardingNote>
              ))}
              {uploadActions}
              <Button
                fullWidth
                disabled={busy}
                onPress={() => {
                  void run(async () => {
                    await session.refresh();
                    return session.readKyc();
                  });
                }}
                variant="secondary"
              >
                Reload identity document status
              </Button>
            </>
          ) : null}
        </>
      ) : (
        <>
          <NKText variant="heading" accessibilityRole="header">
            Upload your documents.
          </NKText>
          <NKText tone="muted">
            Select each required side. A document leaves this device only when you choose its upload action.
          </NKText>
          {snapshot && snapshot.status !== "not_submitted" ? (
            <OnboardingNote>{statusLabels[snapshot.status]}</OnboardingNote>
          ) : null}
          {snapshot?.documents.map((document) => (
            <OnboardingNote key={document.id}>
              {`${documentLabels[document.document_type]} uploaded`}
            </OnboardingNote>
          ))}
          {uploadActions}
          <Button
            fullWidth
            disabled={busy}
            onPress={() => {
              void run(async () => {
                await session.refresh();
                return session.readKyc();
              });
            }}
            variant="secondary"
          >
            Reload identity document status
          </Button>
        </>
      )}
      {sheetMode ? (
        <View style={{ flexDirection: "row", gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Button
              fullWidth
              accessibilityLabel={sheetStep === 1 ? "Close identity document setup" : "Back to document type"}
              leading={<Icon component={ChevronLeft} color={theme.colors.primary} size={16} />}
              tone="neutral"
              variant="outline"
              onPress={() => {
                if (sheetStep === 1) onClose?.();
                else setSheetStep(1);
              }}
            >{sheetStep === 1 ? "Close" : "Back"}</Button>
          </View>
          <View style={{ flex: 2 }}>
            <Button
              fullWidth
              disabled={busy || (sheetStep === 1 && !snapshot)}
              accessibilityLabel={sheetStep === 1 ? "Continue to document upload" : "Finish identity document review"}
              trailing={<Icon component={sheetStep === 1 ? ChevronRight : CircleCheck} color={theme.colors.onPrimary} size={16} />}
              onPress={() => {
                if (sheetStep === 1) setSheetStep(2);
                else onClose?.();
              }}
            >{sheetStep === 1 ? "Next" : "Done"}</Button>
          </View>
        </View>
      ) : onContinue && onBack ? (
        <View style={{ flexDirection: "row", gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Button
              fullWidth
              accessibilityLabel="Back to Profile"
              leading={<Icon component={ChevronLeft} color={theme.colors.primary} size={16} />}
              tone="neutral"
              variant="outline"
              onPress={onBack}
            >Back</Button>
          </View>
          <View style={{ flex: 2 }}>
            <Button
              fullWidth
              accessibilityLabel="Continue to Security"
              disabled={busy}
              trailing={<Icon component={ChevronRight} color={theme.colors.onPrimary} size={16} />}
              onPress={onContinue}
            >Next</Button>
          </View>
        </View>
      ) : onContinue ? (
        <Button fullWidth accessibilityLabel="Continue to Security" disabled={busy} onPress={onContinue}>
          Next
        </Button>
      ) : null}
    </Surface>
  );
}
