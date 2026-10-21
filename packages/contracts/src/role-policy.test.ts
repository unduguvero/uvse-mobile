import { describe, expect, it } from "vitest";
import {
  coerceUserRole,
  getDefaultDashboardPath,
  getDefaultMobilePath,
  getMobileTabsForRole,
  hasRoleCapability,
  isKnownUserRole,
  isDashboardPathAllowed,
  isMobilePathAllowed,
} from "./role-policy";

describe("role policy", () => {
  it("maps every backend role to the intended web dashboard home", () => {
    expect(getDefaultDashboardPath("super_admin")).toBe("/dashboard/foundation");
    expect(getDefaultDashboardPath("foundation_admin")).toBe(
      "/dashboard/foundation",
    );
    expect(getDefaultDashboardPath("branch_admin")).toBe("/dashboard/undugu");
    expect(getDefaultDashboardPath("cbo_admin")).toBe("/dashboard/cbo");
    expect(getDefaultDashboardPath("group_leader")).toBe("/dashboard/group");
    expect(getDefaultDashboardPath("member")).toBe("/dashboard/member");
  });

  it("authorizes higher-level roles into lower-level dashboard sections", () => {
    expect(isDashboardPathAllowed("foundation_admin", "/dashboard/cbo")).toBe(
      true,
    );
    expect(isDashboardPathAllowed("branch_admin", "/dashboard/cbo/groups")).toBe(
      true,
    );
    expect(isDashboardPathAllowed("member", "/dashboard/group/members")).toBe(
      false,
    );
    expect(isDashboardPathAllowed("member", "/dashboard/profile/account")).toBe(
      true,
    );
  });

  it("returns static mobile tabs by role", () => {
    expect(getMobileTabsForRole("branch_admin").map((tab) => tab.label)).toEqual([
      "Home",
      "Finance",
      "Transactions",
      "Organization",
      "More",
    ]);
    expect(getMobileTabsForRole("member").map((tab) => tab.href)).toEqual([
      "/member",
      "/member/wallet",
      "/member/contributions",
      "/member/grow",
      "/member/more",
    ]);
  });

  it("maps every backend role to the intended mobile home", () => {
    expect(getDefaultMobilePath("super_admin")).toBe("/foundation");
    expect(getDefaultMobilePath("foundation_admin")).toBe("/foundation");
    expect(getDefaultMobilePath("branch_admin")).toBe("/undugu");
    expect(getDefaultMobilePath("cbo_admin")).toBe("/cbo");
    expect(getDefaultMobilePath("group_leader")).toBe("/group");
    expect(getDefaultMobilePath("member")).toBe("/member");
  });

  it("keeps mobile role namespaces isolated for deep links and role changes", () => {
    expect(isMobilePathAllowed("foundation_admin", "/cbo/groups")).toBe(false);
    expect(isMobilePathAllowed("branch_admin", "/cbo/groups")).toBe(false);
    expect(isMobilePathAllowed("branch_admin", "/undugu/transactions")).toBe(true);
    expect(isMobilePathAllowed("group_leader", "/group/mgr/cycle-1")).toBe(true);
    expect(isMobilePathAllowed("member", "/group/members")).toBe(false);
    expect(isMobilePathAllowed("member", "/member/wallet")).toBe(true);
  });

  it("allows shared personal mobile routes for every authenticated role", () => {
    const sharedPersonalRoutes = [
      "/me/account",
      "/me/account/send",
      "/me/profile/details",
      "/me/help",
      "/me/invitations",
      "/me/notifications",
    ];

    sharedPersonalRoutes.forEach((pathname) => {
      expect(isMobilePathAllowed("member", pathname)).toBe(true);
      expect(isMobilePathAllowed("group_leader", pathname)).toBe(true);
      expect(isMobilePathAllowed("cbo_admin", pathname)).toBe(true);
      expect(isMobilePathAllowed("branch_admin", pathname)).toBe(true);
      expect(isMobilePathAllowed("foundation_admin", pathname)).toBe(true);
      expect(isMobilePathAllowed("super_admin", pathname)).toBe(true);
    });
  });

  it("maps backend roles to explicit mobile capabilities", () => {
    expect(hasRoleCapability("member", "personal.wallet.send")).toBe(true);
    expect(hasRoleCapability("member", "branch.finance.manage")).toBe(false);
    expect(hasRoleCapability("branch_admin", "branch.finance.manage")).toBe(true);
    expect(hasRoleCapability("branch_admin", "cbo.groups.manage")).toBe(false);
    expect(hasRoleCapability("cbo_admin", "cbo.groups.manage")).toBe(true);
    expect(hasRoleCapability("group_leader", "group.mgr.manage")).toBe(true);
    expect(hasRoleCapability("foundation_admin", "foundation.organization.manage")).toBe(true);
    expect(hasRoleCapability("super_admin", "foundation.organization.manage")).toBe(true);
  });

  it("coerces unknown backend roles to the safest member role", () => {
    expect(isKnownUserRole("branch_admin")).toBe(true);
    expect(isKnownUserRole("unknown_role")).toBe(false);
    expect(coerceUserRole("unknown_role")).toBe("member");
    expect(coerceUserRole("foundation_admin")).toBe("foundation_admin");
  });
});
