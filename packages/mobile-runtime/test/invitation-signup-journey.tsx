import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { Linking } from "react-native";
import { createMemorySessionStorage } from "@undugu/auth";
import type {
  LegalAcceptance,
  LegalDocumentView,
  OnboardingStateResponse,
} from "@undugu/contracts";
import {
  MobileInvitationScreen,
  MobileSessionProvider,
  createMobileServices,
} from "../src";

jest.mock("expo-crypto", () => ({
  randomUUID: jest.fn(() => "10000000-0000-4000-8000-000000000001"),
}));

const userId = "00000000-0000-4000-8000-000000000002";
const sessionId = "00000000-0000-4000-8000-000000000001";
const proof = "A".repeat(43);
const documents: LegalDocumentView[] = [
  {
    id: "00000000-0000-4000-8000-000000000010",
    document_type: "privacy_policy",
    title: "Privacy policy",
    version: "2026-1",
    content_hash: "a".repeat(64),
    published_at: "2026-11-01T00:00:00Z",
    effective_at: "2026-11-01T00:00:00Z",
    content: "## How we handle information\n\nCanonical privacy policy content shown in full.\n\nContact [our privacy team](mailto:privacy@example.test).",
  },
  {
    id: "00000000-0000-4000-8000-000000000011",
    document_type: "terms_of_service",
    title: "Terms of service",
    version: "2026-3",
    content_hash: "b".repeat(64),
    published_at: "2026-11-02T00:00:00Z",
    effective_at: "2026-11-02T00:00:00Z",
    content: "Canonical terms content shown in full.",
  },
];
const replacementDocuments = documents.map((document) =>
  document.document_type === "privacy_policy"
    ? {
        ...document,
        version: "2026-2",
        content_hash: "c".repeat(64),
        content: "Updated canonical privacy policy content shown in full.",
      }
    : document,
);

