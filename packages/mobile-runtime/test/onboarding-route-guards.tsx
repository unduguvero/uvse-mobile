import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { Linking } from "react-native";
import type { ComponentType } from "react";
import { createMemorySessionStorage } from "@undugu/auth";
import type { OnboardingStateResponse } from "@undugu/contracts";
import {
  MobileSessionProvider,
  createMobileServices,
  type OnboardingStep,
} from "../src";

export function onboardingRouteGuards(
  audience: "client" | "admin",
  Route: ComponentType<{
    step?: OnboardingStep;
    entry?: "invitation" | "resume";
  }>,
  replace: jest.Mock,
  setFocused: (focused: boolean) => void,
) {
  beforeEach(() => {
    replace.mockClear();
    setFocused(true);
    jest.spyOn(Linking, "getInitialURL").mockResolvedValue(null);
  });
  async function mount(
    step: OnboardingStep | undefined,
    gates: OnboardingStateResponse["gates"],
    legal = true,
    resume = false,
  ) {
    const state: OnboardingStateResponse = {
      user_id: "00000000-0000-4000-8000-000000000002",
      audience,
      purpose: "onboarding",
      email_verified: true,
      legal_current: legal,
      state_version: 1,
      next_action: "verify_totp",
      verification: null,
      allowed_actions: [],
      gates,
      kyc_status: "not_submitted",
      capabilities: {
        profile: true,
        kyc: true,
        totp: true,
        wallet_pin: true,
        complete: true,
      },
    };
    const continuation = {
      audience,
      purpose: "onboarding",
      access_token: "C".repeat(43),
      session_id: "00000000-0000-4000-8000-000000000001",
      user_id: "00000000-0000-4000-8000-000000000002",
      expires_at: "2099-01-01T00:00:00Z",
      next_action: "verify_totp",
    };
    const fetchImpl = jest.fn(async (input: RequestInfo | URL) => {
      const path = new URL(String(input)).pathname;
      if (path === "/api/v1/legal/current")
        return Response.json({ documents: [] });
      if (path === "/api/v1/auth/onboarding/resume")
        return Response.json(continuation);
      if (path.endsWith("/state")) return Response.json(state);
      if (path.endsWith("/kyc"))
        return Response.json({
          status: "not_submitted",
          revision: 0,
          organization_id: null,
          documents: [],
        });
      throw new Error(
        "Unpermitted request before guarded route readiness: " + path,
      );
    });
    const storage = createMemorySessionStorage(resume ? null : continuation);
    const services = createMobileServices(audience, {
      baseUrl: "https://api.example",
      fetchImpl,
      storage,
    });
    const screen = await render(
      <MobileSessionProvider audience={audience} services={services}>
        <Route step={step} entry={resume ? "resume" : "invitation"} />
      </MobileSessionProvider>,
    );
    return { screen, fetchImpl, storage, services };
  }
  it("does not let an unfocused stacked entry route redirect a security state update", async () => {
    setFocused(false);
    const { screen } = await mount(undefined, {
      profile_complete: true,
      totp_verified: true,
    });
    await waitFor(() => expect(screen.getByText("Step 5 of 6")).toBeTruthy());
    expect(replace).not.toHaveBeenCalled();
  });
  it("redirects a Summary deep link to the real missing Profile prerequisite without reading a summary", async () => {
    const { screen, fetchImpl } = await mount("summary", {
      profile_complete: false,
    });
    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith(
        audience === "client" ? "/onboarding" : "/staff-onboarding",
      ),
    );
    expect(screen.getByText("Step 4 of 6")).toBeTruthy();
    expect(screen.queryByText("Review your details.")).toBeNull();
    expect(
      fetchImpl.mock.calls.some(([url]) => String(url).endsWith("/summary")),
    ).toBe(false);
  });
  it("returns a legal-stale direct link to invitation consent without a numbered step or business access", async () => {
    const { screen, storage } = await mount(
      "security",
      { profile_complete: true },
      false,
    );
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/join"));
    expect(screen.getByText("Create your secure account.")).toBeTruthy();
    expect(screen.getByText("Step 2 of 6")).toBeTruthy();
    expect(await storage.get()).toMatchObject({ purpose: "onboarding" });
  });
  it("permits Security after Profile even when optional documents are not submitted", async () => {
    const { screen, fetchImpl } = await mount("security", {
      profile_complete: true,
    });
    await waitFor(() => expect(screen.getByText("Step 5 of 6")).toBeTruthy());
    expect(screen.getByText("Add another layer of security.")).toBeTruthy();
    expect(replace).not.toHaveBeenCalled();
    expect(screen.queryByText("Identity documents (optional)")).toBeNull();
    expect(
      fetchImpl.mock.calls.some(([url]) => String(url).endsWith("/kyc")),
    ).toBe(false);
  });
  it("moves a real pending credential resume onto its canonical route and uses real paths for later step navigation", async () => {
    const { screen, fetchImpl, services } = await mount(
      undefined,
      {
        profile_complete: true,
        totp_verified: true,
        recovery_codes_acknowledged: false,
      },
      true,
      true,
    );
    await waitFor(() =>
      expect(screen.getByLabelText("Email address")).toBeTruthy(),
    );
    await fireEvent.changeText(
      screen.getByLabelText("Email address"),
      "synthetic@example.test",
    );
    await fireEvent.changeText(
      screen.getByLabelText("Password"),
      "synthetic-private-password",
    );
    await fireEvent.press(screen.getByRole("button", { name: "Resume setup" }));
    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith("/security-setup"),
    );
    expect(
      fetchImpl.mock.calls.some(([url]) =>
        String(url).endsWith("/auth/onboarding/resume"),
      ),
    ).toBe(true);
    expect(screen.queryByLabelText("Password")).toBeNull();
    await screen.rerender(
      <MobileSessionProvider audience={audience} services={services}>
        <Route step="security" />
      </MobileSessionProvider>,
    );
    await waitFor(() => expect(screen.getByText("Step 5 of 6")).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: "Back to Profile" }));
    expect(replace).toHaveBeenLastCalledWith(audience === "client" ? "/onboarding" : "/staff-onboarding");
  });
  it("restores a saved pending session directly to its canonical route from the resume entry", async () => {
    const { screen } = await mount(undefined, {
      profile_complete: true,
      totp_verified: true,
    });
    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith("/security-setup"),
    );
    expect(screen.getByText("Step 5 of 6")).toBeTruthy();
  });
}
