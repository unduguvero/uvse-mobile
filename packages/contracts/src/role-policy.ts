export type UserRole =
  | "member"
  | "group_leader"
  | "cbo_admin"
  | "branch_admin"
  | "foundation_admin"
  | "super_admin";

export type DashboardArea =
  | "foundation"
  | "undugu"
  | "cbo"
  | "group"
  | "member"
  | "profile"
  | "help";

export type MobileArea =
  | "foundation"
  | "undugu"
  | "cbo"
  | "group"
  | "member"
  | "me";

export type RoleCapability =
  | "personal.profile.view"
  | "personal.profile.update"
  | "personal.wallet.view"
  | "personal.wallet.send"
  | "personal.wallet.request"
  | "personal.wallet.deposit"
  | "personal.wallet.withdraw"
  | "personal.wallet.pay_entity"
  | "personal.notifications.view"
  | "personal.invitations.view"
  | "personal.help.view"
  | "member.home.view"
  | "member.wallet.view"
  | "member.contributions.view"
  | "member.grow.view"
  | "member.community.view"
  | "member.finance.view"
  | "member.transactions.view"
  | "member.password.update"
  | "branch.home.view"
  | "branch.finance.manage"
  | "branch.transactions.view"
  | "branch.organization.manage"
  | "branch.admin.view"
  | "branch.community.view"
  | "branch.help_admin.view"
  | "branch.reports.view"
  | "branch.settings.update"
  | "cbo.home.view"
  | "cbo.finance.manage"
  | "cbo.transactions.view"
  | "cbo.groups.manage"
  | "cbo.admin.view"
  | "cbo.community.view"
  | "cbo.reports.view"
  | "cbo.settings.update"
  | "foundation.home.view"
  | "foundation.finance.manage"
  | "foundation.transactions.view"
  | "foundation.organization.manage"
  | "foundation.admin.view"
  | "foundation.community.view"
  | "foundation.help_admin.view"
  | "foundation.reports.view"
  | "foundation.settings.update"
  | "group.home.view"
  | "group.finance.manage"
  | "group.mgr.manage"
  | "group.members.manage"
  | "group.manage"
  | "group.wallet.view"
  | "group.transactions.view"
  | "group.community.view"
  | "group.reports.view"
  | "group.settings.update";

export interface MobileTab {
  href: string;
  icon: string;
  label: string;
}

const roleLevels: Record<UserRole, number> = {
  member: 1,
  group_leader: 2,
  cbo_admin: 3,
  branch_admin: 4,
  foundation_admin: 5,
  super_admin: 5,
};

const dashboardAreaLevels: Record<DashboardArea, number> = {
  member: 1,
  group: 2,
  cbo: 3,
  undugu: 4,
  foundation: 5,
  profile: 1,
  help: 1,
};

const defaultDashboardPaths: Record<UserRole, string> = {
  super_admin: "/dashboard/foundation",
  foundation_admin: "/dashboard/foundation",
  branch_admin: "/dashboard/undugu",
  cbo_admin: "/dashboard/cbo",
  group_leader: "/dashboard/group",
  member: "/dashboard/member",
};

const roleMobileAreas: Record<UserRole, MobileArea> = {
  branch_admin: "undugu",
  cbo_admin: "cbo",
  foundation_admin: "foundation",
  group_leader: "group",
  member: "member",
  super_admin: "foundation",
};

const personalCapabilities = [
  "personal.profile.view",
  "personal.profile.update",
  "personal.wallet.view",
  "personal.wallet.send",
  "personal.wallet.request",
  "personal.wallet.deposit",
  "personal.wallet.withdraw",
  "personal.wallet.pay_entity",
  "personal.notifications.view",
  "personal.invitations.view",
  "personal.help.view",
] as const satisfies readonly RoleCapability[];

const roleCapabilities: Record<UserRole, readonly RoleCapability[]> = {
  branch_admin: [
    ...personalCapabilities,
    "branch.home.view",
    "branch.finance.manage",
    "branch.transactions.view",
    "branch.organization.manage",
    "branch.admin.view",
    "branch.community.view",
    "branch.help_admin.view",
    "branch.reports.view",
    "branch.settings.update",
  ],
  cbo_admin: [
    ...personalCapabilities,
    "cbo.home.view",
    "cbo.finance.manage",
    "cbo.transactions.view",
    "cbo.groups.manage",
    "cbo.admin.view",
    "cbo.community.view",
    "cbo.reports.view",
    "cbo.settings.update",
  ],
  foundation_admin: [
    ...personalCapabilities,
    "foundation.home.view",
    "foundation.finance.manage",
    "foundation.transactions.view",
    "foundation.organization.manage",
    "foundation.admin.view",
    "foundation.community.view",
    "foundation.help_admin.view",
    "foundation.reports.view",
    "foundation.settings.update",
  ],
  group_leader: [
    ...personalCapabilities,
    "group.home.view",
    "group.finance.manage",
    "group.mgr.manage",
    "group.members.manage",
    "group.manage",
    "group.wallet.view",
    "group.transactions.view",
    "group.community.view",
    "group.reports.view",
    "group.settings.update",
  ],
  member: [
    ...personalCapabilities,
    "member.home.view",
    "member.wallet.view",
    "member.contributions.view",
    "member.grow.view",
    "member.community.view",
    "member.finance.view",
    "member.transactions.view",
    "member.password.update",
  ],
  super_admin: [
    ...personalCapabilities,
    "foundation.home.view",
    "foundation.finance.manage",
    "foundation.transactions.view",
    "foundation.organization.manage",
    "foundation.admin.view",
    "foundation.community.view",
    "foundation.help_admin.view",
    "foundation.reports.view",
    "foundation.settings.update",
  ],
};

