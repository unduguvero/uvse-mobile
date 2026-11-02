import { act, renderHook, waitFor } from "@testing-library/react-native";
import { ApiError } from "../../../packages/api/src/client";
import { createMemoryContinuationStorage } from "@undugu/auth";
import type {
  ContinuationResponse,
  OnboardingStateResponse,
} from "@undugu/contracts";
import {
  MobileSessionProvider,
  createMobileServices,
  useMobileSession,
} from "@undugu/mobile-runtime";
jest.mock("expo-crypto", () => ({
  randomUUID: jest.fn(() => "10000000-0000-4000-8000-000000000001"),
}));
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn(async () => null),
  deleteItemAsync: jest.fn(async () => undefined),
  setItemAsync: jest.fn(async () => undefined),
}));
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}
const original: ContinuationResponse = {
  access_token: "A".repeat(43),
  audience: "client",
  purpose: "onboarding",
  session_id: "00000000-0000-4000-8000-000000000001",
  user_id: "00000000-0000-4000-8000-000000000002",
  expires_at: "2099-01-01T00:00:00Z",
  next_action: "verify_email",
};
const newer: ContinuationResponse = {
  ...original,
  access_token: "B".repeat(43),
  user_id: "00000000-0000-4000-8000-000000000003",
  session_id: "00000000-0000-4000-8000-000000000004",
};
function status(user_id = original.user_id): OnboardingStateResponse {
  return {
    user_id,
    audience: "client",
    purpose: "onboarding",
    email_verified: false,
    state_version: 1,
    allowed_actions: ["verify_email"],
    gates: {
      email_verified: false,
      privacy_policy_current: true,
      terms_of_service_current: true,
      profile_complete: false,
      totp_verified: false,
      recovery_codes_acknowledged: false,
      wallet_pin_configured: false,
    },
    legal_current: true,
    next_action: "verify_email",
    verification: null,
    capabilities: {
      profile: false,
      kyc: false,
      totp: false,
      wallet_pin: false,
      complete: false,
    },
  };
}
async function setup() {
  const storage = createMemoryContinuationStorage(original);
  const services = createMobileServices("client", {
    baseUrl: "https://api.example",
    storage,
  });
  jest
    .spyOn(services.api, "state")
    .mockImplementation(async () =>
      status((await services.continuation.get())?.user_id),
    );
  const hook = await renderHook(() => useMobileSession(), {
    wrapper: ({ children }) => (
      <MobileSessionProvider audience="client" services={services}>
        {children}
      </MobileSessionProvider>
    ),
  });
  await waitFor(() =>
    expect(hook.result.current.state.kind).toBe("continuation"),
  );
  return { ...hook, services, storage };
}
describe("session operation generations", () => {
  it.each(["refresh", "confirm", "consent"] as const)(
    "does not revive a cleared session from delayed %s",
    async (action) => {
      const { result, services, storage } = await setup();
      const response = deferred<OnboardingStateResponse>();
      if (action === "refresh")
        jest.spyOn(services.api, "state").mockReturnValueOnce(response.promise);
      if (action === "confirm")
        jest
          .spyOn(services.api, "confirmVerification")
          .mockReturnValueOnce(response.promise);
      if (action === "consent")
        jest
          .spyOn(services.api, "consent")
          .mockReturnValueOnce(response.promise);
      let pending!: Promise<unknown>;
      await act(async () => {
        pending =
          action === "refresh"
            ? result.current.refresh()
            : action === "confirm"
              ? result.current.confirmVerification("challenge", "123456")
              : result.current.acceptConsent({ legal_acceptances: [] });
      });
      await act(async () => {
        await result.current.clearLocal();
      });
      await act(async () => {
        response.resolve(status());
        await pending;
      });
      expect(result.current.state.kind).toBe("signed_out");
      expect(await storage.get()).toBeNull();
    },
  );
  it.each(["resume", "register"] as const)(
    "does not persist a delayed %s response after local removal",
    async (action) => {
      const { result, services, storage } = await setup();
      const response = deferred<ContinuationResponse>();
      jest.spyOn(services.api, action).mockReturnValueOnce(response.promise);
      let pending!: Promise<unknown>;
      await act(async () => {
        pending =
          action === "resume"
            ? result.current.resume({
                email: "member@example.test",
                password: "correct horse battery staple",
                audience: "client",
              })
            : result.current.register(
                {
                  invitation_proof: "P".repeat(43),
                  password: "correct horse battery staple",
                  audience: "client",
                  legal_acceptances: [],
                },
                "key",
              );
      });
      await act(async () => {
        await result.current.clearLocal();
      });
      await act(async () => {
        response.resolve(newer);
        await pending;
      });
      expect(result.current.state.kind).toBe("signed_out");
      expect(await storage.get()).toBeNull();
    },
  );
  it("does not let an older 401 remove a newer identity", async () => {
    const { result, services, storage } = await setup();
    const response = deferred<OnboardingStateResponse>();
    jest.spyOn(services.api, "state").mockReturnValueOnce(response.promise);
    let old!: Promise<unknown>;
    await act(async () => {
      old = result.current.refresh().catch(() => undefined);
    });
    jest.spyOn(services.api, "resume").mockResolvedValueOnce(newer);
    await act(async () => {
      await result.current.resume({
        email: "new@example.test",
        password: "correct horse battery staple",
        audience: "client",
      });
    });
    await act(async () => {
      response.reject(
        new ApiError("Expired", 401, "session_invalid", "request"),
      );
      await old;
    });
    expect(await storage.get()).toMatchObject({ user_id: newer.user_id });
    expect(result.current.state).toMatchObject({
      kind: "continuation",
      status: { user_id: newer.user_id },
    });
    expect(result.current.error).toBeNull();
  });
  it("does not let an older resume overwrite a newer identity", async () => {
    const { result, services, storage } = await setup();
    const response = deferred<ContinuationResponse>();
    jest
      .spyOn(services.api, "resume")
      .mockReturnValueOnce(response.promise)
      .mockResolvedValueOnce(newer);
    let old!: Promise<unknown>;
    await act(async () => {
      old = result.current.resume({
        email: "old@example.test",
        password: "correct horse battery staple",
        audience: "client",
      });
    });
    await act(async () => {
      await result.current.resume({
        email: "new@example.test",
        password: "correct horse battery staple",
        audience: "client",
      });
    });
    await act(async () => {
      response.resolve(original);
      await old;
    });
    expect(await storage.get()).toMatchObject({ user_id: newer.user_id });
    expect(result.current.state).toMatchObject({
      kind: "continuation",
      status: { user_id: newer.user_id },
    });
  });
  it("does not persist an authentication response after provider unmount", async () => {
    const { result, services, storage, unmount } = await setup();
    const response = deferred<ContinuationResponse>();
    jest.spyOn(services.api, "resume").mockReturnValueOnce(response.promise);
    let pending!: Promise<unknown>;
    await act(async () => {
      pending = result.current.resume({
        email: "member@example.test",
        password: "correct horse battery staple",
        audience: "client",
      });
    });
    await unmount();
    response.resolve(newer);
    await pending;
    expect(await storage.get()).toBeNull();
  });
});

