import type {
  ActiveLegalDocumentSchema,
  ClientOnboardingStatusSchema,
  LegalConsentAcceptanceSchema,
  OnboardingAssetUploadSchema,
  StaffOnboardingStatusSchema,
} from "@undugu/contracts";
import { useCallback, useEffect, useState } from "react";
import {
  MobileButton,
  MobileField,
  MobileHeading,
  MobileLegalConsentSection,
  MobileNotice,
  MobileScreen,
} from "./ui";
import { createMobileIdempotencyKey, useMobileSession } from "./session";

type OnboardingStatus =
  | ClientOnboardingStatusSchema
  | StaffOnboardingStatusSchema;
type OnboardingAssetKind = OnboardingAssetUploadSchema["kind"];
type OnboardingStage = "profile" | "kyc" | "review";

export function useActiveLegalDocuments() {
  const { getActiveLegalDocuments } = useMobileSession();
  const [documents, setDocuments] = useState<ActiveLegalDocumentSchema[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [requestId, setRequestId] = useState(0);

  const retry = useCallback(() => {
    setRequestId((current) => current + 1);
  }, []);

  useEffect(() => {
    let current = true;
    setIsLoading(true);
    setError(null);
    void getActiveLegalDocuments()
      .then((result) => {
        if (current) setDocuments(result.documents);
      })
      .catch((requestError: unknown) => {
        if (current) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : "Current legal documents could not be loaded.",
          );
        }
      })
      .finally(() => {
        if (current) setIsLoading(false);
      });
    return () => {
      current = false;
    };
  }, [getActiveLegalDocuments, requestId]);

  return { documents, error, isLoading, retry };
}

export function areLegalDocumentsAccepted(
  documents: ActiveLegalDocumentSchema[],
  consents: LegalConsentAcceptanceSchema[],
): boolean {
  return (
    documents.length === 2 &&
    documents.every((document) =>
      consents.some(
        (consent) =>
          consent.kind === document.kind &&
          consent.version === document.version &&
          consent.content_hash === document.content_hash &&
          consent.accepted,
      ),
    )
  );
}

function isStaffStatus(status: OnboardingStatus): status is StaffOnboardingStatusSchema {
  return "invited_role" in status;
}

function assetLabel(
  kind: OnboardingAssetKind,
  status: OnboardingStatus,
): string {
  const asset = status.assets?.find((item) => item.kind === kind);
  const label =
    kind === "kra_pin"
      ? "KRA PIN document"
      : kind.replaceAll("_", " ");
  if (asset?.status === "ready") return `${label}: uploaded`;
  if (asset?.status === "processing") return `${label}: processing`;
  if (asset?.status === "failed") return `${label}: upload failed`;
  return `${label}: optional`;
}

