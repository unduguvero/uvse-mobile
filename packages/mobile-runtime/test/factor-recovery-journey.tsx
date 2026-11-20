import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { Linking } from "react-native";
import { createMemorySessionStorage } from "@undugu/auth";
import {
  MobileFactorRecoveryScreen,
  MobileSessionProvider,
  createMobileServices,
} from "../src";
import { pickPrivateDocument } from "../src/private-document";
import { setFactorRecoveryEmail } from "../src/factor-recovery-draft";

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

export function factorRecoveryJourney(audience: "client" | "admin") {
  describe(`${audience} manual factor recovery`, () => {
    it("completes replacement setup without opening a business session", async () => {
      const requestToken = "R".repeat(43);
      const uploadToken = "U".repeat(43);
      const enrollmentToken = "E".repeat(43);
      const bundleId = "00000000-0000-4000-8000-000000000010";
      const secret = "JBSWY3DPEHPK3PXP";
      const recoveryCodes = Array.from(
        { length: 10 },
        (_, index) => `SAVED-CODE-${String(index + 1).padStart(2, "0")}`,
      );
      const documentBody = new Blob([new Uint8Array([1, 2, 3])], {
        type: "image/png",
      });
      const fetchImpl = jest.fn(
        async (input: RequestInfo | URL, init?: RequestInit) => {
          const url = new URL(String(input));
          const body = init?.body;
          if (url.pathname === "/api/v1/auth/factor-recovery/start") {
            expect(JSON.parse(String(body))).toEqual({
              email: "member@example.test",
              password: "private password",
              audience,
            });
            return Response.json({
              request_token: requestToken,
              expires_at: "2099-01-01T00:00:00Z",
            });
          }
          if (url.pathname === "/api/v1/auth/factor-recovery/verify-email") {
            expect(JSON.parse(String(body))).toEqual({
              request_token: requestToken,
              code: "654321",
            });
            return Response.json({
              upload_token: uploadToken,
              expires_at: "2099-01-01T00:00:00Z",
            });
          }
          if (url.pathname === "/api/v1/auth/factor-recovery/evidence") {
            expect(new Headers(init?.headers).get("Authorization")).toBe(
              `Bearer ${uploadToken}`,
            );
            expect(new Headers(init?.headers).get("Content-Type")).toBe(
              "image/png",
            );
            expect(body).toBeInstanceOf(Blob);
            return Response.json(
              {
                case_id: "00000000-0000-4000-8000-000000000011",
                state: "under_review",
                version: 1,
                submitted_at: "2026-11-17T00:00:00Z",
              },
              { status: 202 },
            );
          }
          if (url.pathname === "/api/v1/auth/factor-recovery/enrollment") {
            expect(JSON.parse(String(body))).toEqual({
              reset_proof: "P".repeat(43),
            });
            return Response.json({
              enrollment_token: enrollmentToken,
              enrollment_id: "00000000-0000-4000-8000-000000000012",
              expires_at: "2099-01-01T00:00:00Z",
              secret,
              otpauth_uri: `otpauth://totp/Undugu:member?secret=${secret}`,
            });
          }
          if (
            url.pathname ===
            "/api/v1/auth/factor-recovery/enrollment/verify"
          ) {
            expect(JSON.parse(String(body))).toEqual({
              enrollment_token: enrollmentToken,
              code: "123456",
            });
            return Response.json({
              bundle_id: bundleId,
              recovery_codes: recoveryCodes,
            });
          }
          if (
            url.pathname ===
            "/api/v1/auth/factor-recovery/enrollment/acknowledge"
          ) {
            expect(JSON.parse(String(body))).toEqual({
              enrollment_token: enrollmentToken,
              bundle_id: bundleId,
            });
            return new Response(null, { status: 200 });
          }
          throw new Error(`Unexpected independent request: ${url.pathname}`);
        },
      );
      const storage = createMemorySessionStorage();
      const services = createMobileServices(audience, {
        baseUrl: "https://api.example",
        fetchImpl,
        storage,
      });
      jest.spyOn(Linking, "getInitialURL").mockResolvedValue(null);
      jest.mocked(pickPrivateDocument).mockResolvedValue({
        body: documentBody,
        contentType: "image/png",
      });
      const onBack = jest.fn();
      setFactorRecoveryEmail("member@example.test");
      const screen = await render(
        <MobileSessionProvider audience={audience} services={services}>
          <MobileFactorRecoveryScreen onBack={onBack} />
        </MobileSessionProvider>,
      );
      await waitFor(() =>
        expect(screen.getByText("Recover account security")).toBeTruthy(),
      );

      expect(screen.queryByLabelText("Account email")).toBeNull();
      await fireEvent.changeText(
        screen.getByLabelText("Password"),
        "private password",
      );
      const continueButton = screen.getByRole("button", { name: "Continue" });
      await fireEvent.press(continueButton);
      await waitFor(() =>
        expect(screen.getByLabelText("Email verification code")).toBeTruthy(),
      );
      expect(screen.queryByLabelText("Password")).toBeNull();

      await fireEvent.changeText(
        screen.getByLabelText("Email verification code"),
        "654321",
      );
      await fireEvent.press(screen.getByRole("button", { name: "Verify email" }));
      await waitFor(() =>
        expect(screen.getByText(/Choose a clear photo of your government ID/)).toBeTruthy(),
      );
      await fireEvent.press(screen.getByRole("button", { name: "Choose photo ID" }));
      await waitFor(() =>
        expect(screen.getByText(/submitted for independent manual review/)).toBeTruthy(),
      );

      await fireEvent.press(
        screen.getByRole("button", { name: "I received a recovery proof" }),
      );
      await fireEvent.changeText(
        screen.getByLabelText("One-time recovery proof"),
        `  ${"P".repeat(43)}  `,
      );
      await fireEvent.press(
        screen.getByRole("button", { name: "Continue recovery" }),
      );
      await waitFor(() => expect(screen.getByText(secret)).toBeTruthy());
      expect(screen.getByText(secret).props.selectable).not.toBe(true);

      await fireEvent.changeText(
        screen.getByLabelText("New authenticator code"),
        "123456",
      );
      await fireEvent.press(
        screen.getByRole("button", { name: "Verify new authenticator" }),
      );
      await waitFor(() => expect(screen.getByText("Recovery codes")).toBeTruthy());
      expect(screen.queryByText(secret)).toBeNull();
      for (const code of recoveryCodes)
        expect(screen.getByText(code)).toBeTruthy();

      await fireEvent.press(
        screen.getByRole("button", { name: "I saved these codes" }),
      );
      await waitFor(() =>
        expect(screen.getByText(/Recovery is complete/)).toBeTruthy(),
      );
      for (const code of recoveryCodes)
        expect(screen.queryByText(code)).toBeNull();
      expect(await storage.get()).toBeNull();
      expect(
        fetchImpl.mock.calls.every(([input]) =>
          String(input).includes("/api/v1/auth/factor-recovery/"),
        ),
      ).toBe(true);
      await fireEvent.press(screen.getByRole("button", { name: "Back to sign in" }));
      expect(onBack).toHaveBeenCalledTimes(1);
    });
  });
}
