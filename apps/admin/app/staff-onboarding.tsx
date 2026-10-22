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

export default function StaffOnboardingScreen() {
  const {
    completeOnboarding,
    error,
    isBusy,
    logout,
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
    } else if (state.kind === "admin") {
      router.replace("/workspace");
    } else if (state.kind === "staff_onboarding") {
      setFirstName(state.status.profile.first_name ?? "");
      setLastName(state.status.profile.last_name ?? "");
      setPhone(state.status.profile.phone ?? "");
    }
  }, [state]);

  if (state.kind !== "staff_onboarding") {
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
      router.replace("/");
    } catch (requestError) {
      setLocalError(
        requestError instanceof Error
          ? requestError.message
          : "Onboarding could not be completed. Retry.",
      );
    }
  }

  const status = state.status;
  return (
    <MobileScreen>
      <MobileHeading
        subtitle={`Invitation for ${status.invited_role.replaceAll("_", " ")} at ${status.invited_scope_name}. Complete your profile before entering the workspace.`}
        title="Complete staff onboarding"
      />
      {error || localError ? (
        <MobileNotice message={localError ?? error ?? ""} tone="error" />
      ) : null}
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
      {status.profile_complete ? (
        <MobileNotice
          message="Your required profile details are saved. Continue to your assigned workspace."
          tone="success"
        />
      ) : null}
      <MobileButton
        label="Save profile"
        loading={isBusy}
        onPress={() => void saveProfile()}
        variant="secondary"
      />
      <MobileButton
        disabled={
          !status.profile_complete ||
          !firstName.trim() ||
          !lastName.trim() ||
          !phone.trim()
        }
        label="Complete onboarding and continue"
        loading={isBusy}
        onPress={() => void complete()}
      />
      <MobileButton
        label="Sign out"
        onPress={() => void logout()}
        variant="secondary"
      />
    </MobileScreen>
  );
}
