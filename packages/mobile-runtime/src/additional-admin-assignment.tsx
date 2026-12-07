import { ApiError } from "@undugu/api";
import type { InvitationView } from "@undugu/contracts";
import { Button } from "@uvse/nativekit/components/buttons";
import { InlineAlert } from "@uvse/nativekit/components/feedback";
import {
  SessionTextField as TextField,
  SessionTOTPInput as TOTPInput,
} from "./session-activity";
import { NKText } from "@uvse/nativekit/components/layouts";
import { BottomSheet } from "@uvse/nativekit/components/overlays";
import { useEffect, useRef, useState } from "react";
import { AppState, View } from "react-native";
import { createMobileIdempotencyKey } from "./idempotency";
import { parseInvitationProof } from "./invitation";
import { useMobileSession } from "./session";

const roleLabels = new Map([
  ["foundation_admin", "Foundation administrator"],
  ["branch_admin", "Branch administrator"],
  ["cbo_admin", "CBO administrator"],
  ["group_leader", "Group leader"],
]);

export function AdditionalAdminAssignment({ onClose, onAccepted }: {
  onClose: () => void;
  onAccepted: () => void;
}) {
  const session = useMobileSession();
  const active = useRef(true);
  const inFlight = useRef(false);
  const [email, setEmail] = useState("");
  const [input, setInput] = useState("");
  const [code, setCode] = useState("");
  const [review, setReview] = useState<{ invitation: InvitationView; proof: string; key: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const proof = parseInvitationProof(input, "admin");
  const validEmail = /^\S+@\S+\.\S+$/.test(email.trim());

  useEffect(() => {
    active.current = true;
    const listener = AppState.addEventListener("change", (state) => {
      if (state !== "active") setCode("");
    });
    return () => {
      active.current = false;
      listener.remove();
    };
  }, []);

  async function run(command: () => Promise<void>) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      await command();
    } catch (failure) {
      if (active.current) setError(failure instanceof ApiError ? failure.message : "Unable to confirm the assignment. Check your connection and retry.");
    } finally {
      inFlight.current = false;
      if (active.current) setBusy(false);
    }
  }

  function loadReview() {
    if (!proof || !validEmail) return;
    void run(async () => {
      const invitation = await session.services.api.resolveInvitation({ proof, audience: "admin", email: email.trim() });
      if (!active.current) return;
      if (invitation.audience !== "admin" || !roleLabels.has(invitation.target_role)) {
        setError("This invitation is for a different onboarding process.");
        return;
      }
      setReview({ invitation, proof, key: createMobileIdempotencyKey() });
      setInput("");
      setEmail("");
    });
  }

  function accept() {
    if (!review || !/^\d{6}$/.test(code)) return;
    void run(async () => {
      setCode("");
      const result = await session.acceptAdditionalAdminAssignment({ proof: review.proof, expected_revision: review.invitation.revision }, code, review.key);
      if (!result || !active.current) return;
      if (result.id !== review.invitation.id || result.role !== review.invitation.target_role) {
        setError("The API did not confirm this invitation. Reopen the workspace switcher to check the assignment.");
        return;
      }
      onAccepted();
    });
  }

  return (
    <BottomSheet
      visible
      size="large"
      title={review ? "Review workspace assignment" : "Accept a workspace invitation"}
      onClose={() => { if (!inFlight.current) onClose(); }}
      footer={review ? (
        <Button fullWidth disabled={busy || !/^\d{6}$/.test(code)} loading={busy} onPress={accept}>Accept workspace assignment</Button>
      ) : (
        <Button fullWidth disabled={busy || !proof || !validEmail} loading={busy} onPress={loadReview}>Review workspace invitation</Button>
      )}
    >
      <View style={{ gap: 12 }}>
        {review ? (
          <>
            <NKText variant="heading">{review.invitation.scope_name}</NKText>
            <NKText>{roleLabels.get(review.invitation.target_role)} · {review.invitation.masked_email}</NKText>
            <TOTPInput label="Authenticator code for workspace assignment" value={code} onChange={setCode} length={6} disabled={busy} />
          </>
        ) : (
          <>
            <TextField label="Invitation code or link" value={input} onChangeText={setInput} autoCapitalize="none" autoCorrect={false} autoComplete="off" editable={!busy} maxLength={180} />
            <TextField label="Invited account email" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="off" editable={!busy} />
          </>
        )}
        {error ? <InlineAlert tone="danger" message={error} /> : null}
      </View>
    </BottomSheet>
  );
}
