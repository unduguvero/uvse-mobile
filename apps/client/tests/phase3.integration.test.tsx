import { Linking } from "react-native";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import {
  MobileFeatureUnavailable,
  MobileInvitationScreen,
  MobileResumeScreen,
  MobileSessionProvider,
  createMobileServices,
} from "@undugu/mobile-runtime";
import { createMemorySessionStorage } from "@undugu/auth";
import type {
  LegalDocumentView,
  OnboardingStateResponse,
} from "@undugu/contracts";

jest.mock("expo-crypto", () => ({
  randomUUID: jest.fn(() => "10000000-0000-4000-8000-000000000001"),
}));
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  deleteItemAsync: jest.fn(async () => undefined),
  setItemAsync: jest.fn(async () => undefined),
}));
const audience = "client" as const;
const proof = "Abc-def_" + "x".repeat(35);
const documents: LegalDocumentView[] = [
  "privacy_policy",
  "terms_of_service",
].map((type, index) => ({
  id: `00000000-0000-4000-8000-00000000000${index + 3}`,
  document_type: type as LegalDocumentView["document_type"],
  version: "2026-1",
  content_hash: "a".repeat(64),
  title: index ? "Terms" : "Privacy",
  content: "Read this document before accepting.",
  published_at: "2026-10-01T00:00:00Z",
  effective_at: "2026-10-01T00:00:00Z",
}));
const continuation = {
  access_token: "C".repeat(43),
  token_type: "Bearer",
  session_id: "00000000-0000-4000-8000-000000000001",
  user_id: "00000000-0000-4000-8000-000000000002",
  audience,
  purpose: "onboarding",
  expires_at: "2099-01-01T00:00:00Z",
  next_action: "complete_profile",
};
function harness(
  options: {
    profileGate?: Promise<void>;
    profileEnabled?: boolean;
    registerError?: boolean;
    resumeError?: boolean;
    restore?: unknown;
    confirmError?: boolean;
    restoreFailure?: "unauthorized" | "network";
  } = {},
) {
  let verified = !!options.profileEnabled;
  let profile: import("@undugu/contracts").ProfileView | null = null;
  const status = (): OnboardingStateResponse => ({
    user_id: continuation.user_id,
    audience,
    purpose: "onboarding",
    email_verified: verified,
    state_version: profile ? profile.revision + 1 : 1,
    gates: {
      email_verified: verified,
      privacy_policy_current: true,
      terms_of_service_current: true,
      profile_complete: !!profile,
      totp_verified: false,
      recovery_codes_acknowledged: false,
      wallet_pin_configured: false,
    },
    allowed_actions: ["edit_profile"],
    profile,
    legal_current: true,
    next_action: profile
      ? "verify_totp"
      : verified
        ? "complete_profile"
        : "verify_email",
    verification: verified
      ? null
      : {
          challenge_id: "00000000-0000-4000-8000-000000000004",
          expires_at: "2099-01-01T00:00:00Z",
          retry_after_seconds: 60,
          attempts_remaining: 5,
        },
    capabilities: {
      profile: !!options.profileEnabled,
      kyc: false,
      totp: false,
      wallet_pin: false,
      complete: false,
    },
  });
  const fetchImpl = jest.fn(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = new URL(String(input)).pathname;
      if (path === "/api/v1/legal/current") return Response.json({ documents });
      if (path === "/api/v1/invitations/resolve")
        return Response.json({
          id: "00000000-0000-4000-8000-000000000099",
          audience,
          target_role: "member",
          masked_email: "m***@example.test",
          scope_name: "North",
          expires_at: "2099-01-01T00:00:00Z",
          revision: 1,
        });
      if (path === "/api/v1/auth/register")
        return options.registerError
          ? Response.json(
              {
                error: {
                  code: "legal_outdated",
                  message: "Review updated legal documents",
                  request_id: "request",
                },
              },
              { status: 409 },
            )
          : (() => {
              verified = true;
              return Response.json(continuation);
            })();
      if (path === "/api/v1/auth/onboarding/resume")
        return options.resumeError
          ? Response.json(
              {
                error: {
                  code: "credentials_invalid",
                  message: "Credentials are invalid or setup cannot be resumed",
                  request_id: "request",
                },
              },
              { status: 401 },
            )
          : Response.json(continuation);
      if (path === `/api/v1/onboarding/${audience}/state`) {
        if (options.restoreFailure === "unauthorized")
          return Response.json(
            {
              error: {
                code: "session_invalid",
                message: "Resume setup",
                request_id: "request",
              },
            },
            { status: 401 },
          );
        if (options.restoreFailure === "network")
          throw new TypeError("Network unavailable");
        return Response.json(status());
      }
      if (
        path === `/api/v1/onboarding/${audience}/email-verification/confirm`
      ) {
        if (options.confirmError)
          return Response.json(
            {
              error: {
                code: "verification_invalid",
                message: "Verification code is incorrect",
                request_id: "request",
              },
            },
            { status: 400 },
          );
        verified = true;
        return Response.json(status());
      }
      if (
        path === `/api/v1/onboarding/${audience}/profile` &&
        init?.method === "PUT"
      ) {
        await options.profileGate;
        const body = JSON.parse(String(init.body));
        profile = {
          first_name: body.first_name,
          middle_name: body.middle_name,
          last_name: body.last_name,
          phone: body.phone,
          revision: body.expected_revision + 1,
          email: "member@example.com",
          email_verified: true,
        };
        return Response.json(profile);
      }
      if (path === "/api/v1/auth/logout")
        return new Response(null, { status: 204 });
      throw new Error(`Unexpected request ${path} ${init?.method}`);
    },
  );
  const storage = createMemorySessionStorage(options.restore);
  const services = createMobileServices(audience, {
    baseUrl: "https://api.example",
    fetchImpl,
    storage,
  });
  return { fetchImpl, storage, services };
}
async function signup(registerError = false) {
  const environment = harness({ registerError });
  const screen = await render(
    <MobileSessionProvider audience={audience} services={environment.services}>
      <MobileInvitationScreen />
    </MobileSessionProvider>,
  );
  await waitFor(() =>
    expect(screen.getByLabelText("Invitation link or proof")).toBeTruthy(),
  );
  expect(
    screen.getByLabelText("Invitation link or proof").props.autoCapitalize,
  ).toBe("none");
  expect(screen.getByLabelText("Invitation email address").props.autoCapitalize).toBe(
    "none",
  );
  const continueButton = screen.getByRole("button", { name: "Continue" });
  expect(continueButton.props.accessibilityState.disabled).toBe(true);
  await fireEvent.changeText(
    screen.getByLabelText("Invitation email address"),
    "member@example.com",
  );
  await fireEvent.changeText(
    screen.getByLabelText("Invitation link or proof"),
    proof,
  );
  expect(continueButton.props.accessibilityState.disabled).toBe(false);
  await fireEvent.press(
    screen.getByRole("button", { name: "Continue" }),
  );
  await waitFor(() =>
    expect(screen.getByLabelText("Password (8–128 characters)")).toBeTruthy(),
  );
  await fireEvent.changeText(
    screen.getByLabelText("Password (8–128 characters)"),
    "correct horse battery staple",
  );
  await fireEvent.changeText(
    screen.getByLabelText("Confirm password"),
    "correct horse battery staple",
  );
  await waitFor(() => expect(screen.getAllByRole("checkbox")).toHaveLength(2));
  for (const checkbox of screen.getAllByRole("checkbox"))
    await fireEvent.press(checkbox);
  await fireEvent.press(screen.getByRole("button", { name: "Create account" }));
  return { ...environment, screen };
}
describe(`${audience} FastAPI invitation boundary`, () => {
  it("creates credentials with exact proof and consent, uses invitation proof as email verification and stops before business access", async () => {
    const { screen, fetchImpl, storage } = await signup();
    const resolution = fetchImpl.mock.calls.find(([input]) =>
      String(input).endsWith("/invitations/resolve"),
    );
    expect(JSON.parse(String(resolution?.[1]?.body))).toEqual({
      proof,
      audience,
      email: "member@example.com",
    });
    await waitFor(() =>
      expect(screen.getByText("Invitation confirmed.")).toBeTruthy(),
    );
    const registration = fetchImpl.mock.calls.find(([input]) =>
      String(input).endsWith("/auth/register"),
    );
    const body = JSON.parse(String(registration?.[1]?.body)) as {
      invitation_proof: string;
      legal_acceptances: unknown[];
    };
    expect(body.invitation_proof).toBe(proof);
    expect(body.legal_acceptances).toEqual(
      documents.map((document) => ({
        document_id: document.id,
        document_type: document.document_type,
        version: document.version,
        content_hash: document.content_hash,
        accepted: true,
      })),
    );
    expect(
      new Headers(registration?.[1]?.headers).get("Idempotency-Key"),
    ).toBeTruthy();
    expect(screen.queryByLabelText("Six-digit email verification code")).toBeNull();
    expect(screen.queryByRole("button", { name: "Verify email" })).toBeNull();
    expect(screen.getByText(/already confirms the invited email address/)).toBeTruthy();
    expect(fetchImpl.mock.calls.some(([input]) => String(input).includes("email-verification"))).toBe(false);
    expect(
      fetchImpl.mock.calls.every(([input]) =>
        new URL(String(input)).pathname.startsWith("/api/v1/"),
      ),
    ).toBe(true);
    const saved = await storage.get();
    expect(JSON.stringify(saved)).not.toContain("correct horse");
    expect(JSON.stringify(saved)).not.toContain(proof);
    await fireEvent.press(screen.getByRole("button", { name: "Need help?" }));
    await fireEvent.press(screen.getByRole("button", { name: "Exit setup" }));
    await waitFor(async () => expect(await storage.get()).toBeNull());
  });
  it("does not continue when legal versions conflict and requires renewed acceptance", async () => {
    const { screen, storage } = await signup(true);
    await waitFor(() =>
      expect(screen.getByText("Review updated legal documents")).toBeTruthy(),
    );
    await waitFor(() =>
      expect(
        screen
          .getAllByRole("checkbox")
          .every(
            (checkbox) => checkbox.props.accessibilityState.checked === false,
          ),
      ).toBe(true),
    );
    expect(screen.queryByText("Confirm it's really you.")).toBeNull();
    expect(await storage.get()).toBeNull();
  });
  it("shows resume failure without fabricating a session", async () => {
    const { services, storage } = harness({ resumeError: true });
    const screen = await render(
      <MobileSessionProvider audience={audience} services={services}>
        <MobileResumeScreen />
      </MobileSessionProvider>,
    );
    await waitFor(() =>
      expect(screen.getByLabelText("Email address")).toBeTruthy(),
    );
    await fireEvent.changeText(
      screen.getByLabelText("Email address"),
      "member@example.test",
    );
    await fireEvent.changeText(
      screen.getByLabelText("Password"),
      "correct horse battery staple",
    );
    await fireEvent.press(screen.getByRole("button", { name: "Resume setup" }));
    await waitFor(() =>
      expect(
        screen.getByText("Credentials are invalid or setup cannot be resumed"),
      ).toBeTruthy(),
    );
    expect(await storage.get()).toBeNull();
  });
  it("renders unfinished features without making business API calls", async () => {
    const { services, fetchImpl } = harness();
    const screen = await render(
      <MobileSessionProvider audience={audience} services={services}>
        <MobileFeatureUnavailable title="Finance" />
      </MobileSessionProvider>,
    );
    expect(
      screen.getByText("This feature is not available in this release."),
    ).toBeTruthy();
    expect(fetchImpl).not.toHaveBeenCalled();
  });
  it("does not request a second email code for an invitation continuation", async () => {
    const { services, storage, fetchImpl } = harness({ restore: continuation });
    const screen = await render(
      <MobileSessionProvider audience={audience} services={services}>
        <MobileInvitationScreen />
      </MobileSessionProvider>,
    );
    await waitFor(() =>
      expect(screen.getByText("Check your invitation.")).toBeTruthy(),
    );
    expect(screen.queryByLabelText("Six-digit email verification code")).toBeNull();
    expect(screen.queryByRole("button", { name: "Verify email" })).toBeNull();
    expect(fetchImpl.mock.calls.some(([input]) => String(input).includes("email-verification"))).toBe(false);
    expect(await storage.get()).not.toBeNull();
  });
  it.each(["unauthorized", "network"] as const)(
    "handles restoration %s without granting business access",
    async (restoreFailure) => {
      const { services, storage } = harness({
        restore: continuation,
        restoreFailure,
      });
      const screen = await render(
        <MobileSessionProvider audience={audience} services={services}>
          <MobileInvitationScreen />
        </MobileSessionProvider>,
      );
      if (restoreFailure === "unauthorized") {
        await waitFor(() =>
          expect(screen.getByText("Your invitation starts here.")).toBeTruthy(),
        );
        expect(await storage.get()).toBeNull();
      } else {
        await waitFor(() =>
          expect(screen.getByText("Your invitation starts here.")).toBeTruthy(),
        );
        expect(
          screen.getByRole("button", { name: "Retry setup" }),
        ).toBeTruthy();
        expect(await storage.get()).not.toBeNull();
      }
    },
  );
  it("reads the actual invitation email URL on initial route mount", async () => {
    const url = `undugu-${audience}://invitation-code#proof=${proof}`;
    const initial = jest.spyOn(Linking, "getInitialURL").mockResolvedValue(url);
    const { services, fetchImpl } = harness();
    const screen = await render(
      <MobileSessionProvider audience={audience} services={services}>
        <MobileInvitationScreen />
      </MobileSessionProvider>,
    );
    await waitFor(() =>
      expect(
        screen.getByLabelText("Invitation link or proof").props.value,
      ).toBe(url),
    );
    await fireEvent.changeText(
      screen.getByLabelText("Invitation email address"),
      "member@example.com",
    );
    await fireEvent.press(
      screen.getByRole("button", { name: "Continue" }),
    );
    await waitFor(() =>
      expect(screen.getByText("Create your secure account.")).toBeTruthy(),
    );
    const resolve = fetchImpl.mock.calls.find(([input]) =>
      String(input).endsWith("/invitations/resolve"),
    );
    expect(JSON.parse(String(resolve?.[1]?.body))).toEqual({
      proof,
      audience,
      email: "member@example.com",
    });
    initial.mockRestore();
  });
});

