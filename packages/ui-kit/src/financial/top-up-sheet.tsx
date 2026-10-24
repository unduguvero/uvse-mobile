import type {
  ClientActionChallengeCreateSchema,
  ClientActionChallengeSchema,
  ClientActionChallengeVerifySchema,
  DarajaWalletTopUpCreateSchema,
  DarajaWalletTopUpPendingSchema,
  DarajaWalletTopUpStatusSchema,
} from "@undugu/contracts";
import { typography } from "@undugu/design-tokens";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  MobileButton,
  MobileField,
  MobileIconButton,
  MobileNotice,
  useMobileTheme,
} from "../foundation";
import {
  MobileFeatureState,
  MobileSectionTitle,
  MobileSurface,
} from "../dashboard";

const stepLabels = ["Phone", "Amount", "Security", "Review"] as const;
const automaticStatusChecks = 5;
const automaticStatusDelayMs = 3_000;

type TopUpStep = "phone" | "amount" | "security" | "review" | "status";
type PendingRequest = {
  idempotencyKey: string;
  payload: DarajaWalletTopUpCreateSchema;
};

export interface MobileClientWalletTopUpActions {
  cancelChallenge: (
    challengeId: string,
  ) => Promise<ClientActionChallengeSchema>;
  createChallenge: (
    payload: ClientActionChallengeCreateSchema,
  ) => Promise<ClientActionChallengeSchema>;
  createTopUp: (
    payload: DarajaWalletTopUpCreateSchema,
    idempotencyKey: string,
  ) => Promise<DarajaWalletTopUpStatusSchema>;
  getPendingTopUp: () => Promise<DarajaWalletTopUpPendingSchema>;
  getTopUpStatus: (intentId: string) => Promise<DarajaWalletTopUpStatusSchema>;
  verifyChallenge: (
    challengeId: string,
    payload: ClientActionChallengeVerifySchema,
  ) => Promise<ClientActionChallengeSchema>;
}

function normalizeKenyanPhoneNumber(value: string) {
  return value.trim().replace(/[()\s-]/g, "");
}

function isValidKenyanPhoneNumber(value: string) {
  return /^(?:0[17]\d{8}|\+?254[17]\d{8})$/.test(
    normalizeKenyanPhoneNumber(value),
  );
}

function formatTopUpAmount(value: string | number) {
  const amount = Number(value);
  return Number.isFinite(amount)
    ? `KES ${amount.toLocaleString("en-KE", {
        maximumFractionDigits: 2,
        minimumFractionDigits: 2,
      })}`
    : "KES amount unavailable";
}

function statusDescription(intent: DarajaWalletTopUpStatusSchema) {
  switch (intent.state) {
    case "succeeded":
      return "Top-up confirmed. The wallet has been credited.";
    case "failed":
      return "The provider confirmed that this top-up was not completed.";
    case "reconciliation_required":
      return "The provider response needs another secure status check. No new request has been sent.";
    case "timed_out":
      return "Confirmation is taking longer than expected. Check this request before starting another.";
    case "created":
    case "dispatching":
    case "pending":
      return "Approve the Safaricom prompt, then check this request while we verify its status.";
  }
}

function isTerminalTopUpState(state: DarajaWalletTopUpStatusSchema["state"]) {
  return state === "succeeded" || state === "failed";
}

function getProgressSteps(step: TopUpStep) {
  const activeIndex = stepLabels.findIndex(
    (label) => label.toLowerCase() === step,
  );
  return stepLabels.map((label, index) => ({
    label,
    state:
      step === "status" || index < activeIndex
        ? ("complete" as const)
        : index === activeIndex
          ? ("current" as const)
          : ("next" as const),
  }));
}

function delay(milliseconds: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, milliseconds));
}

export function MobilePinField({
  onChangePin,
  value,
}: {
  onChangePin: (value: string) => void;
  value: string;
}) {
  const theme = useMobileTheme();
  return (
    <View className="gap-2">
      <Text
        className="text-sm text-basaltBlack dark:text-ivory"
        style={{ fontFamily: typography.fonts.body, fontWeight: "700" }}
      >
        Wallet PIN
      </Text>
      <TextInput
        accessibilityHint="Enter your four-digit Wallet PIN to authorize this exact top-up."
        accessibilityLabel="Wallet PIN"
        autoComplete="off"
        keyboardType="number-pad"
        maxLength={4}
        onChangeText={(nextValue) =>
          onChangePin(nextValue.replace(/\D/g, "").slice(0, 4))
        }
        secureTextEntry
        style={{
          backgroundColor: theme.colors.input,
          borderColor: theme.colors.border,
          borderRadius: theme.radii.control,
          borderWidth: 1,
          color: theme.colors.text,
          fontFamily: typography.fonts.mono,
          fontSize: 20,
          letterSpacing: 8,
          minHeight: 52,
          paddingHorizontal: 14,
          paddingVertical: 12,
        }}
        testID="wallet-pin-field"
        value={value}
      />
    </View>
  );
}

