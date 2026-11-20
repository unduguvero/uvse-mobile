import { useCallback } from "react";
import { useFocusEffect, useRouter, type Href } from "expo-router";
import {
  MobileInvitationScreen,
  MobileResumeScreen,
  MobileOnboardingStepScreen,
  getAllowedOnboardingStep,
  getOnboardingStep,
  getOnboardingStepPath,
  useMobileSession,
  type OnboardingStep,
} from "@undugu/mobile-runtime";

/** Router ownership stays with the app; runtime screens only request a step. */
export function OnboardingRoute({
  step,
  entry = "invitation",
}: {
  step?: OnboardingStep;
  entry?: "invitation" | "resume" | "business";
}) {
  const router = useRouter();
  const { state, audience } = useMobileSession();
  const status =
    state.kind === "continuation" && state.audience === audience
      ? state.status
      : null;
  const current = getOnboardingStep(status);
  const allowed = step ? getAllowedOnboardingStep(status, step) : current;
  const resumeRequired = state.kind === "resume_required";
  const navigate = useCallback(
    (next: OnboardingStep) => {
      router.replace(getOnboardingStepPath(next, audience) as Href);
    },
    [router, audience],
  );
  useFocusEffect(
    useCallback(() => {
      if (resumeRequired && entry !== "resume") {
        router.replace("/resume-setup" as Href);
      } else if (state.kind === "business" && state.audience === audience) {
        if (entry !== "business")
          router.replace(
            (audience === "client" ? "/member" : "/workspace") as Href,
          );
      } else if (
        (step ||
          entry === "business" ||
          state.kind === "completion_recovery" ||
          (entry === "resume" && status)) &&
        state.kind !== "restoring" &&
        !allowed
      ) {
        router.replace("/join");
      } else if (allowed && (!step || allowed !== step)) navigate(allowed);
    }, [
      state.kind,
      resumeRequired,
      audience,
      allowed,
      step,
      navigate,
      router,
      state,
      status,
      entry,
    ]),
  );
  return resumeRequired || entry === "resume" ? (
    <MobileResumeScreen />
  ) : step ? (
    <MobileOnboardingStepScreen step={step} onNavigateStep={navigate} />
  ) : (
    <MobileInvitationScreen />
  );
}
