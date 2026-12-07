import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { createMemorySessionStorage } from "@undugu/auth";
import type { ChallengeResponse, OnboardingStateResponse } from "@undugu/contracts";
import { MobileResumeScreen, MobileSessionProvider, createMobileServices } from "@undugu/mobile-runtime";

const email = "bootstrap-admin@example.test";
const userId = "00000000-0000-4000-8000-000000000201";
const sessionId = "00000000-0000-4000-8000-000000000202";
const challengeId = "00000000-0000-4000-8000-000000000203";
const verificationPath = "/api/v1/onboarding/admin/email-verification";

function fixture(allowed = true) {
  let verified = false;
  let challenge: ChallengeResponse | null = null;
  const requests: string[] = [];
  const status = (): OnboardingStateResponse => ({
    user_id: userId,
    audience: "admin",
    purpose: "onboarding",
    email_verified: verified,
    legal_current: true,
    next_action: verified ? "complete_profile" : "verify_email",
    verification: challenge,
    state_version: verified ? 2 : 1,
    allowed_actions: allowed ? [verified ? "complete_profile" : "verify_email"] : [],
    gates: { email_verified: verified, privacy_policy_current: true, terms_of_service_current: true, profile_complete: false },
    profile: null,
    capabilities: { profile: true, kyc: true, totp: true, wallet_pin: true, complete: true },
  });
  const storage = createMemorySessionStorage();
  const services = createMobileServices("admin", {
    baseUrl: "https://api.example.test",
    storage,
    fetchImpl: async (url, init) => {
      const path = new URL(String(url)).pathname;
      requests.push(path);
      if (path === "/api/v1/auth/onboarding/resume") {
        expect(JSON.parse(String(init?.body))).toMatchObject({ email, audience: "admin" });
        return Response.json({ access_token: "V".repeat(43), token_type: "Bearer", purpose: "onboarding", audience: "admin", session_id: sessionId, user_id: userId, expires_at: "2099-01-01T00:00:00Z", next_action: "verify_email" });
      }
      if (path === "/api/v1/legal/current") return Response.json({ documents: [] });
      expect(new Headers(init?.headers).get("Authorization")).toBe(`Bearer ${"V".repeat(43)}`);
      if (path === "/api/v1/onboarding/admin/state") return Response.json(status());
      if (path === verificationPath) {
        expect(init?.method).toBe("POST");
        expect(JSON.parse(String(init?.body))).toEqual({});
        challenge = { challenge_id: challengeId, expires_at: "2099-01-01T00:00:00Z", retry_after_seconds: 60, attempts_remaining: 5 };
        return Response.json(challenge);
      }
      if (path === `${verificationPath}/confirm`) {
        expect(init?.method).toBe("POST");
        const body = JSON.parse(String(init?.body));
        expect(body.challenge_id).toBe(challengeId);
        if (body.code === "000000" && challenge) {
          challenge = { ...challenge, attempts_remaining: 4 };
          return Response.json({ error: { code: "verification_invalid", message: "Invalid verification code." } }, { status: 400 });
        }
        expect(body.code).toBe("123456");
        verified = true;
        challenge = null;
        return Response.json(status());
      }
      throw new Error("Unexpected API request in platform setup test");
    },
  });
  const page = () => <MobileSessionProvider audience="admin" services={services}><MobileResumeScreen /></MobileSessionProvider>;
  return { page, requests, storage };
}

async function resume(screen: Awaited<ReturnType<typeof render>>) {
  await fireEvent.changeText(await screen.findByLabelText("Email address"), email);
  await fireEvent.changeText(screen.getByLabelText("Password"), "private synthetic password");
  await fireEvent.press(screen.getByRole("button", { name: "Resume setup" }));
}

it("resumes the platform admin's email gate without sending until requested and restores the server challenge", async () => {
  const { page, requests, storage } = fixture();
  const initial = await render(page());
  await resume(initial);
  await waitFor(() => expect(initial.getByRole("header", { name: "Verify your email." })).toBeTruthy());
  expect(requests).not.toContain(verificationPath);
  await fireEvent.press(initial.getByRole("button", { name: "Send verification code" }));
  await waitFor(() => expect(initial.getByLabelText("Email verification code")).toBeTruthy());
  expect(requests.filter(path => path === verificationPath)).toHaveLength(1);
  expect(initial.getByRole("button", { name: "Request a new code" })).toBeDisabled();
  await initial.unmount();

  const restored = await render(page());
  await waitFor(() => expect(restored.getByLabelText("Email verification code")).toBeTruthy());
  expect(requests.filter(path => path === verificationPath)).toHaveLength(1);
  expect(restored.getByRole("button", { name: "Verify email" })).toBeDisabled();
  await fireEvent.changeText(restored.getByLabelText("Email verification code"), "000000");
  await fireEvent.press(restored.getByRole("button", { name: "Verify email" }));
  await waitFor(() => expect(restored.getByText(/4 attempts remaining/)).toBeTruthy());
  expect(restored.getByLabelText("Email verification code").props.value).toBe("");
  expect(JSON.stringify(await storage.get())).not.toContain("000000\"");
  await fireEvent.changeText(restored.getByLabelText("Email verification code"), "123456");
  await fireEvent.press(restored.getByRole("button", { name: "Verify email" }));
  await waitFor(() => expect(restored.getByLabelText("First name")).toBeTruthy());
  expect(requests.filter(path => path === verificationPath)).toHaveLength(1);
  expect(JSON.stringify(await storage.get())).not.toContain("123456");
}, 15000);

it("keeps the invitation fallback when the server omits verify_email from allowed actions", async () => {
  const { page, requests } = fixture(false);
  const screen = await render(page());
  await resume(screen);
  await waitFor(() => expect(screen.getByText("Check your invitation.")).toBeTruthy());
  expect(screen.queryByRole("button", { name: "Send verification code" })).toBeNull();
  expect(requests).not.toContain(verificationPath);
});
