import { MobileButton, MobileField, MobileHeading, MobileNotice, MobileScreen } from "@undugu/ui-kit";
import { createMobileIdempotencyKey, canInviteMemberFromWorkspace, useMobileSession } from "@undugu/mobile-runtime";
import type {
  BulkOnboardingInvitationPreviewSchema,
  BulkOnboardingInvitationResultSchema,
} from "@undugu/contracts";
import { router } from "expo-router";
import { useEffect, useState } from "react";

type InvitationMode = "single" | "bulk";

export default function AdminMemberInvitationScreen() {
  const {
    createBulkMemberInvitations,
    createMemberInvitation,
    error,
    isBusy,
    previewMemberInvitations,
    state,
  } = useMobileSession();
  const [mode, setMode] = useState<InvitationMode>("single");
  const [email, setEmail] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [csvText, setCsvText] = useState("");
  const [preview, setPreview] =
    useState<BulkOnboardingInvitationPreviewSchema | null>(null);
  const [bulkResult, setBulkResult] =
    useState<BulkOnboardingInvitationResultSchema | null>(null);
  const [bulkIdempotencyKey, setBulkIdempotencyKey] = useState<string | null>(
    null,
  );
  const [localError, setLocalError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (state.kind === "signed_out") {
      router.replace("/login");
    }
  }, [state.kind]);

  if (state.kind !== "admin") {
    return null;
  }

  const selected = state.workspace.assignments.find(
    (assignment) => assignment.assignment_id === state.selectedAssignmentId,
  );
  const canInvite = canInviteMemberFromWorkspace(selected);

  async function submitInvitation() {
    if (!canInviteMemberFromWorkspace(selected)) {
      setLocalError("Select an authorized Member-inviting workspace first.");
      return;
    }
    setLocalError(null);
    setNotice(null);
    try {
      const invitation = await createMemberInvitation({
        email: email.trim(),
        first_name: firstName.trim() || undefined,
        last_name: lastName.trim() || undefined,
        phone: phone.trim() || undefined,
        scope_id: selected.scope_id,
        scope_type: selected.scope_type,
        target_role: "member",
      });
      if (invitation.delivery_status !== "delivered") {
        setLocalError(
          `The invitation was created, but email delivery is not confirmed (status: ${invitation.delivery_status}). Check delivery before retrying.`,
        );
        return;
      }
      setNotice(`Invitation email sent to ${invitation.recipient_email}.`);
      setEmail("");
      setFirstName("");
      setLastName("");
      setPhone("");
    } catch (requestError) {
      setLocalError(
        requestError instanceof Error
          ? requestError.message
          : "The invitation could not be confirmed. Check the invitation status before retrying.",
      );
    }
  }

  function updateCsvText(value: string) {
    setCsvText(value);
    setPreview(null);
    setBulkResult(null);
    setBulkIdempotencyKey(null);
    setLocalError(null);
    setNotice(null);
  }

  async function chooseCsvFile() {
    setLocalError(null);
    try {
      const DocumentPicker = await import("expo-document-picker");
      const selection = await DocumentPicker.getDocumentAsync({
        copyToCacheDirectory: true,
        multiple: false,
        type: ["text/csv", "text/plain", "application/vnd.ms-excel"],
      });
      if (selection.canceled) return;
      const file = selection.assets[0];
      if (!file) {
        throw new Error("No CSV file was selected.");
      }
      if (!file.name.toLowerCase().endsWith(".csv")) {
        throw new Error("Choose a .csv file.");
      }
      if (file.size !== undefined && file.size > 256 * 1024) {
        throw new Error("CSV files must be 256 KiB or smaller.");
      }
      const response = await fetch(file.uri);
      if (!response.ok) {
        throw new Error("The selected CSV file could not be read.");
      }
      updateCsvText(await response.text());
    } catch (requestError) {
      setLocalError(
        requestError instanceof Error
          ? requestError.message
          : "The CSV file could not be opened. Try again.",
      );
    }
  }

  async function previewBulk() {
    setLocalError(null);
    setNotice(null);
    try {
      const result = await previewMemberInvitations(csvText);
      setPreview(result);
      setBulkResult(null);
      setBulkIdempotencyKey(createMobileIdempotencyKey());
    } catch (requestError) {
      setLocalError(
        requestError instanceof Error
          ? requestError.message
          : "The CSV could not be validated. Check it and retry.",
      );
    }
  }

  async function submitBulk() {
    if (!bulkIdempotencyKey) return;
    setLocalError(null);
    setNotice(null);
    try {
      const result = await createBulkMemberInvitations(
        csvText,
        bulkIdempotencyKey,
      );
      setBulkResult(result);
      setNotice(
        `Invitations issued: ${result.issued_count}; delivery failed: ${result.delivery_failed_count}; invalid rows: ${result.invalid_count}.`,
      );
    } catch (requestError) {
      setLocalError(
        requestError instanceof Error
          ? requestError.message
          : "Bulk invitations could not be confirmed. Retry safely.",
      );
    }
  }

  return (
    <MobileScreen>
      <MobileHeading
        subtitle={
          selected
            ? `Invite Members to ${selected.scope_name}. The server checks your role and workspace scope.`
            : "Select an authorized workspace before inviting Members."
        }
        title="Invite Members"
      />
      <MobileButton
        label="Back to workspaces"
        onPress={() => router.replace("/workspace")}
        variant="secondary"
      />
      {error || localError ? (
        <MobileNotice message={localError ?? error ?? ""} tone="error" />
      ) : null}
      {notice ? <MobileNotice message={notice} tone="success" /> : null}
      {!canInvite ? (
        <MobileNotice
          message="Select an assigned CBO Admin or Group Leader workspace to create a Member invitation."
          tone="info"
        />
      ) : (
        <>
          <MobileButton
            label={
              mode === "single"
                ? "Switch to bulk invitations"
                : "Switch to one invitation"
            }
            onPress={() => {
              setMode(mode === "single" ? "bulk" : "single");
              setLocalError(null);
              setNotice(null);
            }}
            variant="secondary"
          />
          {mode === "single" ? (
            <>
              <MobileField
                autoComplete="email"
                keyboardType="email-address"
                label="Member email address"
                maxLength={254}
                onChangeText={setEmail}
                value={email}
              />
              <MobileField
                autoComplete="given-name"
                label="First name (optional)"
                maxLength={100}
                onChangeText={setFirstName}
                value={firstName}
              />
              <MobileField
                autoComplete="family-name"
                label="Last name (optional)"
                maxLength={100}
                onChangeText={setLastName}
                value={lastName}
              />
              <MobileField
                autoComplete="tel"
                keyboardType="phone-pad"
                label="Phone number (optional)"
                maxLength={20}
                onChangeText={setPhone}
                value={phone}
              />
              <MobileButton
                disabled={!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())}
                label="Send invitation"
                loading={isBusy}
                onPress={() => void submitInvitation()}
              />
            </>
          ) : (
            <>
              <MobileNotice
                message="Use a CSV with an email column and optional first_name, last_name, and phone columns. File uploads are limited to 256 KiB and 500 rows."
              />
              <MobileButton
                label="Choose CSV file"
                loading={isBusy}
                onPress={() => void chooseCsvFile()}
                variant="secondary"
              />
              <MobileField
                accessibilityHint="Paste CSV rows beginning with email, with optional first_name, last_name, and phone columns."
                label="CSV contents"
                multiline
                numberOfLines={7}
                onChangeText={updateCsvText}
                textAlignVertical="top"
                value={csvText}
              />
              <MobileButton
                disabled={!csvText.trim()}
                label="Preview invitations"
                loading={isBusy}
                onPress={() => void previewBulk()}
              />
              {preview ? (
                <>
                  <MobileNotice
                    message={`Valid rows: ${preview.valid_count}. Invalid rows: ${preview.invalid_count}.`}
                  />
                  {preview.rows.map((row) => (
                    <MobileNotice
                      key={row.row_number}
                      message={`Row ${row.row_number} (${row.email}): ${row.valid ? "ready" : row.errors.join(" ")}`}
                      tone={row.valid ? "info" : "error"}
                    />
                  ))}
                </>
              ) : null}
              <MobileButton
                disabled={
                  !preview ||
                  preview.valid_count === 0 ||
                  bulkResult !== null ||
                  !bulkIdempotencyKey
                }
                label="Send valid invitations"
                loading={isBusy}
                onPress={() => void submitBulk()}
              />
              {bulkResult ? (
                <>
                  {bulkResult.rows.map((row) => (
                    <MobileNotice
                      key={row.row_number}
                      message={`Row ${row.row_number}: ${row.status}${row.errors.length ? ` — ${row.errors.join(" ")}` : ""}`}
                      tone={row.status === "issued" ? "success" : "error"}
                    />
                  ))}
                </>
              ) : null}
            </>
          )}
        </>
      )}
    </MobileScreen>
  );
}