export function invitationSignupJourney(audience: "client" | "admin") {
  it("requires full-document review and submits the exact current consent tuples", async () => {
    jest.spyOn(Linking, "getInitialURL").mockResolvedValue(null);
    let registration:
      | {
          audience: string;
          invitation_proof: string;
          password: string;
          legal_acceptances: LegalAcceptance[];
        }
      | undefined;
    const registrationAttempts: NonNullable<typeof registration>[] = [];
    let currentDocuments = documents;
    let resolvedInvitation: Record<string, string | number> | undefined;
    const targetRole = audience === "admin" ? "branch_admin" : "member";
    const scopeName = audience === "admin" ? "Synthetic Branch" : "Synthetic Group";
    // The single-use invitation proof is bound to the recipient and verifies email.
    const status: OnboardingStateResponse = {
      user_id: userId,
      audience,
      purpose: "onboarding",
      email_verified: true,
      legal_current: true,
      next_action: "complete_profile",
      verification: null,
      state_version: 1,
      allowed_actions: ["complete_profile"],
      profile: null,
      kyc_status: "not_submitted",
      kyc_revision: 0,
      gates: {
        email_verified: true,
        privacy_policy_current: true,
        terms_of_service_current: true,
        profile_complete: false,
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
    };
    const fetchImpl = jest.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = new URL(String(input));
        if (url.pathname === "/api/v1/legal/current")
          return Response.json({ documents: currentDocuments });
        if (url.pathname === "/api/v1/invitations/resolve") {
          resolvedInvitation = {
            id: "00000000-0000-4000-8000-000000000020",
            audience,
            target_role: targetRole,
            masked_email: audience === "admin" ? "a***@example.test" : "m***@example.test",
            assigned_email: audience === "admin" ? "admin@example.test" : "member@example.test",
            scope_name: scopeName,
            expires_at: "2099-01-01T00:00:00Z",
            revision: 1,
          };
          return Response.json(resolvedInvitation);
        }
        if (url.pathname === "/api/v1/auth/register") {
          const attempt = JSON.parse(String(init?.body)) as NonNullable<typeof registration>;
          registrationAttempts.push(attempt);
          if (registrationAttempts.length === 1) {
            currentDocuments = replacementDocuments;
            return Response.json(
              {
                error: {
                  code: "legal_document_version_changed",
                  message: "Review the current legal documents before continuing.",
                },
              },
              { status: 409 },
            );
          }
          registration = attempt;
          return Response.json(
            {
              access_token: "C".repeat(43),
              session_id: sessionId,
              user_id: userId,
              audience,
              purpose: "onboarding",
              expires_at: "2099-01-01T00:00:00Z",
              next_action: "complete_profile",
            },
            { status: 201 },
          );
        }
        if (url.pathname === `/api/v1/onboarding/${audience}/state`)
          return Response.json(status);
        throw new Error(`Unexpected API request: ${url.pathname}`);
      },
    );
    const services = createMobileServices(audience, {
      baseUrl: "https://api.example",
      fetchImpl,
      storage: createMemorySessionStorage(),
    });
    const screen = await render(
      <MobileSessionProvider audience={audience} services={services}>
        <MobileInvitationScreen />
      </MobileSessionProvider>,
    );

    await waitFor(() =>
      expect(screen.getByLabelText("Invitation link or proof")).toBeTruthy(),
    );
    await fireEvent.changeText(
      screen.getByLabelText("Invitation link or proof"),
      proof,
    );
    await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
    await waitFor(() =>
      expect(screen.getByLabelText("Password (8–128 characters)")).toBeTruthy(),
    );
    expect(
      screen.getByText(
        `Set a password and accept the current documents to join ${scopeName}.`,
      ),
    ).toBeTruthy();
    expect(
      screen.getByLabelText("Password (8–128 characters)").props,
    ).toMatchObject({
      autoCapitalize: "none",
      autoComplete: "new-password",
      keyboardType: "default",
      secureTextEntry: true,
    });
    expect(screen.getByLabelText("Confirm password").props).toMatchObject({
      autoCapitalize: "none",
      autoComplete: "new-password",
      keyboardType: "default",
      secureTextEntry: true,
    });
    const password = "Strong synthetic password 2026!";
    await fireEvent.changeText(
      screen.getByLabelText("Password (8–128 characters)"),
      password,
    );
    await fireEvent.changeText(
      screen.getByLabelText("Confirm password"),
      password,
    );
    const createAccount = screen.getByRole("button", { name: "Create account" });
    if (audience === "admin")
      expect(screen.getByText("Continue securely")).toBeTruthy();
    expect(createAccount.props.accessibilityState.disabled).toBe(true);
    expect(
      screen.queryByText("Canonical privacy policy content shown in full."),
    ).toBeNull();

    await fireEvent.press(
      screen.getByRole("button", { name: "Read Privacy policy" }),
    );
    expect(screen.getByRole("header", { name: "How we handle information" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "our privacy team" })).toBeTruthy();
    expect(
      screen.getByText("Canonical privacy policy content shown in full."),
    ).toBeTruthy();
    await fireEvent.press(
      screen.getByRole("button", { name: "Close Privacy policy" }),
    );
    await fireEvent.press(
      screen.getByRole("checkbox", {
        name: "I accept the Privacy policy, version 2026-1",
      }),
    );
    expect(
      screen.getByRole("button", { name: "Create account" }).props
        .accessibilityState.disabled,
    ).toBe(true);
    await fireEvent.press(
      screen.getByRole("checkbox", {
        name: "I accept the Terms of service, version 2026-3",
      }),
    );
    expect(
      screen.getByRole("button", { name: "Create account" }).props
        .accessibilityState.disabled,
    ).toBe(false);
    await fireEvent.press(
      screen.getByRole("button", { name: "Create account" }),
    );

    await waitFor(() =>
      expect(
        screen.getByRole("checkbox", {
          name: "I accept the Privacy policy, version 2026-2",
        }),
      ).toBeTruthy(),
    );
    expect(
      screen.getByRole("checkbox", {
        name: "I accept the Privacy policy, version 2026-2",
      }).props.accessibilityState.checked,
    ).toBe(false);
    expect(
      screen.getByRole("checkbox", {
        name: "I accept the Terms of service, version 2026-3",
      }).props.accessibilityState.checked,
    ).toBe(false);
    expect(
      screen.getByRole("button", { name: "Create account" }).props
        .accessibilityState.disabled,
    ).toBe(true);
    await fireEvent.press(
      screen.getByRole("button", { name: "Read Privacy policy" }),
    );
    expect(
      screen.getByText("Updated canonical privacy policy content shown in full."),
    ).toBeTruthy();
    await fireEvent.press(
      screen.getByRole("button", { name: "Close Privacy policy" }),
    );
    await fireEvent.press(
      screen.getByRole("checkbox", {
        name: "I accept the Privacy policy, version 2026-2",
      }),
    );
    await fireEvent.press(
      screen.getByRole("checkbox", {
        name: "I accept the Terms of service, version 2026-3",
      }),
    );
    await fireEvent.press(screen.getByRole("button", { name: "Create account" }));

    await waitFor(() => expect(registration).toBeDefined());
    expect(registration).toEqual({
      audience,
      invitation_proof: proof,
      password,
      legal_acceptances: replacementDocuments.map((document) => ({
        accepted: true,
        content_hash: document.content_hash,
        document_id: document.id,
        document_type: document.document_type,
        version: document.version,
      })),
    });
    expect(registrationAttempts).toHaveLength(2);
    expect(resolvedInvitation).toMatchObject({
      audience,
      target_role: targetRole,
      scope_name: scopeName,
    });
    expect(registrationAttempts[0]?.legal_acceptances).toEqual(
      documents.map((document) => ({
        accepted: true,
        content_hash: document.content_hash,
        document_id: document.id,
        document_type: document.document_type,
        version: document.version,
      })),
    );
    expect(registration?.audience).toBe(audience);
    if (audience === "admin") {
      await waitFor(() =>
        expect(screen.getByRole("header", { name: "Make it yours." })).toBeTruthy(),
      );
      expect(fetchImpl.mock.calls.some(([input]) => new URL(String(input)).pathname.includes("email-verification"))).toBe(false);
      expect(status.email_verified).toBe(true);
      expect(status.next_action).toBe("complete_profile");
      expect(screen.getByText("ADMIN PROFILE")).toBeTruthy();
    } else {
      await waitFor(() => expect(screen.getByText("Step 4 of 6")).toBeTruthy());
      expect(screen.queryByText("Confirm it's really you.")).toBeNull();
    }
  });
}
