import type {
  AccountDeletionStatusSchema,
  StepUpVerificationSchema,
} from "@undugu/contracts";
import { useCallback, useEffect, useRef, useState } from "react";
import { Linking } from "react-native";
import { createMobileIdempotencyKey } from "./idempotency";
import { useMobileSession } from "./session";
import {
  MobileButton,
  MobileField,
  MobileHeading,
  MobileNotice,
  MobileScreen,
} from "./ui";

function statusMessage(status: AccountDeletionStatusSchema): string {
  if (status.status === "held") {
    if (status.last_error_code === "FINANCIAL_SETTLEMENT_REQUIRED") {
      return "Deletion is on hold because a personal-wallet balance, open withdrawal, or outstanding loan needs settlement. The system will recheck automatically.";
    }
    return "Deletion is on hold while a required secure cleanup step is retried. Contact support if this continues.";
  }
  if (status.status === "processing") {
    return "Secure deletion is in progress. Your account is unavailable while the cleanup completes.";
  }
  if (status.status === "completed") {
    return "Account deletion is complete.";
  }
  if (status.status === "cancelled") {
    return "The deletion request was cancelled. Your account is available again.";
  }
  return `Your account is deactivated and scheduled for deletion on ${new Date(status.scheduled_for).toLocaleString()}. To cancel during the grace period, use the single-use link sent to your verified email.`;
}

