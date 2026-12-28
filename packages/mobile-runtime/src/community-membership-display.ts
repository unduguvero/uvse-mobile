export type AdminPeoplePlacementNamesInput = {
  cbo_name?: unknown;
  group_id: string | null;
  organization_name: string;
};

export type AdminPeoplePlacementNames = {
  cboName: string;
  groupName: string;
};

function nonEmptyName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = value.trim();
  return name.length > 0 ? name : null;
}

export function getAdminPeoplePlacementNames(
  membership: AdminPeoplePlacementNamesInput,
): AdminPeoplePlacementNames {
  const effectiveOrganizationName = nonEmptyName(membership.organization_name);
  const canonicalCboName = nonEmptyName(membership.cbo_name);
  const hasGroupPlacement = membership.group_id !== null;

  return {
    // Older no-Group responses used organization_name for the CBO itself.
    // For a Group placement that field names the Group, so it cannot identify
    // the member's parent CBO when cbo_name is absent.
    cboName: canonicalCboName ?? (
      hasGroupPlacement
        ? "CBO name unavailable"
        : effectiveOrganizationName ?? "CBO name unavailable"
    ),
    groupName: hasGroupPlacement
      ? effectiveOrganizationName ?? "Group name unavailable"
      : "No Group placement",
  };
}