it("saves and edits the verified subject profile without enabling unfinished security", async () => {
  jest.spyOn(Linking, "getInitialURL").mockResolvedValue(null);
  jest
    .spyOn(Linking, "addEventListener")
    .mockReturnValue({ remove: jest.fn() });
  const environment = harness({ profileEnabled: true, restore: continuation });
  const screen = await render(
    <MobileSessionProvider audience={audience} services={environment.services}>
      <MobileInvitationScreen />
    </MobileSessionProvider>,
  );
  await waitFor(() => expect(screen.getByLabelText("First name")).toBeTruthy());
  await fireEvent.changeText(screen.getByLabelText("First name"), "Amina");
  await fireEvent.changeText(screen.getByLabelText("Last name"), "Member");
  await fireEvent.changeText(
    screen.getByLabelText("Phone number"),
    "+254712345678",
  );
  await fireEvent.press(screen.getByRole("button", { name: "Save profile" }));
  await waitFor(() =>
    expect(
      screen.getByText("Security setup is not available yet. Your account remains pending."),
    ).toBeTruthy(),
  );
  const call = environment.fetchImpl.mock.calls.find(
    ([url, init]) => String(url).endsWith("/profile") && init?.method === "PUT",
  );
  expect(call).toBeTruthy();
  expect(JSON.parse(String(call![1]?.body))).toEqual({
    first_name: "Amina",
    middle_name: null,
    last_name: "Member",
    phone: "+254712345678",
    expected_revision: 0,
  });
  expect(screen.queryByLabelText("First name")).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: "Back to Profile" }));
  await waitFor(() => expect(screen.getByLabelText("First name")).toBeTruthy());
  expect(screen.getByLabelText("First name").props.value).toBe("Amina");
  expect(
    screen.getByText(/Security enrollment is still being prepared/),
  ).toBeTruthy();
  await fireEvent.changeText(
    screen.getByLabelText("Middle name (optional)"),
    "Wanjiku",
  );
  await fireEvent.press(screen.getByRole("button", { name: "Save profile" }));
  await waitFor(() =>
    expect(
      environment.fetchImpl.mock.calls.filter(
        ([url, init]) =>
          String(url).endsWith("/profile") && init?.method === "PUT",
      ),
    ).toHaveLength(2),
  );
  const writes = environment.fetchImpl.mock.calls.filter(
    ([url, init]) => String(url).endsWith("/profile") && init?.method === "PUT",
  );
  expect(JSON.parse(String(writes[1]![1]?.body))).toMatchObject({
    middle_name: "Wanjiku",
    expected_revision: 1,
  });
  await waitFor(() =>
    expect(
      screen.getByText("Security setup is not available yet. Your account remains pending."),
    ).toBeTruthy(),
  );
  expect(screen.queryByLabelText("First name")).toBeNull();
});