export function MobileAccountDeletion() {
  const {
    error,
    getAccountDeletionStatus,
    isBusy,
    requestAccountDeletion,
    verifyStepUp,
  } = useMobileSession();
  const [deletion, setDeletion] = useState<AccountDeletionStatusSchema | null>(
    null,
  );
  const [isLoadingStatus, setIsLoadingStatus] = useState(true);
  const [password, setPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const [statusLoadError, setStatusLoadError] = useState<string | null>(null);
  const idempotencyKey = useRef<string | null>(null);
  const didLoadStatus = useRef(false);
  const isMounted = useRef(false);

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  const loadStatus = useCallback(async () => {
    if (didLoadStatus.current) return;
    didLoadStatus.current = true;
    setIsLoadingStatus(true);
    setStatusLoadError(null);
    void getAccountDeletionStatus()
      .then((status) => {
        if (isMounted.current) setDeletion(status);
      })
      .catch((statusError: unknown) => {
        if (isMounted.current) {
          setStatusLoadError(
            statusError instanceof Error
              ? statusError.message
              : "Deletion status could not be loaded. Try again.",
          );
        }
      })
      .finally(() => {
        if (isMounted.current) setIsLoadingStatus(false);
      });
  }, [getAccountDeletionStatus]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const hasOpenRequest =
    deletion !== null &&
    ["pending", "processing", "held"].includes(deletion.status);
  const canRequest =
    confirmation === "DELETE" &&
    password.length > 0 &&
    (totpCode.length === 6 || recoveryCode.trim().length > 0) &&
    statusLoadError === null;

  function retryStatusLoad() {
    didLoadStatus.current = false;
    void loadStatus();
  }

  async function scheduleDeletion() {
    if (!canRequest) return;
    setLocalError(null);
    try {
      const verification: StepUpVerificationSchema = {
        password,
        scope: "account.delete",
        ...(recoveryCode.trim()
          ? { recovery_code: recoveryCode.trim() }
          : { totp_code: totpCode }),
      };
      const grant = await verifyStepUp(verification);
      idempotencyKey.current ??= createMobileIdempotencyKey();
      const created = await requestAccountDeletion(
        grant.step_up_token,
        idempotencyKey.current,
      );
      idempotencyKey.current = null;
      setDeletion(created);
      setPassword("");
      setTotpCode("");
      setRecoveryCode("");
      setConfirmation("");
    } catch (requestError) {
      setLocalError(
        requestError instanceof Error
          ? requestError.message
          : "The deletion request could not be completed. Try again.",
      );
    }
  }

  return (
    <MobileScreen>
      <MobileHeading
        subtitle="Review the consequences and confirm with your password and a registered second factor."
        title="Personal account settings"
      />
      {error || localError || statusLoadError ? (
        <MobileNotice
          message={localError ?? statusLoadError ?? error ?? ""}
          tone="error"
        />
      ) : null}
      {statusLoadError ? (
        <MobileButton
          label="Retry status check"
          loading={isLoadingStatus}
          onPress={retryStatusLoad}
          variant="secondary"
        />
      ) : null}
      {isLoadingStatus ? (
        <MobileNotice message="Checking account-deletion status..." tone="info" />
      ) : deletion ? (
        <MobileNotice
          message={statusMessage(deletion)}
          tone={deletion.status === "completed" ? "success" : "info"}
        />
      ) : null}
      {hasOpenRequest ? (
        <MobileNotice
          message="The cancellation link is sent to your verified email and can be used once before the scheduled deletion date."
          tone="info"
        />
      ) : deletion?.status === "completed" ? null : (
        <>
          <MobileNotice
            message="Your profile is deactivated immediately. After 30 days, ordinary profile, contact, location, KYC, and personalized certificate data are erased. Financial, ledger, and legally required audit records are retained in minimized form. Deletion may be held while financial obligations are unsettled."
            tone="info"
          />
          <MobileField
            autoComplete="current-password"
            label="Account password"
            onChangeText={setPassword}
            secureTextEntry
            value={password}
          />
          <MobileField
            keyboardType="number-pad"
            label="Authenticator code"
            maxLength={6}
            onChangeText={setTotpCode}
            placeholder="6-digit code, or use a recovery code below"
            value={totpCode}
          />
          <MobileField
            autoCapitalize="characters"
            label="Recovery code (optional)"
            onChangeText={setRecoveryCode}
            value={recoveryCode}
          />
          <MobileNotice
            message="Type DELETE to confirm that you understand this request cannot be reversed after erasure begins."
            tone="info"
          />
          <MobileField
            autoCapitalize="characters"
            label="Confirmation"
            onChangeText={setConfirmation}
            value={confirmation}
          />
          <MobileButton
            disabled={!canRequest || isLoadingStatus}
            label="Schedule account deletion"
            loading={isBusy}
            onPress={() => void scheduleDeletion()}
          />
        </>
      )}
    </MobileScreen>
  );
}

function cancellationTokenFromUrl(url: string): string | null {
  const separator = url.indexOf("#");
  if (separator < 0) return null;
  return new URLSearchParams(url.slice(separator + 1)).get("token");
}

export function MobileAccountDeletionCancellation() {
  const { cancelAccountDeletion } = useMobileSession();
  const [isProcessing, setIsProcessing] = useState(true);
  const [isCancelled, setIsCancelled] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState<string | null>(null);
  const processedToken = useRef<string | null>(null);
  const isMounted = useRef(false);

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  const processCancellationToken = useCallback(
    async (token: string, retry = false) => {
      if (processedToken.current === token && !retry) return;
      processedToken.current = token;
      if (isMounted.current) {
        setError(null);
        setIsProcessing(true);
      }
      try {
        await cancelAccountDeletion(token);
        if (isMounted.current) {
          setRetryToken(null);
          setIsCancelled(true);
        }
      } catch (cancelError) {
        if (isMounted.current) {
          setRetryToken(token);
          setError(
            cancelError instanceof Error
              ? cancelError.message
              : "The cancellation link is invalid or has expired.",
          );
        }
      } finally {
        if (isMounted.current) setIsProcessing(false);
      }
    },
    [cancelAccountDeletion],
  );

  useEffect(() => {
    async function handleUrl(url: string | null | undefined) {
      const token = url ? cancellationTokenFromUrl(url) : null;
      if (!token || token.length < 32 || token.length > 128) {
        if (isMounted.current) {
          setError("This cancellation link is invalid or has expired.");
          setIsProcessing(false);
        }
        return;
      }
      await processCancellationToken(token);
    }

    const subscription = Linking.addEventListener("url", ({ url }) => {
      void handleUrl(url);
    });
    void Linking.getInitialURL()
      .then((url) => handleUrl(url))
      .catch((linkError: unknown) => {
        if (isMounted.current) {
          setError(
            linkError instanceof Error
              ? linkError.message
              : "The cancellation link could not be opened.",
          );
          setIsProcessing(false);
        }
      });
    return () => {
      subscription.remove();
    };
  }, [processCancellationToken]);

  return (
    <MobileScreen>
      <MobileHeading
        subtitle="This single-use action restores access before the scheduled erasure."
        title="Cancel account deletion"
      />
      {isProcessing ? (
        <MobileNotice message="Checking your cancellation link..." tone="info" />
      ) : null}
      {isCancelled ? (
        <MobileNotice
          message="Your deletion request was cancelled. You may sign in again."
          tone="success"
        />
      ) : null}
      {error ? <MobileNotice message={error} tone="error" /> : null}
      {retryToken ? (
        <MobileButton
          label="Retry cancellation"
          loading={isProcessing}
          onPress={() => void processCancellationToken(retryToken, true)}
          variant="secondary"
        />
      ) : null}
    </MobileScreen>
  );
}
