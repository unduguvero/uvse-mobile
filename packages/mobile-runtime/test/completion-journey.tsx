import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { Linking } from "react-native";
import { createMemorySessionStorage } from "@undugu/auth";
import type {
  BusinessSessionResponse,
  OnboardingStateResponse,
  OnboardingSummary,
  WorkspaceView,
} from "@undugu/contracts";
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

export function completionJourney(audience: "client" | "admin") {
  describe(`${audience} exact confirmation and recovery`, () => {
    jest.setTimeout(15000);
    function fixture(lost = false) {
      const user_id = "00000000-0000-4000-8000-000000000001",
        placement = "00000000-0000-4000-8000-000000000002",
        org = "00000000-0000-4000-8000-000000000003";
      const initial = {
        access_token: "A".repeat(43),
        audience,
        purpose: "onboarding",
        session_id: "00000000-0000-4000-8000-000000000004",
        user_id,
        expires_at: "2099-01-01T00:00:00Z",
      };
      const profile = {
        first_name: "Amina",
        middle_name: null,
        last_name: "Member",
        phone: "+254712345678",
        email: "member@example.test",
        email_verified: true,
        revision: 1,
      };
      const gates = {
        email_verified: true,
        privacy_policy_current: true,
        terms_of_service_current: true,
        profile_complete: true,
        totp_verified: true,
        recovery_codes_acknowledged: true,
        wallet_pin_configured: true,
      };
      const state: OnboardingStateResponse = {
        user_id,
        audience,
        purpose: "onboarding",
        email_verified: true,
        legal_current: true,
        next_action: "review_summary",
        verification: null,
        state_version: 7,
        gates,
        allowed_actions: ["review_summary"],
        profile,
        mfa_recent: true,
        mfa_proof_expires_at: "2099-01-01T00:00:00Z",
        kyc_status: "skipped",
        kyc_revision: 1,
        capabilities: {
          profile: true,
          kyc: false,
          totp: true,
          wallet_pin: true,
          complete: true,
        },
      };
      const summary: OnboardingSummary = {
        state_version: 7,
        personal: {
          full_name: "Amina Member",
          username: "amina_member",
          email: profile.email,
          phone: profile.phone,
        },
        account: {
          source_type: "invitation",
          audience,
          invited_role: audience === "client" ? "member" : "foundation_admin",
          organization_name: "Test organization",
          scope_id: org,
          invitation_id: "00000000-0000-4000-8000-000000000005",
          membership_id: audience === "client" ? placement : null,
          assignment_id: audience === "admin" ? placement : null,
          platform_grant_id: null,
        },
        kyc_status: "skipped",
        kyc_document_types: [],
        security: {
          email_verified: true,
          totp_verified: true,
          recovery_codes_acknowledged: true,
          wallet_pin_configured: true,
        },
        legal_acceptances: [
          {
            document_type: "privacy_policy",
            document_id: "00000000-0000-4000-8000-000000000006",
            title: "Privacy",
            version: "test-1",
            accepted_at: "2026-11-01T00:00:00Z",
          },
          {
            document_type: "terms_of_service",
            document_id: "00000000-0000-4000-8000-000000000007",
            title: "Terms",
            version: "test-1",
            accepted_at: "2026-11-01T00:00:00Z",
          },
        ],
        status: {
          state_version: 7,
          gates,
          kyc_status: "skipped",
          missing_gates: [],
          ready_for_confirmation: true,
          complete: false,
          allowed_actions: ["review_summary", "confirm_summary"],
          next_action: "review_summary",
        },
      };
      const business: BusinessSessionResponse = {
        access_token: "B".repeat(43),
        token_type: "Bearer",
        refresh_token: "uvr1_" + "F".repeat(43),
        refresh_expires_at: "2099-01-01T00:30:00Z",
        refresh_absolute_expires_at: "2099-01-01T12:00:00Z",
        family_id: "00000000-0000-4000-8000-000000000010",
        session_id: "00000000-0000-4000-8000-000000000008",
        user_id,
        audience,
        purpose: "business",
        expires_at: "2099-01-01T00:00:00Z",
        role: audience === "client" ? "member" : "foundation_admin",
        organization_id: org,
        organization_name: "Test organization",
        membership_id: audience === "client" ? placement : null,
        assignment_id: audience === "admin" ? placement : null,
        platform_grant_id: null,
        capabilities: ["organizations.read"],
        receipt_id: "00000000-0000-4000-8000-000000000009",
      };
      const businessView = {
        session_id: business.session_id,
        user_id: business.user_id,
        audience: business.audience,
        purpose: business.purpose,
        expires_at: business.expires_at,
        role: business.role,
        organization_id: business.organization_id,
        organization_name: business.organization_name,
        membership_id: business.membership_id,
        assignment_id: business.assignment_id,
        platform_grant_id: business.platform_grant_id,
        capabilities: business.capabilities,
      };
      const workspace: WorkspaceView = {
        session: businessView,
        profile,
        kyc: {
          status: "skipped",
          revision: 1,
          documents: [],
          organization_id: org,
        },
        organizations: [],
      };
      let activated = false;
      let confirmationKey = "";
      const fetchImpl = jest.fn(
        async (input: RequestInfo | URL, init?: RequestInit) => {
          const url = new URL(String(input));
          const auth = new Headers(init?.headers).get("Authorization");
          if (url.pathname === "/api/v1/legal/current")
            return Response.json({ documents: [] });
          if (url.pathname.endsWith("/state"))
            return activated
              ? Response.json(
                  {
                    error: {
                      code: "authentication_required",
                      message: "Sign in again",
                      request_id: "test",
                    },
                  },
                  { status: 401 },
                )
              : Response.json(state);
          if (url.pathname.endsWith("/summary")) return Response.json(summary);
          if (url.pathname === `/api/v1/onboarding/${audience}/confirm`) {
            expect(JSON.parse(String(init?.body))).toEqual({
              state_version: 7,
              confirmed: true,
            });
            confirmationKey =
              new Headers(init?.headers).get("Idempotency-Key") ?? "";
            expect(confirmationKey.length).toBeGreaterThanOrEqual(16);
            expect(auth).toBe(`Bearer ${initial.access_token}`);
            activated = true;
            if (lost) throw new TypeError("test lost response");
            return Response.json(business);
          }
          if (url.pathname === "/api/v1/auth/onboarding/completion-recovery") {
            expect(auth).toBe(`Bearer ${initial.access_token}`);
            expect(new Headers(init?.headers).get("Idempotency-Key")).toBe(
              confirmationKey,
            );
            expect(JSON.parse(String(init?.body))).toEqual({
              audience,
              password: "private password only",
            });
            return Response.json({
              challenge_id: "00000000-0000-4000-8000-000000000010",
              session_id: "00000000-0000-4000-8000-000000000011",
              audience,
              purpose: "activation_recovery",
              expires_at: "2099-01-01T00:00:00Z",
              access_token: "R".repeat(43),
            });
          }
          if (
            url.pathname ===
            "/api/v1/auth/onboarding/completion-recovery/confirm"
          ) {
            expect(auth).toBe(`Bearer ${"R".repeat(43)}`);
            expect(JSON.parse(String(init?.body)).code).toBe("654321");
            return Response.json(business);
          }
          if (url.pathname === "/api/v1/auth/session") {
            expect(auth).toBe(`Bearer ${business.access_token}`);
            return Response.json(businessView);
          }
          if (
            url.pathname ===
            (audience === "client"
              ? "/api/v1/client/home"
              : "/api/v1/admin/workspace")
          ) {
            expect(auth).toBe(`Bearer ${business.access_token}`);
            return Response.json(workspace);
          }
          if (url.pathname === `/api/v1/security/${audience}/totp/prove`)
            return Response.json({ verified: true });
          if (
            url.pathname === `/api/v1/security/${audience}/wallet-pin/change`
          ) {
            expect(JSON.parse(String(init?.body))).toEqual({
              old_pin: "135790",
              new_pin: "246801",
              confirmation: "246801",
            });
            return Response.json({
              configured: true,
              revision: 2,
              attempts_remaining: 5,
              retry_after_seconds: 0,
            });
          }
          throw new Error("Unexpected independent request: " + url.pathname);
        },
      );
      const storage = createMemorySessionStorage(initial);
      const services = createMobileServices(audience, {
        baseUrl: "https://api.example",
        fetchImpl,
        storage,
      });
      return { storage, services, fetchImpl, business };
    }
    async function mount(lost = false) {
      jest.spyOn(Linking, "getInitialURL").mockResolvedValue(null);
      const env = fixture(lost);
      const screen = await render(
        <MobileSessionProvider audience={audience} services={env.services}>
          <MobileInvitationScreen />
        </MobileSessionProvider>,
      );
      await waitFor(() =>
        expect(screen.getByText("Review your details.")).toBeTruthy(),
      );
      expect(screen.getByText("Step 7 of 7")).toBeTruthy();
      expect(screen.getByTestId("summary-card-account")).toBeTruthy();
      expect(screen.getByText("Authenticator")).toBeTruthy();
      expect(screen.getByText("Wallet PIN")).toBeTruthy();
      expect(screen.queryByText("Complete your profile")).toBeNull();
      expect(screen.queryByText("Identity documents (optional)")).toBeNull();
      expect(screen.queryByText("Add another layer of security.")).toBeNull();
      return { ...env, screen };
    }
    it("confirms the exact displayed version and opens the actual scoped workspace", async () => {
      const { screen, storage, business } = await mount();
      expect(
        screen.getByRole("button", { name: "Confirm and activate account" })
          .props.accessibilityState?.disabled,
      ).toBe(true);
      await fireEvent.press(
        screen.getByRole("checkbox", {
          name: "I confirm these account details are correct",
        }),
      );
      expect(
        screen.getByRole("button", { name: "Confirm and activate account" })
          .props.accessibilityState?.disabled,
      ).toBe(false);
      await fireEvent.press(
        screen.getByRole("button", { name: "Confirm and activate account" }),
      );
      await waitFor(() =>
        expect(
          screen.getByText(
            audience === "client"
              ? "Total wallet balance"
              : "Community overview",
          ),
        ).toBeTruthy(),
      );
      if (audience === "client")
        expect(screen.getByText(/Good morning,/)).toBeTruthy();
      expect(await storage.get()).toMatchObject({
        purpose: "business",
        access_token: business.access_token,
      });
      expect(JSON.stringify(await storage.get())).not.toContain("confirmation");
    });
    it("changes a Wallet PIN only after a fresh authenticator check and keeps fields private", async () => {
      const { screen, storage } = await mount();
      await fireEvent.press(
        screen.getByRole("checkbox", {
          name: "I confirm these account details are correct",
        }),
      );
      await fireEvent.press(
        screen.getByRole("button", { name: "Confirm and activate account" }),
      );
      await waitFor(() =>
        expect(
          screen.getByText(
            audience === "client"
              ? "Total wallet balance"
              : "Community overview",
          ),
        ).toBeTruthy(),
      );
      await fireEvent.press(
        screen.getByRole("button", { name: "Wallet PIN security" }),
      );
      await fireEvent.changeText(
        screen.getByLabelText("Authenticator code for PIN security"),
        "123456",
      );
      await fireEvent.press(
        screen.getByRole("button", {
          name: "Verify authenticator for PIN security",
        }),
      );
      await waitFor(() =>
        expect(screen.getByLabelText("Current Wallet PIN")).toBeTruthy(),
      );
      await fireEvent.changeText(
        screen.getByLabelText("Current Wallet PIN"),
        "135790",
      );
      await fireEvent.changeText(
        screen.getByLabelText("New Wallet PIN"),
        "246801",
      );
      await fireEvent.changeText(
        screen.getByLabelText("Confirm new Wallet PIN"),
        "246801",
      );
      await fireEvent.press(
        screen.getByRole("button", { name: "Change Wallet PIN" }),
      );
      await waitFor(() =>
        expect(
          screen.getByText(
            "Wallet PIN updated. Other sessions were invalidated.",
          ),
        ).toBeTruthy(),
      );
      expect(
        screen.getByLabelText("Authenticator code for PIN security").props
          .value,
      ).toBe("");
      const saved = JSON.stringify(await storage.get());
      expect(saved).not.toContain("135790");
      expect(saved).not.toContain("246801");
      expect(saved).not.toContain("123456");
    });
    it("retains confirmation intent across restart and recovers with password plus new TOTP", async () => {
      const { screen, storage, services, business } = await mount(true);
      await fireEvent.press(
        screen.getByRole("checkbox", {
          name: "I confirm these account details are correct",
        }),
      );
      await fireEvent.press(
        screen.getByRole("button", { name: "Confirm and activate account" }),
      );
      await waitFor(() =>
        expect(screen.getByText("Recover account confirmation")).toBeTruthy(),
      );
      expect(await storage.get()).toHaveProperty(
        "confirmation.state_version",
        7,
      );
      await screen.unmount();
      const restored = await render(
        <MobileSessionProvider audience={audience} services={services}>
          <MobileInvitationScreen />
        </MobileSessionProvider>,
      );
      await waitFor(() =>
        expect(restored.getByText("Recover account confirmation")).toBeTruthy(),
      );
      expect(
        restored.getByLabelText("Account password").props.secureTextEntry,
      ).toBe(true);
      await fireEvent.changeText(
        restored.getByLabelText("Account password"),
        "private password only",
      );
      await fireEvent.press(
        restored.getByRole("button", { name: "Verify password for recovery" }),
      );
      await waitFor(() =>
        expect(restored.getByLabelText("New authenticator code")).toBeTruthy(),
      );
      await fireEvent.changeText(
        restored.getByLabelText("New authenticator code"),
        "654321",
      );
      await fireEvent.press(
        restored.getByRole("button", { name: "Recover authorized session" }),
      );
      await waitFor(() =>
        expect(
          restored.getByText(
            audience === "client"
              ? "Total wallet balance"
              : "Community overview",
          ),
        ).toBeTruthy(),
      );
      const saved = JSON.stringify(await storage.get());
      expect(saved).toContain(business.access_token);
      expect(saved).not.toContain("private password");
      expect(saved).not.toContain("654321");
      expect(saved).not.toContain("confirmation");
      expect(saved).not.toContain("R".repeat(43));
    });
  });
}
