import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { Linking } from "react-native";
import { createMemorySessionStorage } from "@undugu/auth";
import type { KycView, OnboardingStateResponse } from "@undugu/contracts";
import {
  MobileOnboardingStepScreen,
  MobileSessionProvider,
  createMobileServices,
} from "../src";
import { MobileKycSetup } from "../src/kyc-setup";
import { pickPrivateDocument } from "../src/private-document";

jest.mock("../src/private-document", () => ({
  pickPrivateDocument: jest.fn(),
}));
jest.mock("expo-crypto", () => ({
  randomUUID: jest.fn(() => "10000000-0000-4000-8000-000000000001"),
}));
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  deleteItemAsync: jest.fn(async () => undefined),
  setItemAsync: jest.fn(async () => undefined),
}));

export function kycJourney(audience: "client" | "admin") {
  describe(`${audience} optional private KYC`, () => {
    function harness(uploadGate?: Promise<void>) {
      const continuation = {
        access_token: "C".repeat(43),
        audience,
        purpose: "onboarding",
        session_id: "00000000-0000-4000-8000-000000000001",
        user_id: "00000000-0000-4000-8000-000000000002",
        expires_at: "2099-01-01T00:00:00Z",
      };
      let revision = 0;
      let version = 1;
      let kycStatus: KycView["status"] = "not_submitted";
      const snapshot = (): KycView => ({
        status: kycStatus,
        revision,
        organization_id: null,
        documents:
          kycStatus === "pending_verification"
            ? [
                {
                  id: "private-asset-id",
                  document_type: "passport",
                  media_type: "image/png",
                  byte_length: 3,
                  created_at: "2026-11-01T00:00:00Z",
                },
              ]
            : [],
      });
      const state = (): OnboardingStateResponse => ({
        user_id: continuation.user_id,
        audience,
        purpose: "onboarding",
        email_verified: true,
        legal_current: true,
        state_version: version,
        next_action: "verify_totp",
        verification: null,
        allowed_actions: ["verify_totp"],
        kyc_status: kycStatus,
        kyc_revision: revision,
        profile: {
          first_name: "Amina",
          middle_name: null,
          last_name: "Member",
          phone: "+254712345678",
          email: "member@example.test",
          email_verified: true,
          revision: 1,
        },
        gates: {
          email_verified: true,
          privacy_policy_current: true,
          terms_of_service_current: true,
          profile_complete: true,
          totp_verified: false,
          recovery_codes_acknowledged: false,
          wallet_pin_configured: false,
        },
        capabilities: {
          profile: true,
          kyc: true,
          totp: false,
          wallet_pin: false,
          complete: false,
        },
      });
      const fetchImpl = jest.fn(
        async (input: RequestInfo | URL, init?: RequestInit) => {
          const url = new URL(String(input));
          const base = `/api/v1/onboarding/${audience}`;
          if (url.pathname === "/api/v1/legal/current")
            return Response.json({ documents: [] });
          if (url.pathname === base + "/state") return Response.json(state());
          if (url.pathname === base + "/kyc") return Response.json(snapshot());
          if (url.pathname === base + "/kyc/skip") {
            expect(JSON.parse(String(init?.body))).toEqual({
              expected_revision: 0,
            });
            revision++;
            version++;
            kycStatus = "skipped";
            return Response.json(snapshot());
          }
          if (url.pathname === base + "/kyc/documents/passport") {
            await uploadGate;
            expect(url.searchParams.get("expected_revision")).toBe(
              String(revision),
            );
            expect(new Headers(init?.headers).get("Content-Type")).toBe(
              "image/png",
            );
            expect(init?.body).toBeInstanceOf(Blob);
            revision++;
            version++;
            kycStatus = "pending_verification";
            return Response.json(snapshot());
          }
          throw new Error("Unexpected independent API request");
        },
      );
      const storage = createMemorySessionStorage(continuation);
      return {
        storage,
        fetchImpl,
        services: createMobileServices(audience, {
          baseUrl: "https://api.example",
          fetchImpl,
          storage,
        }),
      };
    }
    async function mount(uploadGate?: Promise<void>) {
      jest.spyOn(Linking, "getInitialURL").mockResolvedValue(null);
      jest.mocked(pickPrivateDocument).mockResolvedValue({
        body: new Blob([new Uint8Array([1, 2, 3])], { type: "image/png" }),
        contentType: "image/png",
      });
      const env = harness(uploadGate);
      const screen = await render(
        <MobileSessionProvider audience={audience} services={env.services}>
          <MobileOnboardingStepScreen step="kyc" />
        </MobileSessionProvider>,
      );
      await waitFor(() =>
        expect(screen.getByText("Verify your identity.")).toBeTruthy(),
      );
      expect(screen.getByTestId("identity-document-card")).toBeTruthy();
      return { ...env, screen };
    }
    it("splits profile KYC into short bottom-sheet steps with visible actions", async () => {
      jest.spyOn(Linking, "getInitialURL").mockResolvedValue(null);
      const env = harness();
      const screen = await render(
        <MobileSessionProvider audience={audience} services={env.services}>
          <MobileKycSetup sheetMode onClose={jest.fn()} />
        </MobileSessionProvider>,
      );
      await waitFor(() =>
        expect(screen.getByText("Step 1 of 2 · Choose a document")).toBeTruthy(),
      );
      expect(
        screen.getByRole("button", { name: "Document type: National ID" }),
      ).toBeTruthy();
      expect(
        screen.getByRole("button", { name: "Continue to document upload" }),
      ).toBeEnabled();

      await fireEvent.press(
        screen.getByRole("button", { name: "Continue to document upload" }),
      );
      expect(screen.getByText("Step 2 of 2 · Upload documents")).toBeTruthy();
      expect(screen.getByRole("button", { name: "Upload ID front" })).toBeTruthy();
      expect(screen.getByRole("button", { name: "Upload ID back" })).toBeTruthy();
      expect(
        screen.getByRole("button", { name: "Back to document type" }),
      ).toBeTruthy();
      expect(
        screen.getByRole("button", { name: "Finish identity document review" }),
      ).toBeTruthy();
    });
    it("can skip and later privately upload without opening business access", async () => {
      const { screen, storage, fetchImpl } = await mount();
      await fireEvent.press(
        screen.getByRole("button", { name: "Skip identity documents for now" }),
      );
      await waitFor(() =>
        expect(screen.getByText("Identity documents skipped")).toBeTruthy(),
      );
      await fireEvent.press(
        screen.getByRole("button", { name: "Document type: National ID" }),
      );
      await fireEvent.press(screen.getByRole("radio", { name: "Passport" }));
      await fireEvent.press(
        screen.getByRole("button", { name: "Upload Passport" }),
      );
      await waitFor(() =>
        expect(screen.getByText("Awaiting document review")).toBeTruthy(),
      );
      expect(screen.getByText("Passport uploaded")).toBeTruthy();
      expect(screen.queryByText("Member home")).toBeNull();
      expect(JSON.stringify(await storage.get())).not.toContain(
        "private-asset-id",
      );
      expect(
        fetchImpl.mock.calls.every(([url]) =>
          String(url).startsWith("https://api.example/api/v1/"),
        ),
      ).toBe(true);
    });
    it("keeps the sample document preview local until the user selects an upload", async () => {
      const { screen, fetchImpl } = await mount();

      await fireEvent.press(
        screen.getByRole("button", { name: "Document type: National ID" }),
      );
      await fireEvent.press(screen.getByRole("radio", { name: "Passport" }));
      await fireEvent.press(
        screen.getByRole("button", { name: "Use sample document for preview" }),
      );

      expect(
        screen.getByRole("button", { name: "Document type: Passport" }),
      ).toBeTruthy();
      expect(screen.getByText("sample-identity-preview.pdf")).toBeTruthy();
      expect(screen.getByText("Selected locally · not uploaded")).toBeTruthy();
      expect(screen.queryByText("No identity documents submitted")).toBeNull();
      expect(
        fetchImpl.mock.calls.some(([url, init]) => {
          const path = new URL(String(url)).pathname;
          return path.includes("/kyc/documents/") && init?.method === "POST";
        }),
      ).toBe(false);
    });
    it("ignores delayed upload state after local removal", async () => {
      let release!: () => void;
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      const { screen, storage } = await mount(gate);
      await fireEvent.press(
        screen.getByRole("button", { name: "Document type: National ID" }),
      );
      await fireEvent.press(screen.getByRole("radio", { name: "Passport" }));
      await fireEvent.press(
        screen.getByRole("button", { name: "Upload Passport" }),
      );
      await fireEvent.press(screen.getByRole("button", { name: "Need help?" }));
      await fireEvent.press(
        screen.getByRole("button", { name: "Cancel setup on this device" }),
      );
      await waitFor(() =>
        expect(screen.getByText("Your invitation starts here.")).toBeTruthy(),
      );
      await act(async () => release());
      expect(screen.queryByText("Passport uploaded")).toBeNull();
      expect(await storage.get()).toBeNull();
    });
  });
}
