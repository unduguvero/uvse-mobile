import { fireEvent, render, waitFor } from "@testing-library/react-native";
import type {
  AuthenticatedSessionResponse,
  ContextChoice,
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
    const preview: LoginPreviewResponse = {
      user_id: userId,
      audience,
      expires_at: "2099-01-01T00:00:00Z",
      missing_gates: [],
      ready: true,
      allowed_actions: ["logout", "discover_contexts", "complete_login"],
      legal_documents: [],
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
    const fetchImpl = jest.fn(async (input: RequestInfo | URL) => {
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
      if (path.endsWith("/auth/login/complete"))
        return Response.json(authenticated);
      throw new Error(`Unexpected API route ${path}`);
    });
    const services = createMobileServices(audience, {
      baseUrl: "https://api.example.test",
      fetchImpl,
      storage,
    });
    const onAuthenticated = jest.fn();
    let loginKey = "initial";
    const screen = await render(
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
    expect(screen.getByText("SECURE SIGN IN")).toBeTruthy();
    expect(
      screen.getByRole("header", { name: "Welcome back." }),
    ).toBeTruthy();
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
