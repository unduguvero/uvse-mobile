import { act, renderHook, waitFor } from "@testing-library/react-native";
import { ApiError } from "../../../packages/api/src/client";
import { createMemorySessionStorage } from "@undugu/auth";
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
  const storage = createMemorySessionStorage(original);
  const services = createMobileServices("client", {
    baseUrl: "https://api.example",
    storage,
  });
  jest
    .spyOn(services.api, "state")
    .mockImplementation(async () =>
      status((await services.sessionManager.get())?.user_id),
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
  it("requires password protected resume when an onboarding session expires", async () => {
    const { result, services, storage } = await setup();
    jest
      .spyOn(services.api, "state")
      .mockRejectedValueOnce(
        new ApiError("Expired", 401, "session_invalid", "request"),
      );

    await act(async () => {
      await result.current.refresh().catch(() => undefined);
    });

    expect(result.current.state.kind).toBe("resume_required");
    expect(await storage.get()).toBeNull();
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

it.each(["start", "confirm", "regenerate", "pin"] as const)(
  "fences delayed %s security results after removal and account switch",
  async (action) => {
    const { result, services, storage } = await setup();
    const response = deferred<
      | import("@undugu/contracts").EnrollmentView
      | import("@undugu/contracts").RecoveryView
      | OnboardingStateResponse
    >();
    if (action === "start")
      jest
        .spyOn(services.api, "startTotp")
        .mockReturnValueOnce(
          response.promise as Promise<
            import("@undugu/contracts").EnrollmentView
          >,
        );
    if (action === "confirm")
      jest
        .spyOn(services.api, "confirmTotp")
        .mockReturnValueOnce(
          response.promise as Promise<import("@undugu/contracts").RecoveryView>,
        );
    if (action === "regenerate")
      jest
        .spyOn(services.api, "regenerateRecovery")
        .mockReturnValueOnce(
          response.promise as Promise<import("@undugu/contracts").RecoveryView>,
        );
    if (action === "pin")
      jest
        .spyOn(services.api, "createPin")
        .mockReturnValueOnce(
          response.promise as Promise<OnboardingStateResponse>,
        );
    let pending!: Promise<unknown>;
    await act(async () => {
      pending =
        action === "start"
          ? result.current.startTotp()
          : action === "confirm"
            ? result.current.confirmTotp("enrollment", "123456")
            : action === "regenerate"
              ? result.current.regenerateRecovery()
              : result.current.createPin("123456", "123456");
    });
    await act(async () => {
      await result.current.clearLocal();
    });
    jest.spyOn(services.api, "resume").mockResolvedValueOnce(newer);
    await act(async () => {
      await result.current.resume({
        audience: "client",
        email: "new@example.test",
        password: "correct horse battery staple",
      });
    });
    let material: unknown;
    await act(async () => {
      response.resolve(
        action === "start"
          ? {
              enrollment_id: "old",
              secret: "stale-private-seed",
              otpauth_uri: "otpauth://stale",
              expires_at: "2099-01-01T00:00:00Z",
            }
          : action === "pin"
            ? status(original.user_id)
            : { bundle_id: "old-bundle", codes: ["stale-recovery-code"] },
      );
      material = await pending;
    });
    expect(material).toBeUndefined();
    expect(await storage.get()).toMatchObject({ user_id: newer.user_id });
    expect(result.current.state).toMatchObject({
      kind: "continuation",
      status: { user_id: newer.user_id },
    });
  },
);

it("does not return an older recovery bundle after replacement in the same session", async () => {
  const { result, services } = await setup();
  const old = deferred<import("@undugu/contracts").RecoveryView>();
  jest.spyOn(services.api, "confirmTotp").mockReturnValueOnce(old.promise);
  jest
    .spyOn(services.api, "regenerateRecovery")
    .mockResolvedValueOnce({ bundle_id: "new", codes: ["new-code"] });
  let previous!: Promise<unknown>;
  await act(async () => {
    previous = result.current.confirmTotp("enrollment", "123456");
  });
  let current: unknown;
  await act(async () => {
    current = await result.current.regenerateRecovery();
  });
  expect(current).toMatchObject({ bundle_id: "new" });
  let stale: unknown;
  await act(async () => {
    old.resolve({ bundle_id: "old", codes: ["old-code"] });
    stale = await previous;
  });
  expect(stale).toBeUndefined();
});

it("adopts the confirmed business bearer once and ignores older setup responses", async () => {
  const { result, services, storage } = await setup();
  const stale = deferred<OnboardingStateResponse>();
  jest.spyOn(services.api, "state").mockReturnValueOnce(stale.promise);
  let pending!: Promise<unknown>;
  await act(async () => {
    pending = result.current.refresh();
  });
  const business = {
    access_token: "B".repeat(43),
    token_type: "Bearer" as const,
    refresh_token: "uvr1_" + "R".repeat(43),
    refresh_expires_at: "2099-01-01T00:30:00Z",
    refresh_absolute_expires_at: "2099-01-01T12:00:00Z",
    family_id: "00000000-0000-4000-8000-000000000013",
    session_id: "10000000-0000-4000-8000-000000000001",
    user_id: original.user_id,
    audience: "client" as const,
    purpose: "business" as const,
    expires_at: "2099-01-01T00:00:00Z",
    role: "member",
    organization_id: "20000000-0000-4000-8000-000000000001",
    organization_name: "Actual CBO",
    membership_id: "30000000-0000-4000-8000-000000000001",
    assignment_id: null,
    platform_grant_id: null,
    capabilities: ["member.home.read"],
    receipt_id: "40000000-0000-4000-8000-000000000001",
  };
  jest.spyOn(services.api, "confirmSummary").mockResolvedValueOnce(business);
  await act(async () => {
    await result.current.confirmSummary(5, "a-safe-confirmation-key");
  });
  await act(async () => {
    stale.resolve(status());
    await pending;
  });
  expect(result.current.state).toMatchObject({
    kind: "business",
    session: { role: "member" },
  });
  expect(await storage.get()).toMatchObject({
    purpose: "business",
    access_token: business.access_token,
  });
  expect(await storage.get()).not.toHaveProperty("confirmation");
  expect(await storage.get()).toMatchObject({
    refresh_token: business.refresh_token,
    family_id: business.family_id,
    selected_context: { kind: "membership", id: business.membership_id },
  });
  expect(await storage.get()).not.toHaveProperty("receipt_id");
  if (result.current.state.kind !== "business")
    throw new Error("Expected business state");
  expect(result.current.state.session).not.toHaveProperty("access_token");
  expect(result.current.state.session).not.toHaveProperty("refresh_token");
  expect(result.current.state.session).not.toHaveProperty("receipt_id");
  jest.spyOn(services.api, "workspace").mockResolvedValueOnce({
    session: business,
    organizations: [],
    profile: null,
    kyc: {
      status: "skipped",
      revision: 1,
      documents: [],
      organization_id: business.organization_id,
    },
  });
  let workspace: Awaited<ReturnType<typeof result.current.readWorkspace>>;
  await act(async () => {
    workspace = await result.current.readWorkspace();
  });
  expect(workspace!.session).not.toHaveProperty("access_token");
  expect(workspace!.session).not.toHaveProperty("refresh_token");
  expect(workspace!.session).not.toHaveProperty("receipt_id");
});

describe("initial authorized session adoption", () => {
  const business = {
    access_token: "Z".repeat(43),
    token_type: "Bearer" as const,
    refresh_token: "uvr1_" + "R".repeat(43),
    refresh_expires_at: "2099-01-01T00:30:00Z",
    refresh_absolute_expires_at: "2099-01-01T12:00:00Z",
    family_id: "00000000-0000-4000-8000-000000000013",
    user_id: original.user_id,
    session_id: "00000000-0000-4000-8000-000000000009",
    audience: "client" as const,
    purpose: "business" as const,
    expires_at: "2099-01-01T00:00:00Z",
    role: "member",
    organization_id: "00000000-0000-4000-8000-000000000010",
    organization_name: "Test organization",
    membership_id: "00000000-0000-4000-8000-000000000011",
    assignment_id: null,
    platform_grant_id: null,
    capabilities: ["member.home.read"],
    receipt_id: "00000000-0000-4000-8000-000000000012",
  };
  it("does not publish an activation pair when its guarded durable save is rejected", async () => {
    const { result, services } = await setup();
    jest.spyOn(services.api, "confirmSummary").mockResolvedValueOnce(business);
    jest.spyOn(services.sessionManager, "set").mockResolvedValueOnce(false);
    await act(async () => {
      await result.current
        .confirmSummary(7, "10000000-0000-4000-8000-000000000001")
        .catch(() => undefined);
    });
    expect(result.current.state.kind).toBe("completion_recovery");
  });
  it("does not read state or publish a continuation after its guarded save is rejected", async () => {
    const { result, services } = await setup();
    const state = jest.spyOn(services.api, "state").mockClear();
    jest.spyOn(services.api, "resume").mockResolvedValueOnce(newer);
    jest.spyOn(services.sessionManager, "set").mockResolvedValueOnce(false);
    await act(async () => {
      await result.current.resume({
        audience: "client",
        email: "new@example.test",
        password: "private test password",
      });
    });
    expect(result.current.state.kind).toBe("signed_out");
    expect(state).not.toHaveBeenCalled();
  });
  it.each(["clear", "switch"] as const)(
    "does not adopt delayed confirmation after %s",
    async (action) => {
      const { result, services, storage } = await setup();
      const response = deferred<typeof business>();
      const confirm = jest
        .spyOn(services.api, "confirmSummary")
        .mockReturnValue(response.promise);
      let pending!: Promise<unknown>;
      await act(async () => {
        pending = result.current.confirmSummary(
          7,
          "10000000-0000-4000-8000-000000000001",
        );
      });
      await waitFor(() => expect(confirm).toHaveBeenCalled());
      if (action === "clear")
        await act(async () => {
          await result.current.clearLocal();
        });
      else {
        jest.spyOn(services.api, "resume").mockResolvedValue(newer);
        await act(async () => {
          await result.current.resume({
            audience: "client",
            email: "new@example.test",
            password: "private test password",
          });
        });
      }
      await act(async () => {
        response.resolve(business);
        await pending;
      });
      expect(result.current.state.kind).toBe(
        action === "clear" ? "signed_out" : "continuation",
      );
      expect(await storage.get()).toEqual(
        action === "clear"
          ? null
          : expect.objectContaining({
              access_token: newer.access_token,
              user_id: newer.user_id,
            }),
      );
    },
  );
  it("does not adopt delayed recovery after local removal", async () => {
    const { result, services, storage } = await setup();
    jest
      .spyOn(services.api, "confirmSummary")
      .mockRejectedValue(new TypeError("test ambiguous confirmation"));
    await act(async () => {
      await result.current
        .confirmSummary(7, "10000000-0000-4000-8000-000000000001")
        .catch(() => undefined);
    });
    expect(result.current.state.kind).toBe("completion_recovery");
    const response = deferred<typeof business>();
    const finish = jest
      .spyOn(services.api, "finishCompletionRecovery")
      .mockReturnValue(response.promise);
    const challenge = {
      challenge_id: "00000000-0000-4000-8000-000000000013",
      session_id: "00000000-0000-4000-8000-000000000014",
      audience: "client" as const,
      purpose: "activation_recovery" as const,
      expires_at: "2099-01-01T00:00:00Z",
      access_token: "R".repeat(43),
    };
    let pending!: Promise<unknown>;
    await act(async () => {
      pending = result.current.finishCompletionRecovery(challenge, "123456");
    });
    await waitFor(() => expect(finish).toHaveBeenCalled());
    await act(async () => {
      await result.current.clearLocal();
    });
    await act(async () => {
      response.resolve(business);
      await pending;
    });
    expect(result.current.state.kind).toBe("signed_out");
    expect(await storage.get()).toBeNull();
  });
});