export function MobileOnboardingFlow({
  status,
}: {
  status: OnboardingStatus;
}) {
  const {
    completeOnboarding,
    error,
    isBusy,
    logout,
    updateOnboardingProfile,
    uploadOnboardingAsset,
  } = useMobileSession();
  const staff = isStaffStatus(status);
  const isPendingMember =
    !staff && status.onboarding_state === "pending_membership";
  const [stage, setStage] = useState<OnboardingStage>(() =>
    status.profile_complete ? "kyc" : "profile",
  );
  const [firstName, setFirstName] = useState(status.profile.first_name ?? "");
  const [middleName, setMiddleName] = useState(status.profile.middle_name ?? "");
  const [lastName, setLastName] = useState(status.profile.last_name ?? "");
  const [phone, setPhone] = useState(status.profile.phone ?? "");
  const {
    documents: legalDocuments,
    error: legalDocumentsError,
    isLoading: legalDocumentsLoading,
    retry: retryLegalDocuments,
  } = useActiveLegalDocuments();
  const [legalConsents, setLegalConsents] = useState<
    LegalConsentAcceptanceSchema[]
  >([]);
  const [localError, setLocalError] = useState<string | null>(null);
  const [uploadKeys, setUploadKeys] = useState<
    Partial<Record<OnboardingAssetKind, string>>
  >({});
  const [completionKey, setCompletionKey] = useState(createMobileIdempotencyKey);

  useEffect(() => {
    setFirstName(status.profile.first_name ?? "");
    setMiddleName(status.profile.middle_name ?? "");
    setLastName(status.profile.last_name ?? "");
    setPhone(status.profile.phone ?? "");
  }, [
    status.profile.first_name,
    status.profile.middle_name,
    status.profile.last_name,
    status.profile.phone,
  ]);

  async function saveProfile() {
    setLocalError(null);
    try {
      await updateOnboardingProfile({
        first_name: firstName.trim(),
        middle_name: middleName.trim(),
        last_name: lastName.trim(),
        phone: phone.trim(),
      });
      setCompletionKey(createMobileIdempotencyKey());
      setStage("kyc");
    } catch (requestError) {
      setLocalError(
        requestError instanceof Error
          ? requestError.message
          : "Profile changes could not be saved. Retry.",
      );
    }
  }

  async function uploadAsset(kind: OnboardingAssetKind) {
    setLocalError(null);
    try {
      let selectedUri: string;
      let selectedName: string;
      if (kind === "kra_pin") {
        const DocumentPicker = await import("expo-document-picker");
        const selection = await DocumentPicker.getDocumentAsync({
          copyToCacheDirectory: true,
          multiple: false,
          type: ["image/*", "application/pdf"],
        });
        if (selection.canceled) return;
        const selected = selection.assets[0];
        if (!selected) {
          throw new Error("No document was selected. Choose a file and retry.");
        }
        selectedUri = selected.uri;
        selectedName = selected.name;
      } else {
        const ImagePicker = await import("expo-image-picker");
        const selection = await ImagePicker.launchImageLibraryAsync({
          allowsEditing: false,
          mediaTypes: ["images"],
          quality: 1,
        });
        if (selection.canceled) return;
        const selected = selection.assets[0];
        if (!selected) {
          throw new Error("No image was selected. Choose an image and retry.");
        }
        selectedUri = selected.uri;
        selectedName = selected.fileName ?? `${kind}.jpg`;
      }
      const blobResponse = await fetch(selectedUri);
      if (!blobResponse.ok) {
        throw new Error("The selected image could not be read from this device.");
      }
      const key = uploadKeys[kind] ?? createMobileIdempotencyKey();
      setUploadKeys((current) => ({ ...current, [kind]: key }));
      await uploadOnboardingAsset(
        kind,
        await blobResponse.blob(),
        selectedName,
        key,
      );
      setUploadKeys((current) => {
        const next = { ...current };
        delete next[kind];
        return next;
      });
    } catch (requestError) {
      setLocalError(
        requestError instanceof Error
          ? requestError.message
          : "The image could not be uploaded. Retry.",
      );
    }
  }

  async function finishOnboarding() {
    setLocalError(null);
    try {
      await completeOnboarding(legalConsents, completionKey);
    } catch (requestError) {
      setLocalError(
        requestError instanceof Error
          ? requestError.message
          : "Onboarding could not be completed. Retry.",
      );
    }
  }

  const legalConsentReady = areLegalDocumentsAccepted(
    legalDocuments,
    legalConsents,
  );
  const legalNames = [firstName, middleName, lastName]
    .map((name) => name.trim())
    .filter(Boolean)
    .join(" ");

  return (
    <MobileScreen>
      <MobileHeading
        subtitle={
          isPendingMember
            ? "Your profile and consent are complete. An authorized administrator must approve your membership."
            : staff
              ? `Invitation for ${status.invited_role.replaceAll("_", " ")} at ${status.invited_scope_name}. Complete these steps before entering your workspace.`
              : `Step ${stage === "profile" ? "1" : stage === "kyc" ? "2" : "3"} of 3: complete your Member enrollment.`
        }
        title={
          isPendingMember
            ? "Approval pending"
            : stage === "profile"
              ? staff
                ? "Complete staff profile"
                : "Complete your profile"
              : stage === "kyc"
                ? "Identity documents"
                : "Review and consent"
        }
      />
      {error || localError ? (
        <MobileNotice message={localError ?? error ?? ""} tone="error" />
      ) : null}
      {isPendingMember ? (
        <>
          <MobileNotice
            message={`Membership status: ${status.membership_status}. Your verified email is ${status.email}. You can return later; this app will restore your membership status.`}
          />
          <MobileButton
            label="Sign out"
            onPress={() => void logout()}
            variant="secondary"
          />
        </>
      ) : stage === "profile" ? (
        <>
          <MobileNotice message={`Verified email: ${status.email}`} />
          <MobileField
            autoComplete="given-name"
            label="First name"
            onChangeText={setFirstName}
            textContentType="givenName"
            value={firstName}
          />
          <MobileField
            autoComplete="additional-name"
            label="Middle name (optional)"
            onChangeText={setMiddleName}
            value={middleName}
          />
          <MobileField
            autoComplete="family-name"
            label="Last name"
            onChangeText={setLastName}
            textContentType="familyName"
            value={lastName}
          />
          <MobileField
            autoComplete="tel"
            keyboardType="phone-pad"
            label="Phone number"
            onChangeText={setPhone}
            textContentType="telephoneNumber"
            value={phone}
          />
          <MobileButton
            disabled={
              !firstName.trim() || !lastName.trim() || !phone.trim()
            }
            label="Save profile and continue"
            loading={isBusy}
            onPress={() => void saveProfile()}
          />
        </>
      ) : stage === "kyc" ? (
        <>
          <MobileNotice message="KYC documents are optional and can be skipped. Uploaded files are encrypted before storage and never exposed as public asset URLs." />
          {(
            [
              "avatar",
              "national_id_front",
              "national_id_back",
              "passport",
              "kra_pin",
            ] as const
          ).map((kind) => (
            <MobileButton
              key={kind}
              label={`Choose ${assetLabel(kind, status)}`}
              loading={isBusy}
              onPress={() => void uploadAsset(kind)}
              variant="secondary"
            />
          ))}
          <MobileButton
            label="Back to profile"
            onPress={() => setStage("profile")}
            variant="secondary"
          />
          <MobileButton
            label="Skip KYC and review"
            loading={isBusy}
            onPress={() => setStage("review")}
            variant="secondary"
          />
        </>
      ) : (
        <>
          <MobileNotice
            message={`Verified email: ${status.email}\nLegal names: ${legalNames || "Not provided"}\nPhone number: ${phone.trim() || "Not provided"}\nEmail verification: ${status.email_verified ? "Verified" : "Not verified"}`}
          />
          <MobileNotice
            message={`Identity assets:\n${(["avatar", "national_id_front", "national_id_back", "passport", "kra_pin"] as const)
              .map((kind) => assetLabel(kind, status))
              .join("\n")}`}
          />
          <MobileLegalConsentSection
            documents={legalDocuments}
            error={legalDocumentsError}
            isLoading={legalDocumentsLoading}
            onChange={(nextValue) => {
              setLegalConsents(nextValue);
              setCompletionKey(createMobileIdempotencyKey());
            }}
            onRetry={retryLegalDocuments}
            value={legalConsents}
          />
          <MobileButton
            label="Edit profile"
            onPress={() => setStage("profile")}
            variant="secondary"
          />
          <MobileButton
            label="Edit identity documents"
            onPress={() => setStage("kyc")}
            variant="secondary"
          />
          <MobileButton
            disabled={!status.profile_complete || !legalConsentReady}
            label={staff ? "Complete onboarding and open workspace" : "Complete onboarding"}
            loading={isBusy}
            onPress={() => void finishOnboarding()}
          />
        </>
      )}
      {!isPendingMember ? (
        <MobileButton
          label="Sign out"
          onPress={() => void logout()}
          variant="secondary"
        />
      ) : null}
    </MobileScreen>
  );
}