const mobileTabs: Record<UserRole, MobileTab[]> = {
  super_admin: [
    { href: "/foundation", icon: "dashboard", label: "Home" },
    { href: "/foundation/finance", icon: "account_balance_wallet", label: "Finance" },
    { href: "/foundation/organization", icon: "business", label: "Organization" },
    { href: "/foundation/community", icon: "groups", label: "Community" },
    { href: "/foundation/more", icon: "more_horiz", label: "More" },
  ],
  foundation_admin: [
    { href: "/foundation", icon: "dashboard", label: "Home" },
    { href: "/foundation/finance", icon: "account_balance_wallet", label: "Finance" },
    { href: "/foundation/organization", icon: "business", label: "Organization" },
    { href: "/foundation/community", icon: "groups", label: "Community" },
    { href: "/foundation/more", icon: "more_horiz", label: "More" },
  ],
  branch_admin: [
    { href: "/undugu", icon: "dashboard", label: "Home" },
    { href: "/undugu/finance", icon: "account_balance_wallet", label: "Finance" },
    { href: "/undugu/transactions", icon: "swap_horiz", label: "Transactions" },
    { href: "/undugu/organization", icon: "business", label: "Organization" },
    { href: "/undugu/more", icon: "more_horiz", label: "More" },
  ],
  cbo_admin: [
    { href: "/cbo", icon: "dashboard", label: "Home" },
    { href: "/cbo/finance", icon: "account_balance_wallet", label: "Finance" },
    { href: "/cbo/groups", icon: "groups", label: "Groups" },
    { href: "/cbo/community", icon: "forum", label: "Community" },
    { href: "/cbo/more", icon: "more_horiz", label: "More" },
  ],
  group_leader: [
    { href: "/group", icon: "dashboard", label: "Home" },
    { href: "/group/wallet", icon: "account_balance_wallet", label: "Wallet" },
    { href: "/group/mgr", icon: "cycle", label: "MGR" },
    { href: "/group/members", icon: "groups", label: "Members" },
    { href: "/group/more", icon: "more_horiz", label: "More" },
  ],
  member: [
    { href: "/member", icon: "dashboard", label: "Home" },
    { href: "/member/wallet", icon: "account_balance_wallet", label: "Wallet" },
    { href: "/member/contributions", icon: "payments", label: "Contributions" },
    { href: "/member/grow", icon: "trending_up", label: "Grow" },
    { href: "/member/more", icon: "more_horiz", label: "More" },
  ],
};

export function isKnownUserRole(value: string): value is UserRole {
  return value in roleLevels;
}

export function coerceUserRole(value: string | null | undefined): UserRole {
  return value && isKnownUserRole(value) ? value : "member";
}

export function getDefaultDashboardPath(role: UserRole): string {
  return defaultDashboardPaths[role];
}

export function getDefaultMobilePath(role: UserRole): string {
  return mobileTabs[role][0]?.href ?? "/member";
}

export function getMobileTabsForRole(role: UserRole): MobileTab[] {
  return mobileTabs[role].map((tab) => ({ ...tab }));
}

export function getRoleCapabilities(role: UserRole): RoleCapability[] {
  return [...roleCapabilities[role]];
}

export function hasRoleCapability(role: string, capability: string | null | undefined): capability is RoleCapability {
  return isKnownUserRole(role) && Boolean(capability) && roleCapabilities[role].includes(capability as RoleCapability);
}

export function getDashboardAreaFromPath(pathname: string): DashboardArea | null {
  const [, dashboard, area] = pathname.split("/");

  if (dashboard !== "dashboard") {
    return null;
  }

  if (!area) {
    return null;
  }

  if (area in dashboardAreaLevels) {
    return area as DashboardArea;
  }

  return null;
}

export function isDashboardPathAllowed(role: UserRole, pathname: string): boolean {
  const area = getDashboardAreaFromPath(pathname);

  if (!area) {
    return pathname === "/dashboard";
  }

  return roleLevels[role] >= dashboardAreaLevels[area];
}

export function isMobilePathAllowed(role: UserRole, pathname: string): boolean {
  const area = pathname.split(/[?#]/)[0]?.split("/").filter(Boolean)[0];

  if (!area) {
    return true;
  }

  if (area === "me") {
    return true;
  }

  return area === roleMobileAreas[role];
}
