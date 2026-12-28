import { fireEvent, render, waitFor } from "@testing-library/react-native";
import type {
  AuthenticatedSessionResponse,
  ContextChoice,
  LegalDocumentView,
  LoginPreviewResponse,
  SelectedContext,
} from "@undugu/contracts";
import { createMemorySessionStorage } from "@undugu/auth";
import { MobileAppearanceProvider } from "../src/appearance";
import { MobileSessionProvider } from "../src/session";
import { createMobileServices } from "../src/services";
import { MobileReturningLogin } from "../src/returning-login-screen";

export function returningLogin(audience: "client" | "admin") {
  jest.setTimeout(15000);
  it("keeps challenge and login proof out of storage until an audience scoped business pair is issued", async () => {
    const userId = "00000000-0000-4000-8000-000000000002";
    const contextId = "00000000-0000-4000-8000-000000000004";
    const workspace: SelectedContext = {
      kind: audience === "client" ? "membership" : "admin_assignment",
      id: contextId,
    };
    const choice: ContextChoice = {
      reference: workspace,
      role: audience === "client" ? "member" : "foundation_admin",
      organization_id: "00000000-0000-4000-8000-000000000003",
      organization_name: "North Community",
      organization_kind: "foundation",
      capabilities: ["member.home.read"],
    };
    const policy: LegalDocumentView = {
      id: "00000000-0000-4000-8000-000000000012",
      document_type: "privacy_policy",
      title: "Privacy policy",
      version: "2.0",
      content_hash: "a".repeat(64),
      effective_at: "2026-11-01T00:00:00Z",
      published_at: "2026-11-01T00:00:00Z",
      content: "# Review scope\n\nRead the **privacy terms** or [ask a question](https://example.test/privacy).",
    };
    const terms: LegalDocumentView = {
      ...policy,
      id: "00000000-0000-4000-8000-000000000013",
      document_type: "terms_of_service",
      title: "Terms of service",
      content_hash: "b".repeat(64),
      content: "## Your account\n\nRead the **membership terms**.",
    };
    const preview: LoginPreviewResponse = {
      user_id: userId,
      audience,
      expires_at: "2099-01-01T00:00:00Z",
      missing_gates: ["current_legal"],
      ready: false,
      allowed_actions: ["logout", "discover_contexts", "complete_login"],
      legal_documents: [policy, terms],
      contexts: [choice],
      next_cursor: null,
      preferred_context: workspace,
      selected_context: workspace,
    };
    const authenticated: AuthenticatedSessionResponse = {
      access_token: "A".repeat(43),
      token_type: "Bearer",
      refresh_token: `uvr1_${"R".repeat(43)}`,
      refresh_expires_at: "2099-01-02T00:00:00Z",
      refresh_absolute_expires_at: "2099-02-01T00:00:00Z",
      family_id: "00000000-0000-4000-8000-000000000007",
      session_id: "00000000-0000-4000-8000-000000000001",
      user_id: userId,
      audience,
      purpose: "business",
      expires_at: "2099-01-01T00:00:00Z",
      role: audience === "client" ? "member" : "foundation_admin",
      organization_id: choice.organization_id,
      organization_name: choice.organization_name,
      membership_id: audience === "client" ? contextId : null,
      assignment_id: audience === "admin" ? contextId : null,
      platform_grant_id: null,
      capabilities: ["member.home.read"],
    };
    const storage = createMemorySessionStorage();
    const requests: string[] = [];
    const fetchImpl = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = new URL(String(input)).pathname;
      requests.push(path);
      if (path.endsWith("/auth/login"))
        return Response.json({
          challenge_id: "00000000-0000-4000-8000-000000000010",
          challenge_token: "C".repeat(43),
          purpose: "login_totp",
          required_factor: "totp",
          expires_at: "2099-01-01T00:00:00Z",
        });
      if (path.endsWith("/auth/login/totp"))
        return Response.json({
          challenge_id: "00000000-0000-4000-8000-000000000010",
          proof_token: "P".repeat(43),
          purpose: "login_selection",
          expires_at: "2099-01-01T00:00:00Z",
          preview,
        });
      if (path.endsWith("/auth/login/complete")) {
        expect(JSON.parse(String(init?.body)).legal_acceptances).toEqual([policy, terms].map((document) => ({
          accepted: true,
          document_id: document.id,
          document_type: document.document_type,
          version: document.version,
          content_hash: document.content_hash,
        })));
        return Response.json(authenticated);
      }
      throw new Error(`Unexpected API route ${path}`);
    });
    const services = createMobileServices(audience, {
      baseUrl: "https://api.example.test",
      fetchImpl,
      storage,
    });
    const onAuthenticated = jest.fn();
    const onRecovery = jest.fn();
    const onFormerMemberPasswordReset = jest.fn();
    let loginKey = "initial";
    const screen = await render(
      <MobileAppearanceProvider>
        <MobileSessionProvider audience={audience} services={services}>
          <MobileReturningLogin
            key={loginKey}
            onAuthenticated={onAuthenticated}
            onJoin={jest.fn()}
            onBack={jest.fn()}
            onRecovery={onRecovery}
            onResumeSetup={jest.fn()}
            onFormerMemberPasswordReset={onFormerMemberPasswordReset}
          />
        </MobileSessionProvider>
      </MobileAppearanceProvider>,
    );

    await waitFor(() =>
      expect(screen.getByLabelText("Email address")).toBeTruthy(),
    );
    expect(screen.getByText("SECURE SIGN IN")).toBeTruthy();
    expect(
      screen.getByRole("header", { name: "Welcome back." }),
    ).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "Lost your authenticator?" }),
    ).toBeNull();
    if (audience === "client") {
      await fireEvent.press(
        screen.getByRole("button", {
          name: "Former-member password recovery",
        }),
      );
      expect(onFormerMemberPasswordReset).toHaveBeenCalledTimes(1);
    } else {
      expect(
        screen.queryByRole("button", {
          name: "Former-member password recovery",
        }),
      ).toBeNull();
    }
    expect(screen.getByLabelText("Password").props.secureTextEntry).toBe(true);
    await fireEvent.changeText(
      screen.getByLabelText("Email address"),
      "member@example.test",
    );
    await fireEvent.changeText(
      screen.getByLabelText("Password"),
      "correct horse battery staple",
    );
    await fireEvent.press(screen.getByRole("button", { name: "Continue" }));
    await waitFor(() =>
      expect(screen.getByText("Verify it’s you")).toBeTruthy(),
    );
    expect(screen.getByText("AUTHENTICATOR CHECK")).toBeTruthy();
    await fireEvent.press(
      screen.getByRole("button", { name: "Lost your authenticator?" }),
    );
    expect(onRecovery).toHaveBeenCalledTimes(1);
    expect(await storage.get()).toBeNull();

    await fireEvent.changeText(
      screen.getByLabelText("Authenticator code"),
      "123456",
    );
    await fireEvent.press(screen.getByRole("button", { name: "Verify code" }));
    await waitFor(() =>
      expect(screen.getByRole("radio", { name: /North Community/ })).toBeTruthy(),
    );
    expect(await storage.get()).toBeNull();
    expect(screen.getByRole("radio", { name: /North Community/ })).toBeTruthy();

    expect(screen.getByRole("button", { name: "Continue to workspace" })).toBeDisabled();
    await fireEvent.press(screen.getByRole("button", { name: "Read Privacy policy" }));
    expect(screen.getByRole("header", { name: "Review scope" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "ask a question" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Continue to workspace" })).toBeDisabled();
    expect(requests).not.toContain("/api/v1/auth/login/complete");
    await fireEvent.press(screen.getByRole("checkbox", { name: "Accept Privacy policy, version 2.0" }));
    expect(screen.getByRole("button", { name: "Continue to workspace" })).toBeDisabled();
    await fireEvent.press(screen.getByRole("checkbox", { name: "Accept Terms of service, version 2.0" }));
    expect(screen.getByRole("button", { name: "Continue to workspace" })).toBeEnabled();

    await fireEvent.press(
      screen.getByRole("button", { name: "Continue to workspace" }),
    );
    await waitFor(() => expect(onAuthenticated).toHaveBeenCalled());
    const stored = await storage.get();
    expect(stored).toMatchObject({
      audience,
      purpose: "business",
      refresh_token: authenticated.refresh_token,
      selected_context: workspace,
    });
    expect(requests).toEqual([
      "/api/v1/auth/login",
      "/api/v1/auth/login/totp",
      "/api/v1/auth/login/complete",
    ]);

    loginKey = "workspace-switch";
    screen.rerender(
      <MobileAppearanceProvider>
        <MobileSessionProvider audience={audience} services={services}>
          <MobileReturningLogin
            key={loginKey}
            onAuthenticated={onAuthenticated}
            onJoin={jest.fn()}
            onBack={jest.fn()}
            onRecovery={jest.fn()}
            onResumeSetup={jest.fn()}
          />
        </MobileSessionProvider>
      </MobileAppearanceProvider>,
    );
    await waitFor(() =>
      expect(screen.getByLabelText("Email address")).toBeTruthy(),
    );
    expect(onAuthenticated).toHaveBeenCalledTimes(1);
  });

  it("resets a password using the entered email without asking for it again", async () => {
    const storage = createMemorySessionStorage();
    const requests: Array<{ path: string; body: unknown }> = [];
    const fetchImpl = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = new URL(String(input)).pathname;
      const body = init?.body ? JSON.parse(String(init.body)) : null;
      requests.push({ path, body });
      if (path === "/api/v1/auth/password-reset/start")
        return Response.json(
          {
            challenge_id: "00000000-0000-4000-8000-000000000020",
            expires_at: "2099-01-01T00:10:00Z",
          },
          { status: 202 },
        );
      if (path === "/api/v1/auth/password-reset/confirm")
        return new Response(null, { status: 204 });
      throw new Error(`Unexpected API route ${path}`);
    });
    const services = createMobileServices(audience, {
      baseUrl: "https://api.example.test",
      fetchImpl,
      storage,
    });
    const screen = await render(
      <MobileAppearanceProvider>
        <MobileSessionProvider audience={audience} services={services}>
          <MobileReturningLogin
            onAuthenticated={jest.fn()}
            onJoin={jest.fn()}
            onBack={jest.fn()}
            onRecovery={jest.fn()}
            onResumeSetup={jest.fn()}
          />
        </MobileSessionProvider>
      </MobileAppearanceProvider>,
    );

    await fireEvent.changeText(
      screen.getByLabelText("Email address"),
      "member@example.test",
    );
    await fireEvent.press(
      screen.getByRole("button", { name: "Forgot your password?" }),
    );
    await waitFor(() =>
      expect(screen.getByLabelText("Password reset code")).toBeTruthy(),
    );
    expect(screen.queryByLabelText("Email address")).toBeNull();
    expect(requests[0]).toEqual({
      path: "/api/v1/auth/password-reset/start",
      body: { audience, email: "member@example.test" },
    });

    await fireEvent.changeText(
      screen.getByLabelText("Password reset code"),
      "246810",
    );
    await fireEvent.changeText(screen.getByLabelText("New password"), "short7!");
    await fireEvent.changeText(
      screen.getByLabelText("Confirm new password"),
      "short7!",
    );
    expect(
      screen.getByRole("button", { name: "Reset password" }).props
        .accessibilityState.disabled,
    ).toBe(true);
    await fireEvent.changeText(screen.getByLabelText("New password"), "minimum8");
    await fireEvent.changeText(
      screen.getByLabelText("Confirm new password"),
      "minimum8",
    );
    expect(
      screen.getByRole("button", { name: "Reset password" }).props
        .accessibilityState.disabled,
    ).toBe(false);
    await fireEvent.press(
      screen.getByRole("button", { name: "Reset password" }),
    );
    await waitFor(() =>
      expect(screen.getByText("Password updated. Sign in with your new password.")).toBeTruthy(),
    );
    expect(requests[1]).toEqual({
      path: "/api/v1/auth/password-reset/confirm",
      body: {
        challenge_id: "00000000-0000-4000-8000-000000000020",
        code: "246810",
        new_password: "minimum8",
      },
    });
    expect(screen.queryByLabelText("Email address")).toBeTruthy();
    expect(await storage.get()).toBeNull();
  });

  it("shows audience denial without persisting a challenge or session", async () => {
    const storage = createMemorySessionStorage();
    const requests: string[] = [];
    const fetchImpl = jest.fn(async (input: RequestInfo | URL) => {
      requests.push(new URL(String(input)).pathname);
      return Response.json(
        {
          error: {
            code: "audience_forbidden",
            message: "This account cannot sign in to this app.",
          },
        },
        { status: 403 },
      );
    });
    const services = createMobileServices(audience, {
      baseUrl: "https://api.example.test",
      fetchImpl,
      storage,
    });
    const screen = await render(
      <MobileAppearanceProvider>
        <MobileSessionProvider audience={audience} services={services}>
          <MobileReturningLogin
            onAuthenticated={jest.fn()}
            onJoin={jest.fn()}
            onBack={jest.fn()}
            onRecovery={jest.fn()}
            onResumeSetup={jest.fn()}
          />
        </MobileSessionProvider>
      </MobileAppearanceProvider>,
    );

    await fireEvent.changeText(
      screen.getByLabelText("Email address"),
      "wrong-audience@example.test",
    );
    await fireEvent.changeText(screen.getByLabelText("Password"), "password");
    await fireEvent.press(screen.getByRole("button", { name: "Continue" }));

    expect(
      await screen.findByText("Sign-in could not continue"),
    ).toBeTruthy();
    expect(
      screen.getByText("This account cannot sign in to this app."),
    ).toBeTruthy();
    expect(requests).toEqual(["/api/v1/auth/login"]);
    expect(await storage.get()).toBeNull();
  });

  it("offers setup resume after sign-in denies a pending account", async () => {
    const storage = createMemorySessionStorage();
    const onResumeSetup = jest.fn();
    const fetchImpl = jest.fn(async () =>
      Response.json(
        {
          error: {
            code: "login_denied",
            message: "Sign in could not continue.",
          },
        },
        { status: 403 },
      ),
    );
    const services = createMobileServices(audience, {
      baseUrl: "https://api.example.test",
      fetchImpl,
      storage,
    });
    const screen = await render(
      <MobileAppearanceProvider>
        <MobileSessionProvider audience={audience} services={services}>
          <MobileReturningLogin
            onAuthenticated={jest.fn()}
            onJoin={jest.fn()}
            onBack={jest.fn()}
            onRecovery={jest.fn()}
            onResumeSetup={onResumeSetup}
          />
        </MobileSessionProvider>
      </MobileAppearanceProvider>,
    );

    await fireEvent.changeText(
      screen.getByLabelText("Email address"),
      "member@example.test",
    );
    await fireEvent.changeText(screen.getByLabelText("Password"), "test-password");
    await fireEvent.press(screen.getByRole("button", { name: "Continue" }));

    expect(await screen.findByText("Sign in could not continue.")).toBeTruthy();
    await fireEvent.press(
      screen.getByRole("button", { name: "Resume setup" }),
    );
    expect(onResumeSetup).toHaveBeenCalledTimes(1);
    expect(await storage.get()).toBeNull();
  });
}