export function MobileWorkflowProgress({
  currentStep,
}: {
  currentStep: TopUpStep;
}) {
  const theme = useMobileTheme();
  const steps = getProgressSteps(currentStep);
  const activeStep = Math.max(
    0,
    steps.findIndex((step) => step.state === "current"),
  );
  return (
    <View
      accessibilityLabel={`Step ${activeStep + 1} of ${stepLabels.length}: ${steps[activeStep]?.label ?? "Complete"}`}
      accessibilityRole="text"
      className="gap-3"
    >
      <View className="flex-row gap-2">
        {steps.map((step) => (
          <View
            className="h-1.5 flex-1 rounded-full"
            key={step.label}
            style={{
              backgroundColor:
                step.state === "next"
                  ? theme.colors.border
                  : theme.colors.primary,
              opacity: step.state === "current" ? 1 : 0.58,
            }}
          />
        ))}
      </View>
      <Text
        className="text-xs text-seaGrey dark:text-radiantDawn"
        style={{ fontFamily: typography.fonts.body }}
      >
        {steps.map((step) => step.label).join(" · ")}
      </Text>
    </View>
  );
}

export function MobileClientWalletTopUpSheet({
  actions,
  createIdempotencyKey,
  initialPhoneNumber,
  onClose,
  visible,
}: {
  actions: MobileClientWalletTopUpActions;
  createIdempotencyKey: () => string;
  initialPhoneNumber?: string | null;
  onClose: () => void;
  visible: boolean;
}) {
  const theme = useMobileTheme();
  const insets = useSafeAreaInsets();
  const hasRecoveredOnOpen = useRef(false);
  const phoneWasEdited = useRef(false);
  const pendingRequest = useRef<PendingRequest | null>(null);
  const [amount, setAmount] = useState("");
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [phoneNumber, setPhoneNumber] = useState(initialPhoneNumber ?? "");
  const [pin, setPin] = useState("");
  const [recoveryFailed, setRecoveryFailed] = useState(false);
  const [recoveryLoading, setRecoveryLoading] = useState(false);
  const [step, setStep] = useState<TopUpStep>("phone");
  const [statusIntent, setStatusIntent] =
    useState<DarajaWalletTopUpStatusSchema | null>(null);
  const [submissionUnconfirmed, setSubmissionUnconfirmed] = useState(false);

  const recoverPendingTopUp = useCallback(async () => {
    setRecoveryLoading(true);
    setRecoveryFailed(false);
    setError(null);
    try {
      const response = await actions.getPendingTopUp();
      if (response.intent) {
        setStatusIntent(response.intent);
        setStep("status");
      } else {
        setStatusIntent(null);
      }
    } catch {
      setRecoveryFailed(true);
      setError(
        "We could not check for an existing top-up. Retry the status check before starting another request.",
      );
    } finally {
      setRecoveryLoading(false);
    }
  }, [actions]);

  useEffect(() => {
    if (!visible) {
      hasRecoveredOnOpen.current = false;
      phoneWasEdited.current = false;
      return;
    }
    if (!phoneWasEdited.current && initialPhoneNumber) {
      setPhoneNumber(initialPhoneNumber);
    }
    if (hasRecoveredOnOpen.current) return;

    hasRecoveredOnOpen.current = true;
    void recoverPendingTopUp();
  }, [initialPhoneNumber, recoverPendingTopUp, visible]);

  const checkTopUpStatus = useCallback(
    async (intentId: string, automatic = false) => {
      setIsBusy(true);
      setError(null);
      try {
        const checks = automatic ? automaticStatusChecks : 1;
        for (let attempt = 0; attempt < checks; attempt += 1) {
          if (attempt > 0) await delay(automaticStatusDelayMs);
          const nextIntent = await actions.getTopUpStatus(intentId);
          setStatusIntent(nextIntent);
          if (isTerminalTopUpState(nextIntent.state)) return;
        }
        setError(
          "The provider has not confirmed this top-up yet. You can safely check this same request again.",
        );
      } catch {
        setError(
          "We could not refresh this top-up status. Your request has not been retried; check the same request again.",
        );
      } finally {
        setIsBusy(false);
      }
    },
    [actions],
  );

  const closeSheet = async () => {
    if (challengeId && !pendingRequest.current) {
      try {
        await actions.cancelChallenge(challengeId);
      } catch {
        setError(
          "The security challenge could not be cancelled. Retry before closing; it will expire automatically.",
        );
        return;
      }
    }

    if (!pendingRequest.current) {
      setChallengeId(null);
      setPin("");
      setError(null);
      setStatusIntent(null);
      setStep("phone");
      setSubmissionUnconfirmed(false);
    }
    onClose();
  };

  const submitTopUp = async () => {
    setError(null);
    if (!pendingRequest.current) {
      if (!challengeId) {
        setError("Authorize this top-up before submitting it.");
        return;
      }
      pendingRequest.current = {
        idempotencyKey: createIdempotencyKey(),
        payload: {
          amount: Number(amount).toFixed(2),
          authorization_challenge_id: challengeId,
          phone_number: normalizeKenyanPhoneNumber(phoneNumber),
        },
      };
    }

    const request = pendingRequest.current;
    let intentToPoll: string | null = null;
    setIsBusy(true);
    try {
      const intent = await actions.createTopUp(
        request.payload,
        request.idempotencyKey,
      );
      pendingRequest.current = null;
      setChallengeId(null);
      setSubmissionUnconfirmed(false);
      setStatusIntent(intent);
      setStep("status");
      if (!isTerminalTopUpState(intent.state)) {
        intentToPoll = intent.intent_id;
      }
    } catch {
      setSubmissionUnconfirmed(true);
      setError(
        "We could not confirm the submission. Checking for an existing request; if none appears, retry only this exact request.",
      );
      try {
        const response = await actions.getPendingTopUp();
        if (response.intent) {
          pendingRequest.current = null;
          setChallengeId(null);
          setSubmissionUnconfirmed(false);
          setStatusIntent(response.intent);
          setStep("status");
          setError(
            "We found your existing request. It has not been submitted again.",
          );
        } else {
          setError(
            "No unresolved top-up was found. Retry only this exact request so the same idempotency key can safely recover its result.",
          );
        }
      } catch {
        setError(
          "We could not confirm the result or check pending requests. Retry only this exact request; it uses the original idempotency key.",
        );
      }
    } finally {
      setIsBusy(false);
    }
    if (intentToPoll) {
      void checkTopUpStatus(intentToPoll, true);
    }
  };

  const continueWorkflow = async () => {
    setError(null);

    if (step === "phone") {
      if (!isValidKenyanPhoneNumber(phoneNumber)) {
        setError("Enter a valid Kenyan mobile number, such as 0712345678.");
        return;
      }
      setPhoneNumber(normalizeKenyanPhoneNumber(phoneNumber));
      setStep("amount");
      return;
    }

    if (step === "amount") {
      const numericAmount = Number(amount);
      if (
        !/^\d+$/.test(amount.trim()) ||
        !Number.isSafeInteger(numericAmount) ||
        numericAmount < 1
      ) {
        setError("Enter a whole-number amount of at least KES 1.");
        return;
      }
      setStep("security");
      return;
    }

    if (step === "security") {
      if (pin.length !== 4) {
        setError("Enter your 4-digit Wallet PIN to authorize this top-up.");
        return;
      }

      setIsBusy(true);
      try {
        const challenge =
          challengeId ??
          (
            await actions.createChallenge({
              intent: {
                amount: Number(amount).toFixed(2),
                currency: "KES",
                phone_number: normalizeKenyanPhoneNumber(phoneNumber),
              },
              operation: "wallets.profile.daraja_top_up",
            })
          ).challenge_id;
        if (!challengeId) setChallengeId(challenge);

        await actions.verifyChallenge(challenge, { pin });
        setPin("");
        setStep("review");
      } catch {
        setError(
          "The Wallet PIN could not be verified. Check it and try again; the top-up has not been submitted.",
        );
      } finally {
        setIsBusy(false);
      }
      return;
    }

    if (step === "review") {
      await submitTopUp();
    }
  };

  const goBack = async () => {
    setError(null);
    if (challengeId && !pendingRequest.current) {
      try {
        await actions.cancelChallenge(challengeId);
      } catch {
        setError(
          "The security challenge could not be cancelled. Retry before changing the top-up details.",
        );
        return;
      }
      setChallengeId(null);
    }
    setPin("");
    setStep(step === "phone" || step === "amount" ? "phone" : "amount");
  };

  const primaryLabel =
    step === "security"
      ? "Verify Wallet PIN"
      : step === "review"
        ? submissionUnconfirmed
          ? "Retry exact request"
          : "Submit top-up"
        : "Continue";
  const canContinue =
    !isBusy &&
    !recoveryLoading &&
    !recoveryFailed &&
    (step !== "review" ||
      !submissionUnconfirmed ||
      Boolean(pendingRequest.current));
  const workflowSteps = getProgressSteps(step);
  const currentStepNumber =
    workflowSteps.findIndex((workflowStep) => workflowStep.state === "current") +
    1;

  return (
    <Modal
      animationType="slide"
      onRequestClose={() => void closeSheet()}
      presentationStyle="fullScreen"
      transparent={false}
      visible={visible}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{
          backgroundColor: theme.colors.background,
          flex: 1,
          paddingBottom: Math.max(insets.bottom, 16),
          paddingTop: Math.max(insets.top, 16),
        }}
      >
        <View className="flex-row items-center justify-between px-5 py-3">
          <Text
            accessibilityRole="header"
            className="text-xl text-basaltBlack dark:text-ivory"
            style={{ fontFamily: typography.fonts.heading }}
          >
            Top up personal wallet
          </Text>
          <MobileIconButton
            accessibilityLabel="Close top-up"
            icon="close-outline"
            onPress={() => void closeSheet()}
            variant="subtle"
          />
        </View>

        <ScrollView
          className="flex-1"
          contentContainerClassName="gap-5 px-5 pb-8"
          keyboardShouldPersistTaps="handled"
        >
          {step !== "status" ? (
            <>
              <MobileWorkflowProgress currentStep={step} />
              <Text
                className="text-sm text-seaGrey dark:text-radiantDawn"
                style={{ fontFamily: typography.fonts.body }}
              >
                Step {currentStepNumber} of {stepLabels.length}
              </Text>
            </>
          ) : null}

          {recoveryLoading ? (
            <MobileFeatureState
              description="Checking whether a previous wallet top-up still needs confirmation."
              kind="loading"
              title="Checking existing requests"
            />
          ) : null}
          {recoveryFailed ? (
            <>
              <MobileNotice message={error ?? "Top-up status is unavailable."} tone="error" />
              <MobileButton
                label="Retry status check"
                loading={isBusy}
                onPress={() => void recoverPendingTopUp()}
                variant="secondary"
              />
            </>
          ) : null}

          {error && !recoveryFailed ? (
            <MobileNotice message={error} tone="error" />
          ) : null}

          {step === "phone" ? (
            <View className="gap-4">
              <MobileSectionTitle title="Where should we send the prompt?" />
              <Text
                className="text-sm leading-5 text-seaGrey dark:text-radiantDawn"
                style={{ fontFamily: typography.fonts.body }}
              >
                Enter the Safaricom number that will receive the secure payment
                prompt. You will confirm the exact number and amount before
                submitting.
              </Text>
              <MobileField
                autoComplete="tel"
                keyboardType="phone-pad"
                label="Safaricom phone number"
                onChangeText={(nextValue) => {
                  phoneWasEdited.current = true;
                  setPhoneNumber(nextValue);
                }}
                placeholder="0712345678"
                value={phoneNumber}
              />
            </View>
          ) : null}

          {step === "amount" ? (
            <View className="gap-4">
              <MobileSectionTitle title="Choose an amount" />
              <Text
                className="text-sm leading-5 text-seaGrey dark:text-radiantDawn"
                style={{ fontFamily: typography.fonts.body }}
              >
                Enter a whole-number amount in Kenyan shillings. No funds are
                credited until the provider status is securely confirmed.
              </Text>
              <MobileField
                accessibilityHint="Enter a whole-number amount of at least one Kenyan shilling."
                keyboardType="number-pad"
                label="Amount in Kenyan shillings"
                onChangeText={(nextValue) =>
                  setAmount(nextValue.replace(/\D/g, ""))
                }
                placeholder="500"
                value={amount}
              />
            </View>
          ) : null}

          {step === "security" ? (
            <View className="gap-4">
              <MobileSectionTitle title="Authorize this top-up" />
              <Text
                className="text-sm leading-5 text-seaGrey dark:text-radiantDawn"
                style={{ fontFamily: typography.fonts.body }}
              >
                Your Wallet PIN authorizes only this phone number and amount.
                The Safaricom payment prompt is a separate confirmation.
              </Text>
              <MobilePinField onChangePin={setPin} value={pin} />
            </View>
          ) : null}

          {step === "review" ? (
            <View className="gap-3">
              <MobileSectionTitle title="Review top-up details" />
              <MobileSurface>
                <View className="gap-4">
                  <View className="gap-1">
                    <Text
                      className="text-xs uppercase tracking-widest text-seaGrey dark:text-radiantDawn"
                      style={{ fontFamily: typography.fonts.body }}
                    >
                      Safaricom number
                    </Text>
                    <Text
                      className="text-base text-basaltBlack dark:text-ivory"
                      style={{ fontFamily: typography.fonts.mono }}
                    >
                      {phoneNumber}
                    </Text>
                  </View>
                  <View className="gap-1">
                    <Text
                      className="text-xs uppercase tracking-widest text-seaGrey dark:text-radiantDawn"
                      style={{ fontFamily: typography.fonts.body }}
                    >
                      Top-up amount
                    </Text>
                    <Text
                      className="text-2xl text-blindForest dark:text-ivory"
                      style={{ fontFamily: typography.fonts.heading }}
                    >
                      {formatTopUpAmount(amount)}
                    </Text>
                  </View>
                </View>
              </MobileSurface>
              <Text
                className="text-sm leading-5 text-seaGrey dark:text-radiantDawn"
                style={{ fontFamily: typography.fonts.body }}
              >
                Submit once, then approve the Safaricom prompt. If the response
                is interrupted, retrying will recover the same request.
              </Text>
            </View>
          ) : null}

          {step === "status" && statusIntent ? (
            <View className="gap-4">
              <MobileSectionTitle title="Top-up status" />
              <MobileSurface>
                <View className="gap-3">
                  <Text
                    accessibilityRole="header"
                    className="text-xl capitalize text-basaltBlack dark:text-ivory"
                    style={{ fontFamily: typography.fonts.heading }}
                  >
                    {statusIntent.state.replaceAll("_", " ")}
                  </Text>
                  <Text
                    className="text-sm leading-5 text-seaGrey dark:text-radiantDawn"
                    style={{ fontFamily: typography.fonts.body }}
                  >
                    {statusDescription(statusIntent)}
                  </Text>
                  <Text
                    className="text-lg text-basaltBlack dark:text-ivory"
                    style={{ fontFamily: typography.fonts.heading }}
                  >
                    {formatTopUpAmount(statusIntent.amount.amount)}
                  </Text>
                  <Text
                    className="text-sm text-seaGrey dark:text-radiantDawn"
                    style={{ fontFamily: typography.fonts.body }}
                  >
                    Safaricom number ending in {statusIntent.phone_last_four}
                  </Text>
                </View>
              </MobileSurface>
              {!isTerminalTopUpState(statusIntent.state) ? (
                <MobileButton
                  label="Check same request"
                  loading={isBusy}
                  onPress={() => void checkTopUpStatus(statusIntent.intent_id)}
                  variant="secondary"
                />
              ) : null}
              {isTerminalTopUpState(statusIntent.state) ? (
                <MobileButton
                  label="Start another top-up"
                  onPress={() => {
                    pendingRequest.current = null;
                    setAmount("");
                    setChallengeId(null);
                    setError(null);
                    setPin("");
                    setStatusIntent(null);
                    setStep("phone");
                    setSubmissionUnconfirmed(false);
                  }}
                  variant="secondary"
                />
              ) : null}
            </View>
          ) : null}
        </ScrollView>

        {step !== "status" && !recoveryLoading && !recoveryFailed ? (
          <View className="gap-3 border-t border-radiantDawn px-5 pt-4 dark:border-norfolkGreen">
            {step !== "phone" ? (
              <MobileButton
                disabled={isBusy}
                label="Back"
                onPress={() => void goBack()}
                variant="secondary"
              />
            ) : null}
            <MobileButton
              disabled={!canContinue}
              label={primaryLabel}
              loading={isBusy}
              onPress={() => void continueWorkflow()}
            />
          </View>
        ) : null}

        {isBusy && step === "status" ? (
          <View
            accessibilityLabel="Checking top-up status"
            className="items-center py-3"
          >
            <ActivityIndicator color={theme.colors.primary} />
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </Modal>
  );
}
