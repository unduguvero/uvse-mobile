import { describe, expect, it } from "vitest";
import { getAdminPeoplePlacementNames } from "./community-membership-display";

describe("Admin People membership placement names", () => {
  it("shows the canonical CBO and effective Group names for a grouped member", () => {
    expect(getAdminPeoplePlacementNames({
      cbo_name: "Central CBO",
      group_id: "group-1",
      organization_name: "Central Group",
    })).toEqual({
      cboName: "Central CBO",
      groupName: "Central Group",
    });
  });

  it("shows the CBO name and the explicit no-Group placement for a direct member", () => {
    expect(getAdminPeoplePlacementNames({
      cbo_name: "Central CBO",
      group_id: null,
      organization_name: "Central CBO",
    })).toEqual({
      cboName: "Central CBO",
      groupName: "No Group placement",
    });
  });

  it("uses the effective CBO name in an older direct-membership response", () => {
    expect(getAdminPeoplePlacementNames({
      group_id: null,
      organization_name: "Legacy CBO name",
    })).toEqual({
      cboName: "Legacy CBO name",
      groupName: "No Group placement",
    });
  });

  it("keeps an older grouped response's Group name and reports the missing CBO name", () => {
    expect(getAdminPeoplePlacementNames({
      group_id: "group-1",
      organization_name: "Legacy Group name",
    })).toEqual({
      cboName: "CBO name unavailable",
      groupName: "Legacy Group name",
    });
  });

  it("does not render blank names from malformed response values", () => {
    expect(getAdminPeoplePlacementNames({
      cbo_name: "  ",
      group_id: "group-1",
      organization_name: " ",
    })).toEqual({
      cboName: "CBO name unavailable",
      groupName: "Group name unavailable",
    });
  });
});
