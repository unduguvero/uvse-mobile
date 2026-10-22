import {
  MobileButton,
  MobileField,
  MobileHeading,
  MobileNotice,
  MobileScreen,
  canInviteMemberFromWorkspace,
  useMobileSession,
} from "@undugu/mobile-runtime";
import { router } from "expo-router";
import { useEffect, useState } from "react";

export default function AdminMemberInvitationScreen() {
  const { createMemberInvitation, error, isBusy, state } = useMobileSession();
  const [email, setEmail] = useState("");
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
    setLocalError(null);
    setNotice(null);
    try {
      const invitation = await createMemberInvitation(email);
      if (invitation.delivery_status !== "delivered") {
        setLocalError(
          `The invitation was created, but email delivery is not confirmed (status: ${invitation.delivery_status}). Check delivery before retrying.`,
        );
        return;
      }
      setNotice(`Invitation email sent to ${invitation.recipient_email}.`);
      setEmail("");
    } catch (requestError) {
      setLocalError(
        requestError instanceof Error
          ? requestError.message
          : "The invitation could not be confirmed. Check the invitation status before retrying.",
      );
    }
  }

  return (
    <MobileScreen>
      <MobileHeading
        subtitle={
          selected
            ? `Invite a Member to ${selected.scope_name}. The server checks your role and workspace scope.`
            : "Select an authorized workspace before inviting a Member."
        }
        title="Invite a Member"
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
          <MobileField
            autoComplete="email"
            keyboardType="email-address"
            label="Member email address"
            maxLength={254}
            onChangeText={setEmail}
            value={email}
          />
          <MobileButton
            disabled={!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())}
            label="Send invitation"
            loading={isBusy}
            onPress={() => void submitInvitation()}
          />
        </>
      )}
    </MobileScreen>
  );
}