it("prevents editing profile fields while its submitted save is pending", async () => {
  jest.spyOn(Linking, "getInitialURL").mockResolvedValue(null);
  jest
    .spyOn(Linking, "addEventListener")
    .mockReturnValue({ remove: jest.fn() });
  let release!: () => void;
  const profileGate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const environment = harness({
    profileEnabled: true,
    restore: continuation,
    profileGate,
  });
  const screen = await render(
    <MobileSessionProvider audience={audience} services={environment.services}>
      <MobileInvitationScreen />
    </MobileSessionProvider>,
  );
  await waitFor(() => expect(screen.getByLabelText("First name")).toBeTruthy());
  await fireEvent.changeText(screen.getByLabelText("First name"), "Amina");
  await fireEvent.changeText(screen.getByLabelText("Last name"), "Member");
  await fireEvent.changeText(
    screen.getByLabelText("Phone number"),
    "+254712345678",
  );
  await fireEvent.press(screen.getByRole("button", { name: "Save profile" }));
  try {
    await waitFor(() =>
      expect(screen.getByLabelText("First name").props.editable).toBe(false),
    );
  } finally {
    await act(async () => {
      release();
    });
  }
  await waitFor(() =>
    expect(
      screen.getByText("Security setup is not available yet. Your account remains pending."),
    ).toBeTruthy(),
  );
});
