import type { BusinessSessionView } from "@undugu/contracts";
import type { MobileAudience, StoredBusinessPair } from "./session";

export const sessionUuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export type SelectedContext = {
  kind: "membership" | "admin_assignment" | "platform_grant";
  id: string;
};

function isId(value: unknown): value is string {
  return typeof value === "string" && sessionUuid.test(value);
}
function isNullableId(value: unknown): value is string | null {
  return value === null || isId(value);
}
function isCapabilities(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    Array.from(value).every((item: unknown) => typeof item === "string")
  );
}
export function selectedContext(view: BusinessSessionView): SelectedContext {
  if (view.membership_id) return { kind: "membership", id: view.membership_id };
  if (view.assignment_id)
    return { kind: "admin_assignment", id: view.assignment_id };
  if (view.platform_grant_id)
    return { kind: "platform_grant", id: view.platform_grant_id };
  throw new Error("The API returned an invalid business session.");
}

/** Construct a new, secret-free authority projection from an untrusted response. */
export function safeBusinessSessionView(
  value: unknown,
  expected: {
    audience: MobileAudience;
    user_id: string;
    session_id?: string;
    selected_context?: SelectedContext;
  },
  now: number,
): BusinessSessionView {
  const invalid = () =>
    new Error("The API returned an invalid business session.");
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw invalid();
  const item = value as Record<string, unknown>;
  if (
    item.audience !== expected.audience ||
    item.purpose !== "business" ||
    item.user_id !== expected.user_id ||
    !isId(item.user_id) ||
    !isId(item.session_id) ||
    (expected.session_id !== undefined &&
      item.session_id !== expected.session_id) ||
    typeof item.expires_at !== "string" ||
    !Number.isFinite(Date.parse(item.expires_at)) ||
    Date.parse(item.expires_at) <= now ||
    typeof item.role !== "string" ||
    !item.role ||
    !(
      item.organization_name === null ||
      typeof item.organization_name === "string"
    ) ||
    !isNullableId(item.organization_id) ||
    !isNullableId(item.membership_id) ||
    !isNullableId(item.assignment_id) ||
    !isNullableId(item.platform_grant_id) ||
    !isCapabilities(item.capabilities)
  )
    throw invalid();

  if (expected.audience === "client") {
    if (
      item.role !== "member" ||
      !item.membership_id ||
      !item.organization_id ||
      item.assignment_id !== null ||
      item.platform_grant_id !== null
    )
      throw invalid();
  } else {
    if (item.membership_id !== null) throw invalid();
    if (item.assignment_id) {
      if (
        ![
          "foundation_admin",
          "branch_admin",
          "cbo_admin",
          "group_leader",
        ].includes(item.role) ||
        !item.organization_id ||
        item.platform_grant_id !== null
      )
        throw invalid();
    } else if (
      !item.platform_grant_id ||
      item.role !== "platform_admin" ||
      item.organization_id !== null ||
      item.organization_name !== null
    )
      throw invalid();
  }

  const result: BusinessSessionView = {
    session_id: item.session_id,
    user_id: item.user_id,
    audience: expected.audience,
    purpose: "business",
    expires_at: item.expires_at,
    role: item.role,
    organization_id: item.organization_id,
    organization_name: item.organization_name,
    membership_id: item.membership_id,
    assignment_id: item.assignment_id,
    platform_grant_id: item.platform_grant_id,
    capabilities: [...item.capabilities],
  };
  const context = selectedContext(result);
  if (
    expected.selected_context &&
    (context.kind !== expected.selected_context.kind ||
      context.id !== expected.selected_context.id)
  )
    throw invalid();
  return result;
}

/** Parse the actual wire pair; stored access-only records never gain refresh authority. */
export function businessPair(
  value: unknown,
  expected: { audience: MobileAudience; user_id: string },
  now: number,
  predecessor?: StoredBusinessPair,
): StoredBusinessPair {
  const view = safeBusinessSessionView(
    value,
    {
      ...expected,
      ...(predecessor
        ? {
            session_id: predecessor.session_id,
            selected_context: predecessor.selected_context,
          }
        : {}),
    },
    now,
  );
  // The safe-view parser has established a non-array response object.
  const item = value as Record<string, unknown>;
  const access = Date.parse(view.expires_at);
  const idle =
    typeof item.refresh_expires_at === "string"
      ? Date.parse(item.refresh_expires_at)
      : NaN;
  const absolute =
    typeof item.refresh_absolute_expires_at === "string"
      ? Date.parse(item.refresh_absolute_expires_at)
      : NaN;
  if (
    item.token_type !== "Bearer" ||
    typeof item.access_token !== "string" ||
    !/^[A-Za-z0-9_-]{43}$/.test(item.access_token) ||
    typeof item.refresh_token !== "string" ||
    !/^uvr1_[A-Za-z0-9_-]{43}$/.test(item.refresh_token) ||
    !isId(item.family_id) ||
    typeof item.refresh_expires_at !== "string" ||
    typeof item.refresh_absolute_expires_at !== "string" ||
    !Number.isFinite(idle) ||
    !Number.isFinite(absolute) ||
    access > idle ||
    idle > absolute ||
    idle <= now ||
    absolute <= now ||
    (predecessor &&
      (item.family_id !== predecessor.family_id ||
        absolute !== Date.parse(predecessor.refresh_absolute_expires_at) ||
        item.access_token === predecessor.access_token ||
        item.refresh_token === predecessor.refresh_token))
  )
    throw new Error("The API returned an invalid credential pair.");
  return {
    access_token: item.access_token,
    audience: view.audience,
    purpose: "business",
    expires_at: view.expires_at,
    session_id: view.session_id,
    user_id: view.user_id,
    refresh_token: item.refresh_token,
    refresh_expires_at: item.refresh_expires_at,
    refresh_absolute_expires_at: item.refresh_absolute_expires_at,
    family_id: item.family_id,
    selected_context: selectedContext(view),
  };
}
