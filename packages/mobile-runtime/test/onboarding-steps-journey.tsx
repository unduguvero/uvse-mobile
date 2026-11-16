import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { Linking } from "react-native";
import { createMemorySessionStorage } from "@undugu/auth";
import type { OnboardingStateResponse, ProfileView } from "@undugu/contracts";
import {
  MobileInvitationScreen,
  MobileSessionProvider,
  createMobileServices,
} from "../src";

jest.mock("expo-crypto", () => ({
  randomUUID: jest.fn(() => "10000000-0000-4000-8000-000000000001"),
}));
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  deleteItemAsync: jest.fn(async () => undefined),
  setItemAsync: jest.fn(async () => undefined),
}));

export function onboardingStepsJourney(audience: "client" | "admin") {
  it("keeps Profile, optional KYC and Security on distinct numbered screens without premature summary or activation", async () => {
    jest.spyOn(Linking, "getInitialURL").mockResolvedValue(null);
    let profile: ProfileView | null = null;
    let kycStatus = "not_submitted",
      revision = 0,
      version = 1;
    const status = (): OnboardingStateResponse => ({
      user_id: "00000000-0000-4000-8000-000000000002",
      audience,
      purpose: "onboarding",
      email_verified: true,
      legal_current: true,
      state_version: version,
      next_action: profile ? "verify_totp" : "complete_profile",
      verification: null,
      allowed_actions: [],
      profile,
      kyc_status: kycStatus,
      kyc_revision: revision,
      gates: {
        email_verified: true,
        privacy_policy_current: true,
        terms_of_service_current: true,
        profile_complete: !!profile,
        totp_verified: false,
        recovery_codes_acknowledged: false,
        wallet_pin_configured: false,
      },
      capabilities: {
        profile: true,
        kyc: true,
        totp: true,
        wallet_pin: true,
        complete: true,
      },
    });
    const fetchImpl = jest.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const path = new URL(String(input)).pathname,
          base = `/api/v1/onboarding/${audience}`;
        if (path === "/api/v1/legal/current")
          return Response.json({ documents: [] });
        if (path === base + "/state") return Response.json(status());
        if (path === base + "/profile") {
          const body = JSON.parse(String(init?.body));
          profile = {
            first_name: body.first_name,
            middle_name: body.middle_name,
            last_name: body.last_name,
            phone: body.phone,
            email: "synthetic@example.test",
            email_verified: true,
            revision: 1,
          };
          version++;
          return Response.json(profile);
        }
        if (path === base + "/kyc")
          return Response.json({
            status: kycStatus,
            revision,
            organization_id: null,
            documents: [],
          });
        if (path === base + "/kyc/skip") {
          kycStatus = "skipped";
          revision++;
          version++;
          return Response.json({
            status: kycStatus,
            revision,
            organization_id: null,
            documents: [],
          });
        }
        throw new Error(
          "Unexpected API command in separated onboarding journey: " + path,
        );
      },
    );
    const storage = createMemorySessionStorage({
      access_token: "C".repeat(43),
      audience,
      purpose: "onboarding",
      session_id: "00000000-0000-4000-8000-000000000001",
      user_id: "00000000-0000-4000-8000-000000000002",
      expires_at: "2099-01-01T00:00:00Z",
    });
    const services = createMobileServices(audience, {
      baseUrl: "https://api.example",
      fetchImpl,
      storage,
    });
    const screen = await render(
      <MobileSessionProvider audience={audience} services={services}>
        <MobileInvitationScreen />
      </MobileSessionProvider>,
    );
    await waitFor(() => expect(screen.getByText("Step 1 of 4")).toBeTruthy());
    expect(screen.getByTestId("onboarding-progress-card")).toBeTruthy();
    expect(screen.getByTestId("profile-details-card")).toBeTruthy();
    expect(
      screen.getByLabelText("Account setup progress").props.accessibilityValue,
    ).toMatchObject({ min: 1, max: 4, now: 1 });
    expect(screen.queryByText("Identity documents (optional)")).toBeNull();
    expect(screen.queryByText("Secure your account")).toBeNull();
    await fireEvent.changeText(
      screen.getByLabelText("First name"),
      "Synthetic",
    );
    await fireEvent.changeText(screen.getByLabelText("Last name"), "Tester");
    await fireEvent.changeText(
      screen.getByLabelText("Phone number"),
      "+254700000002",
    );
    await fireEvent.press(screen.getByRole("button", { name: "Save profile" }));
    await waitFor(() => expect(screen.getByText("Profile saved")).toBeTruthy());
    await fireEvent.press(
      screen.getByRole("button", { name: "Continue to KYC" }),
    );
    await waitFor(() => expect(screen.getByText("Step 2 of 4")).toBeTruthy());
    expect(
      screen.getByLabelText("Account setup progress").props.accessibilityValue,
    ).toMatchObject({ min: 1, max: 4, now: 2 });
    expect(screen.queryByText("Complete your profile")).toBeNull();
    expect(screen.queryByText("Secure your account")).toBeNull();
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Skip identity documents for now" }),
      ).toBeTruthy(),
    );
    await fireEvent.press(
      screen.getByRole("button", { name: "Skip identity documents for now" }),
    );
    await waitFor(() => expect(screen.getByText("Step 3 of 4")).toBeTruthy());
    expect(screen.getByText("Secure your account")).toBeTruthy();
    expect(screen.queryByText("Identity documents (optional)")).toBeNull();
    expect(screen.queryByText("Review your account")).toBeNull();
    expect(
      fetchImpl.mock.calls.some(([url]) =>
        /summary|confirm$/.test(String(url)),
      ),
    ).toBe(false);
    expect(await storage.get()).toMatchObject({ purpose: "onboarding" });
    await fireEvent.press(screen.getByRole("button", { name: "Back to KYC" }));
    await waitFor(() => expect(screen.getByText("Step 2 of 4")).toBeTruthy());
    await fireEvent.press(
      screen.getByRole("button", { name: "Continue to Security" }),
    );
    await waitFor(() => expect(screen.getByText("Step 3 of 4")).toBeTruthy());
  });
}