it("does not restore a cleared setup from a delayed profile save", async () => {
  const { result, services, storage } = await setup();
  const reply = deferred<import("@undugu/contracts").ProfileView>();
  jest.spyOn(services.api, "saveProfile").mockReturnValueOnce(reply.promise);
  let pending!: Promise<unknown>;
  await act(async () => {
    pending = result.current.saveProfile({
      first_name: "Amina",
      middle_name: null,
      last_name: "Member",
      phone: "+254712345678",
      expected_revision: 0,
    });
  });
  await act(async () => {
    await result.current.clearLocal();
  });
  await act(async () => {
    reply.resolve({
      first_name: "Amina",
      middle_name: null,
      last_name: "Member",
      phone: "+254712345678",
      email: "member@example.com",
      email_verified: true,
      revision: 1,
    });
    await pending;
  });
  expect(result.current.state.kind).toBe("signed_out");
  expect(await storage.get()).toBeNull();
});

it.each(["refresh", "confirm", "consent"] as const)(
  "does not replace newer server evidence with delayed %s in the same session",
  async (action) => {
    const { result, services } = await setup();
    const stale = deferred<OnboardingStateResponse>();
    if (action === "refresh")
      jest.spyOn(services.api, "state").mockReturnValueOnce(stale.promise);
    if (action === "confirm")
      jest
        .spyOn(services.api, "confirmVerification")
        .mockReturnValueOnce(stale.promise);
    if (action === "consent")
      jest.spyOn(services.api, "consent").mockReturnValueOnce(stale.promise);
    let pending!: Promise<unknown>;
    await act(async () => {
      pending =
        action === "refresh"
          ? result.current.refresh()
          : action === "confirm"
            ? result.current.confirmVerification("challenge", "123456")
            : result.current.acceptConsent({ legal_acceptances: [] });
    });
    const updated: OnboardingStateResponse = {
      ...status(),
      state_version: 2,
      profile: {
        first_name: "Corrected",
        middle_name: null,
        last_name: "Member",
        phone: "+254712345678",
        revision: 2,
        email: "member@example.com",
        email_verified: true,
      },
    };
    jest.spyOn(services.api, "saveProfile").mockResolvedValue(updated.profile!);
    jest.spyOn(services.api, "state").mockResolvedValue(updated);
    await act(async () => {
      await result.current.saveProfile({
        first_name: "Corrected",
        middle_name: null,
        last_name: "Member",
        phone: "+254712345678",
        expected_revision: 1,
      });
    });
    await act(async () => {
      stale.resolve({
        ...status(),
        state_version: 1,
        profile: { ...updated.profile!, first_name: "Old", revision: 1 },
      });
      await pending;
    });
    expect(result.current.state.kind).toBe("continuation");
    if (result.current.state.kind !== "continuation")
      throw new Error("Expected continuation");
    expect(result.current.state.status?.state_version).toBe(2);
    expect(result.current.state.status?.profile?.first_name).toBe("Corrected");
  },
);
