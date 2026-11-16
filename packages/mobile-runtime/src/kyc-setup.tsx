import { ApiError } from "@undugu/api";
import type { KycDocumentType, KycView } from "@undugu/contracts";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import {
  MobileButton,
  MobileHeading,
  MobileNotice,
  useMobileTheme,
} from "@undugu/ui-kit";
import { pickPrivateDocument, PrivateDocumentError } from "./private-document";
import { useMobileSession } from "./session";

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
  onContinue,
}: { onContinue?: () => void } = {}) {
  const session = useMobileSession();
  const theme = useMobileTheme();
  const owner =
    session.state.kind === "continuation"
      ? session.state.status?.user_id
      : session.state.kind === "business"
        ? session.state.session?.user_id
        : undefined;
  const [snapshot, setSnapshot] = useState<KycView | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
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
  return (
    <View
      testID="identity-document-card"
      style={{
        backgroundColor: theme.colors.surface,
        borderColor: theme.colors.border,
        borderRadius: 20,
        borderWidth: 1,
        gap: 16,
        padding: 16,
      }}
    >
      <MobileHeading
        title="Identity documents (optional)"
        subtitle="You can skip this step and add documents later. Document review does not block account setup or change your permissions."
      />
      {snapshot ? (
        <MobileNotice message={statusLabels[snapshot.status]} />
      ) : null}
      <MobileNotice message="Choose a JPEG or PNG image up to 4 MiB. Your documents are private." />
      {snapshot?.documents.map((document) => (
        <MobileNotice
          key={document.id}
          message={`${documentLabels[document.document_type]} uploaded`}
        />
      ))}
      {snapshot &&
      snapshot.documents.length === 0 &&
      snapshot.status !== "skipped" ? (
        <MobileButton
          label="Skip identity documents for now"
          disabled={busy}
          onPress={() => {
            void run(async () => {
              const result = await session.skipKyc(snapshot.revision);
              if (result && mounted.current) onContinue?.();
              return result;
            });
          }}
          variant="secondary"
        />
      ) : null}
      {(Object.keys(documentLabels) as KycDocumentType[]).map((type) => (
        <MobileButton
          key={type}
          label={`Upload ${documentLabels[type].toLowerCase()}`}
          disabled={busy || !snapshot}
          onPress={() => {
            void run(async (isCurrent) => {
              const image = await pickPrivateDocument();
              if (!image || !isCurrent() || !snapshot) return null;
              return session.uploadKyc(type, snapshot.revision, image);
            });
          }}
          variant="secondary"
        />
      ))}
      {onContinue ? (
        <MobileButton
          label="Next"
          accessibilityLabel="Continue to Security"
          disabled={busy}
          onPress={onContinue}
        />
      ) : null}
      {error ? <MobileNotice tone="error" message={error} /> : null}
      <MobileButton
        label="Reload identity document status"
        disabled={busy}
        onPress={() => {
          void run(async () => {
            await session.refresh();
            return session.readKyc();
          });
        }}
        variant="secondary"
      />
    </View>
  );
}
