import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { Linking } from "react-native";
import { createMemorySessionStorage } from "@undugu/auth";
import type { KycView, OnboardingStateResponse } from "@undugu/contracts";
import {
  MobileOnboardingStepScreen,
  MobileSessionProvider,
  createMobileServices,
} from "../src";
import { MobileKycSetup } from "../src/kyc-setup";
import { pickKycDocument } from "../src/private-document";

jest.mock("../src/private-document", () => ({
  pickKycDocument: jest.fn(),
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

const subject = "00000000-0000-4000-8000-000000000001";
const assetId = "00000000-0000-4000-8000-000000000002";

export function kycJourney(audience: "client" | "admin") {
  describe(`${audience} optional private KYC`, () => {
    function harness() {
      const continuation = {
        access_token: "C".repeat(43),
        audience,
        purpose: "onboarding",
        session_id: subject,
        user_id: "00000000-0000-4000-8000-000000000003",
        expires_at: "2099-01-01T00:00:00Z",
      };
      let revision = 0;
      let version = 1;
      let kycStatus: KycView["status"] = "not_submitted";
      let documents: KycView["documents"] = [];
      const snapshot = (): KycView => ({
        status: kycStatus,
        revision,
        documents,
        organization_id: null,
        document_set_type: null,
        can_submit: documents.length > 0,
        combined_sides_confirmed: false,
        has_national_id_number: false,
        has_passport_number: false,
        kra_pin_status: "not_provided",
        has_kra_pin_certificate: documents.some((item) => item.document_type === "kra_pin_certificate"),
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
      const fetchImpl = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = new URL(String(input));
        const base = `/api/v1/onboarding/${audience}`;
        if (url.pathname === "/api/v1/legal/current")
          return Response.json({ documents: [] });
        if (url.pathname === base + "/state") return Response.json(state());
        if (url.pathname === base + "/kyc") return Response.json(snapshot());
        if (url.pathname === base + "/kyc/skip") {
          expect(JSON.parse(String(init?.body))).toEqual({ expected_revision: revision });
          revision++;
          version++;
          kycStatus = "skipped";
          return Response.json(snapshot());
        }
        if (url.pathname.startsWith(base + "/kyc/documents/") && init?.method === "PUT") {
          const type = url.pathname.split("/").at(-1) as KycView["documents"][number]["document_type"];
          expect(url.searchParams.get("expected_revision")).toBe(String(revision));
          expect(url.searchParams.get("replace_submission")).toBe("false");
          expect(new Headers(init.headers).get("Content-Type")).toMatch(/^(image\/png|application\/pdf)$/);
          documents = [
            ...documents.filter((document) => document.document_type !== type),
            {
              id: assetId,
              document_type: type,
              media_type: new Headers(init.headers).get("Content-Type") ?? "image/png",
              byte_length: 8,
              created_at: "2026-11-21T00:00:00Z",
              page_count: type === "national_id_combined" ? 2 : null,
            },
          ];
          revision++;
          version++;
          return Response.json(snapshot());
        }
        if (url.pathname === base + "/kyc/submit") {
          const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
          expect(body.expected_revision).toBe(revision);
          expect(body.document_set_type).toBe("national_id");
          expect(body.national_id_number).toBe("00123456");
          expect(body.kra_pin).toBe(body.kra_pin === null ? null : "A123456789B");
          revision++;
          version++;
          kycStatus = "pending_verification";
          return Response.json(snapshot());
        }
        throw new Error("Unexpected independent API request");
      });
      const storage = createMemorySessionStorage(continuation);
      return {
        fetchImpl,
        storage,
        services: createMobileServices(audience, {
          baseUrl: "https://api.example",
          fetchImpl,
          storage,
        }),
      };
    }

    async function mount() {
      jest.spyOn(Linking, "getInitialURL").mockResolvedValue(null);
      jest.mocked(pickKycDocument).mockResolvedValue({
        body: new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], { type: "image/png" }),
        contentType: "image/png",
      });
      const env = harness();
      const screen = await render(
        <MobileSessionProvider audience={audience} services={env.services}>
          <MobileOnboardingStepScreen step="kyc" />
        </MobileSessionProvider>,
      );
      await waitFor(() => expect(screen.getByText("Verify your identity.")).toBeTruthy());
      expect(screen.getByTestId("identity-document-card")).toBeTruthy();
      return { ...env, screen };
    }

    async function advanceToEvidence(screen: Awaited<ReturnType<typeof mount>>["screen"]) {
      await fireEvent.changeText(screen.getByLabelText("National ID number"), "00123456");
      await fireEvent.press(screen.getByRole("button", { name: "Continue to Add identity evidence" }));
    }

    it("uses visible back/continue controls across four KYC steps", async () => {
      jest.spyOn(Linking, "getInitialURL").mockResolvedValue(null);
      const env = harness();
      const screen = await render(
        <MobileSessionProvider audience={audience} services={env.services}>
          <MobileKycSetup sheetMode onClose={jest.fn()} />
        </MobileSessionProvider>,
      );
      await waitFor(() => expect(screen.getByText("Step 1 of 4 · Your identity details")).toBeTruthy());
      expect(screen.getByLabelText("National ID number")).toBeTruthy();
      expect(screen.getByRole("button", { name: "Close KYC setup" })).toBeTruthy();
      expect(screen.getByRole("button", { name: "Continue to Add identity evidence" })).toBeEnabled();
      await fireEvent.press(screen.getByRole("button", { name: "Continue to Add identity evidence" }));
      expect(screen.getByText("Step 2 of 4 · Add identity evidence")).toBeTruthy();
      expect(screen.getByRole("button", { name: "Back to previous KYC step" })).toBeTruthy();
      expect(screen.getByRole("button", { name: "Continue to Optional KRA verification" })).toBeTruthy();
    });

    it("allows identity-only National ID submission in Client and Admin onboarding", async () => {
      const { screen, fetchImpl, storage } = await mount();
      await advanceToEvidence(screen);
      const uploadButtons = screen.getAllByRole("button", { name: "Camera" });
      const frontCamera = uploadButtons.at(0);
      if (!frontCamera) throw new Error("National ID front camera button was not rendered.");
      await fireEvent.press(frontCamera);
      await waitFor(() => expect(screen.getByText(/National ID front saved privately/)).toBeTruthy());
      const backCamera = screen.getAllByRole("button", { name: "Camera" }).at(1);
      if (!backCamera) throw new Error("National ID back camera button was not rendered.");
      await fireEvent.press(backCamera);
      await waitFor(() => expect(screen.getByText(/National ID back saved privately/)).toBeTruthy());
      await fireEvent.press(screen.getByRole("button", { name: "Continue to Optional KRA verification" }));
      await fireEvent.press(screen.getByRole("button", { name: "Continue to Review and submit" }));
      const submit = screen.getByRole("button", { name: "Submit for identity review" });
      expect(submit).toBeEnabled();
      await fireEvent.press(submit);
      await waitFor(() => expect(screen.getByText("Awaiting document review")).toBeTruthy());
      const submitRequest = fetchImpl.mock.calls.find(([url]) => new URL(String(url)).pathname.endsWith("/kyc/submit"));
      expect(submitRequest).toBeTruthy();
      expect(JSON.parse(String(submitRequest?.[1]?.body))).toMatchObject({
        document_set_type: "national_id",
        national_id_number: "00123456",
        passport_number: null,
        kra_pin: null,
        confirm_combined_sides: false,
      });
      expect(JSON.stringify(await storage.get())).not.toContain("00123456");
    });

    it("requires a certificate when an optional KRA PIN is entered", async () => {
      const { screen, fetchImpl } = await mount();
      await advanceToEvidence(screen);
      const cameras = screen.getAllByRole("button", { name: "Camera" });
      const frontCamera = cameras.at(0);
      const backCamera = cameras.at(1);
      if (!frontCamera || !backCamera)
        throw new Error("Both National ID camera buttons were not rendered.");
      await fireEvent.press(frontCamera);
      await fireEvent.press(backCamera);
      await fireEvent.press(screen.getByRole("button", { name: "Continue to Optional KRA verification" }));
      await fireEvent.changeText(screen.getByLabelText("KRA PIN (optional)"), "A123456789B");
      await fireEvent.press(screen.getByRole("button", { name: "PDF or image" }));
      await fireEvent.press(screen.getByRole("button", { name: "Continue to Review and submit" }));
      expect(screen.getByRole("button", { name: "Submit for identity review" })).toBeEnabled();
      await fireEvent.press(screen.getByRole("button", { name: "Submit for identity review" }));
      await waitFor(() => expect(screen.getByText("Awaiting document review")).toBeTruthy());
      const submitRequest = fetchImpl.mock.calls.find(([url]) => new URL(String(url)).pathname.endsWith("/kyc/submit"));
      expect(JSON.parse(String(submitRequest?.[1]?.body))).toMatchObject({
        kra_pin: "A123456789B",
        national_id_number: "00123456",
      });
    });

    it("keeps KYC optional during activation and does not activate a skipped journey", async () => {
      const { screen, fetchImpl } = await mount();
      await fireEvent.press(screen.getByRole("button", { name: "Skip identity documents for now" }));
      await waitFor(() => expect(screen.getByText("Identity documents skipped")).toBeTruthy());
      expect(screen.queryByText("Member home")).toBeNull();
      expect(fetchImpl.mock.calls.some(([url]) => new URL(String(url)).pathname.endsWith("/kyc/skip"))).toBe(true);
    });
  });
}
