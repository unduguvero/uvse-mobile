import {
  MobileButton,
  MobileField,
  MobileHeading,
  MobileNotice,
  MobileScreen,
  useMobileSession,
} from "@undugu/mobile-runtime";
import { router } from "expo-router";
import { useEffect, useState } from "react";

export default function MemberOnboardingScreen() {
  const {
    completeOnboarding,
    error,
    isBusy,
    logout,
    refresh,
    state,
    updateOnboardingProfile,
  } = useMobileSession();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (state.kind === "signed_out") {
      router.replace("/login");
    }
    if (state.kind === "client") {
      router.replace("/member");
    }
    if (state.kind === "onboarding") {
      setFirstName(state.status.profile.first_name ?? "");
      setLastName(state.status.profile.last_name ?? "");
      setPhone(state.status.profile.phone ?? "");
    }
  }, [state]);

  if (state.kind !== "onboarding") {
    return null;
  }

  async function saveProfile() {
    setLocalError(null);
    try {
      await updateOnboardingProfile({
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        phone: phone.trim(),
      });
    } catch (requestError) {
      setLocalError(
        requestError instanceof Error
          ? requestError.message
          : "Profile changes could not be saved. Retry.",
      );
    }
  }

  async function complete() {
    setLocalError(null);
    try {
      await completeOnboarding();
    } catch (requestError) {
      setLocalError(
        requestError instanceof Error
          ? requestError.message
          : "Onboarding could not be completed. Retry.",
      );
    }
  }

  const isPending = state.status.onboarding_state === "pending_membership";
  return (
    <MobileScreen>
      <MobileHeading
        subtitle={
          isPending
            ? "Your profile is complete. An authorized administrator must approve your membership."
            : "Add the required details to resume your Member enrollment."
        }
        title={isPending ? "Approval pending" : "Complete your profile"}
      />
      {error || localError ? (
        <MobileNotice message={localError ?? error ?? ""} tone="error" />
      ) : null}
      {isPending ? (
        <>
          <MobileNotice
            message={`Membership status: ${state.status.membership_status}. You can return later; this app will restore this onboarding session.`}
          />
          <MobileButton
            label="Check approval status"
            loading={isBusy}
            onPress={() => void refresh()}
            variant="secondary"
          />
        </>
      ) : (
        <>
          <MobileField
            autoComplete="given-name"
            label="First name"
            onChangeText={setFirstName}
            textContentType="givenName"
            value={firstName}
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
            label="Save profile"
            loading={isBusy}
            onPress={() => void saveProfile()}
            variant="secondary"
          />
          <MobileButton
            disabled={
              !state.status.profile_complete ||
              !firstName.trim() ||
              !lastName.trim() ||
              !phone.trim()
            }
            label="Complete onboarding"
            loading={isBusy}
            onPress={() => void complete()}
          />
        </>
      )}
      <MobileButton
        label="Sign out"
        onPress={() => void logout()}
        variant="secondary"
      />
    </MobileScreen>
  );
}
