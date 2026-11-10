import type { RequestCredential } from "@undugu/api";
import type {
  BusinessSessionView,
  ContinuationResponse,
  AuthenticatedSessionResponse,
} from "@undugu/contracts";
import {
  businessPair,
  isBusinessPair,
  safeBusinessSessionView,
  type ConfirmationIntent,
  type MobileAudience,
  type StoredBusinessPair,
  type StoredContinuation,
  type StoredMobileSession,
  type StorageEpoch,
  type createMobileSessionManager,
} from "@undugu/auth";

export type ProviderLease = symbol;
export type CredentialGeneration = symbol;
export interface SafeCredentialSnapshot {
  kind: "empty" | "onboarding" | "business" | "fresh_login_required";
  revision: symbol | null;
  business: BusinessSessionView | null;
}
export class CredentialSupersededError extends Error {
  constructor() {
    super("The session operation was superseded.");
    this.name = "CredentialSupersededError";
  }
}
export class FreshLoginRequiredError extends Error {
  constructor() {
    super("Sign in again to continue.");
    this.name = "FreshLoginRequiredError";
  }
}

/** Service-owned credentials. Nothing returned in a snapshot contains a bearer or proof. */
export function createCredentialLifecycle({
  audience,
  sessionManager,
  refresh,
  now = Date.now,
}: {
  audience: MobileAudience;
  sessionManager: ReturnType<typeof createMobileSessionManager>;
  refresh: (body: {
    audience: MobileAudience;
    refresh_token: string;
  }) => Promise<AuthenticatedSessionResponse>;
  now?: () => number;
}) {
  let owner: ProviderLease | null = null;
  let generation: CredentialGeneration = Symbol();
  let storageEpoch: StorageEpoch = Symbol();
  let current: StoredMobileSession | null = null;
  let revision: symbol | null = null;
  let view: BusinessSessionView | null = null;
  let kind: SafeCredentialSnapshot["kind"] = "empty";
  let initialized = true;
  let hydration: Promise<void> | null = null;
  let rotation: {
    promise: Promise<void>;
    owner: ProviderLease;
    generation: CredentialGeneration;
  } | null = null;
  const pendingRotation = () => rotation;
  const listeners = new Map<ProviderLease, Set<() => void>>();
  const isCurrent = (
    expectedOwner: ProviderLease,
    expectedGeneration: CredentialGeneration,
  ) => owner === expectedOwner && generation === expectedGeneration;
  function notify() {
    if (owner) for (const listener of listeners.get(owner) ?? []) listener();
  }
  function reset(nextKind: SafeCredentialSnapshot["kind"] = "empty") {
    current = null;
    revision = null;
    view = null;
    kind = nextKind;
    hydration = null;
    rotation = null;
    initialized = nextKind !== "empty";
  }
  function assertOwner(
    expectedOwner: ProviderLease,
    expectedGeneration: CredentialGeneration,
  ) {
    if (!isCurrent(expectedOwner, expectedGeneration))
      throw new CredentialSupersededError();
  }
  async function failClosed(
    expectedOwner: ProviderLease,
    expectedGeneration: CredentialGeneration,
  ): Promise<never> {
    if (!isCurrent(expectedOwner, expectedGeneration))
      throw new CredentialSupersededError();
    reset("fresh_login_required");
    const expectedEpoch = storageEpoch;
    notify();
    try {
      await sessionManager.clearIfCurrent(expectedEpoch, () =>
        isCurrent(expectedOwner, expectedGeneration),
      );
    } catch {
      throw new FreshLoginRequiredError();
    }
    assertOwner(expectedOwner, expectedGeneration);
    throw new FreshLoginRequiredError();
  }
  function hydrate(
    expectedOwner: ProviderLease,
    expectedGeneration: CredentialGeneration,
  ): Promise<void> {
    if (initialized) return Promise.resolve();
    if (hydration) return hydration;
    const expectedEpoch = storageEpoch;
    hydration = (async () => {
      const saved = await sessionManager.get(expectedEpoch);
      assertOwner(expectedOwner, expectedGeneration);
      current = saved;
      revision = saved ? Symbol() : null;
      view = null;
      kind = saved?.purpose ?? "empty";
      initialized = true;
      notify();
    })();
    return hydration;
  }
  function requestCredential(
    expectedOwner: ProviderLease,
    expectedGeneration: CredentialGeneration,
    expectedEpoch: StorageEpoch,
  ): RequestCredential | null {
    assertOwner(expectedOwner, expectedGeneration);
    if (storageEpoch !== expectedEpoch) throw new CredentialSupersededError();
    if (!current || !revision || Date.parse(current.expires_at) <= now())
      return null;
    const capturedRevision = revision,
      accessToken = current.access_token;
    return {
      accessToken,
      revision: capturedRevision,
      assertCurrent() {
        assertOwner(expectedOwner, expectedGeneration);
        if (
          storageEpoch !== expectedEpoch ||
          revision !== capturedRevision ||
          rotation ||
          !current ||
          Date.parse(current.expires_at) <= now()
        )
          throw new CredentialSupersededError();
      },
    };
  }
  async function rotate(
    expectedOwner: ProviderLease,
    expectedGeneration: CredentialGeneration,
    predecessor: StoredBusinessPair,
  ) {
    const expectedEpoch = storageEpoch;
    const active = () =>
      isCurrent(expectedOwner, expectedGeneration) &&
      storageEpoch === expectedEpoch;
    const assertRotation = () => {
      if (!active()) throw new CredentialSupersededError();
    };
    try {
      const reservation = await sessionManager.consumeForRefresh(
        predecessor,
        expectedEpoch,
        active,
      );
      assertRotation();
      if (!reservation)
        return await failClosed(expectedOwner, expectedGeneration);
      // This request is intentionally outside the storage queue, on public transport, once.
      const response = await refresh({
        audience,
        refresh_token: predecessor.refresh_token,
      });
      assertRotation();
      const pair = businessPair(
        response,
        { audience, user_id: predecessor.user_id },
        now(),
        predecessor,
      );
      const safe = safeBusinessSessionView(
        response,
        {
          audience,
          user_id: pair.user_id,
          session_id: pair.session_id,
          selected_context: pair.selected_context,
        },
        now(),
      );
      const saved = await sessionManager.commitRefresh(
        reservation,
        pair,
        active,
      );
      assertRotation();
      if (!saved) return await failClosed(expectedOwner, expectedGeneration);
      current = pair;
      revision = Symbol();
      view = safe;
      kind = "business";
      notify();
    } catch (failure) {
      if (!active()) throw new CredentialSupersededError();
      if (failure instanceof FreshLoginRequiredError) throw failure;
      return failClosed(expectedOwner, expectedGeneration);
    }
  }
  async function getRequestCredential(): Promise<RequestCredential | null> {
    const expectedOwner = owner,
      expectedGeneration = generation,
      expectedEpoch = storageEpoch;
    if (!expectedOwner) return null;
    const pending = pendingRotation();
    if (pending) {
      await pending.promise;
      return requestCredential(
        expectedOwner,
        expectedGeneration,
        expectedEpoch,
      );
    }
    await hydrate(expectedOwner, expectedGeneration);
    assertOwner(expectedOwner, expectedGeneration);
    const hydratedRotation = pendingRotation();
    if (hydratedRotation) {
      await hydratedRotation.promise;
      return requestCredential(
        expectedOwner,
        expectedGeneration,
        expectedEpoch,
      );
    }
    if (kind === "fresh_login_required") throw new FreshLoginRequiredError();
    if (!current) return null;
    if (isBusinessPair(current)) {
      const accessExpiry = Date.parse(current.expires_at),
        absolute = Date.parse(current.refresh_absolute_expires_at);
      if (Date.parse(current.refresh_expires_at) <= now() || absolute <= now())
        return failClosed(expectedOwner, expectedGeneration);
      if (
        accessExpiry - now() <= 30_000 &&
        (accessExpiry !== absolute || accessExpiry <= now())
      ) {
        const predecessor = current;
        // Install before the first await. Earlier request leases become stale synchronously.
        revision = null;
        const pending = {
          owner: expectedOwner,
          generation: expectedGeneration,
          promise: Promise.resolve(),
        };
        rotation = pending;
        pending.promise = Promise.resolve()
          .then(() => rotate(expectedOwner, expectedGeneration, predecessor))
          .finally(() => {
            if (rotation === pending) rotation = null;
          });
        await pending.promise;
        return requestCredential(
          expectedOwner,
          expectedGeneration,
          expectedEpoch,
        );
      }
    } else if (
      current.purpose === "business" &&
      Date.parse(current.expires_at) <= now()
    )
      return failClosed(expectedOwner, expectedGeneration);
    return requestCredential(expectedOwner, expectedGeneration, expectedEpoch);
  }
  return {
    isCurrent,
    attach(): ProviderLease {
      owner = Symbol();
      generation = Symbol();
      storageEpoch = sessionManager.beginEpoch();
      reset();
      initialized = false;
      listeners.clear();
      return owner;
    },
    detach(expectedOwner: ProviderLease) {
      listeners.delete(expectedOwner);
      if (owner !== expectedOwner) return;
      owner = null;
      storageEpoch = sessionManager.beginEpoch();
      reset();
    },
    async synchronize() {
      const expectedOwner = owner;
      if (!expectedOwner) return;
      const expectedGeneration = this.beginGeneration(expectedOwner);
      await hydrate(expectedOwner, expectedGeneration);
    },
    beginGeneration(expectedOwner: ProviderLease): CredentialGeneration {
      if (owner !== expectedOwner) throw new CredentialSupersededError();
      generation = Symbol();
      storageEpoch = sessionManager.beginEpoch();
      reset();
      notify();
      return generation;
    },
    subscribe(expectedOwner: ProviderLease, listener: () => void) {
      if (owner !== expectedOwner) return () => undefined;
      const observers = listeners.get(expectedOwner) ?? new Set<() => void>();
      listeners.set(expectedOwner, observers);
      observers.add(listener);
      return () => {
        observers.delete(listener);
      };
    },
    snapshot(expectedOwner: ProviderLease): SafeCredentialSnapshot {
      const business =
        owner === expectedOwner && view
          ? { ...view, capabilities: [...view.capabilities] }
          : null;
      if (business) {
        Object.freeze(business.capabilities);
        Object.freeze(business);
      }
      return Object.freeze({
        kind: owner === expectedOwner ? kind : "empty",
        revision: owner === expectedOwner ? revision : null,
        business,
      });
    },
    async restore(
      expectedOwner: ProviderLease,
      expectedGeneration: CredentialGeneration,
    ): Promise<StoredContinuation | null> {
      assertOwner(expectedOwner, expectedGeneration);
      initialized = false;
      await hydrate(expectedOwner, expectedGeneration);
      assertOwner(expectedOwner, expectedGeneration);
      return current?.purpose === "onboarding"
        ? {
            ...current,
            ...(current.confirmation
              ? { confirmation: { ...current.confirmation } }
              : {}),
          }
        : null;
    },
    getRequestCredential,
    hasBusiness(
      expectedOwner: ProviderLease,
      expectedGeneration: CredentialGeneration,
    ) {
      return (
        isCurrent(expectedOwner, expectedGeneration) &&
        current?.purpose === "business"
      );
    },
    async adoptContinuation(
      expectedOwner: ProviderLease,
      expectedGeneration: CredentialGeneration,
      response: ContinuationResponse,
    ): Promise<boolean> {
      assertOwner(expectedOwner, expectedGeneration);
      const expectedEpoch = storageEpoch;
      const saved = await sessionManager.set(
        response,
        () => isCurrent(expectedOwner, expectedGeneration),
        expectedEpoch,
      );
      if (!saved || !isCurrent(expectedOwner, expectedGeneration)) return false;
      current = {
        access_token: response.access_token,
        audience: response.audience,
        purpose: "onboarding",
        expires_at: response.expires_at,
        session_id: response.session_id,
        user_id: response.user_id,
      };
      initialized = true;
      revision = Symbol();
      kind = "onboarding";
      view = null;
      notify();
      return true;
    },
    async adoptBusiness(
      expectedOwner: ProviderLease,
      expectedGeneration: CredentialGeneration,
      response: unknown,
      expectedUser: string,
    ): Promise<BusinessSessionView | undefined> {
      assertOwner(expectedOwner, expectedGeneration);
      const pair = businessPair(
        response,
        { audience, user_id: expectedUser },
        now(),
      );
      const safe = safeBusinessSessionView(
        response,
        { audience, user_id: expectedUser },
        now(),
      );
      const expectedEpoch = storageEpoch;
      const saved = await sessionManager.set(
        pair,
        () => isCurrent(expectedOwner, expectedGeneration),
        expectedEpoch,
      );
      if (!isCurrent(expectedOwner, expectedGeneration)) return;
      if (!saved) throw new Error("The session save was superseded.");
      current = pair;
      revision = Symbol();
      kind = "business";
      view = safe;
      initialized = true;
      notify();
      return safe;
    },
    acceptBusinessView(
      expectedOwner: ProviderLease,
      expectedGeneration: CredentialGeneration,
      response: unknown,
      expectedRevision?: symbol,
    ): BusinessSessionView | undefined {
      assertOwner(expectedOwner, expectedGeneration);
      if (!current || current.purpose !== "business")
        throw new FreshLoginRequiredError();
      if (expectedRevision !== undefined && revision !== expectedRevision)
        return;
      const safe = safeBusinessSessionView(
        response,
        {
          audience,
          user_id: current.user_id,
          session_id: current.session_id,
          ...(isBusinessPair(current)
            ? { selected_context: current.selected_context }
            : {}),
        },
        now(),
      );
      view = safe;
      notify();
      return safe;
    },
    async prepareConfirmation(
      expectedOwner: ProviderLease,
      expectedGeneration: CredentialGeneration,
      intent: ConfirmationIntent,
    ) {
      assertOwner(expectedOwner, expectedGeneration);
      const saved = await sessionManager.prepareConfirmation(intent, () =>
        isCurrent(expectedOwner, expectedGeneration),
      );
      if (!isCurrent(expectedOwner, expectedGeneration)) return;
      if (saved) {
        current = saved;
        notify();
      }
      return saved;
    },
    async clearConfirmation(
      expectedOwner: ProviderLease,
      expectedGeneration: CredentialGeneration,
    ) {
      assertOwner(expectedOwner, expectedGeneration);
      await sessionManager.clearConfirmation(() =>
        isCurrent(expectedOwner, expectedGeneration),
      );
      if (
        isCurrent(expectedOwner, expectedGeneration) &&
        current?.purpose === "onboarding"
      ) {
        const next = { ...current };
        delete next.confirmation;
        current = next;
        notify();
      }
    },
    async rejectUnauthorized(
      expectedOwner: ProviderLease,
      expectedGeneration: CredentialGeneration,
      expectedRevision: symbol,
    ): Promise<boolean> {
      if (
        !isCurrent(expectedOwner, expectedGeneration) ||
        current?.purpose !== "business" ||
        revision !== expectedRevision
      )
        return false;
      storageEpoch = sessionManager.beginEpoch();
      reset("fresh_login_required");
      notify();
      const expectedEpoch = storageEpoch;
      await sessionManager.clearIfCurrent(expectedEpoch, () =>
        isCurrent(expectedOwner, expectedGeneration),
      );
      return isCurrent(expectedOwner, expectedGeneration);
    },
    async clear(
      expectedOwner: ProviderLease,
      expectedGeneration: CredentialGeneration,
    ) {
      assertOwner(expectedOwner, expectedGeneration);
      storageEpoch = sessionManager.beginEpoch();
      reset();
      notify();
      const expectedEpoch = storageEpoch;
      await sessionManager.clearIfCurrent(expectedEpoch, () =>
        isCurrent(expectedOwner, expectedGeneration),
      );
    },
    captureLogoutAccess(
      expectedOwner: ProviderLease,
      expectedGeneration: CredentialGeneration,
    ): string | null {
      if (
        !isCurrent(expectedOwner, expectedGeneration) ||
        rotation ||
        !current ||
        Date.parse(current.expires_at) <= now()
      )
        return null;
      return current.access_token;
    },
  };
}
