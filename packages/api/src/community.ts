import type {
  OpenApiOperations,
  AdminCommunityResponse,
  AdminStaffResponse,
  AdminStaffStateView,
  AdminPeopleResponse,
  AdminMembershipStateView,
  AdminApprovalsResponse,
  AdminGroupPlacementDecisionView,
  ClientCommunityResponse,
  ClientInvitationListResponse,
  ClientInvitationResponse,
  ExecutiveOffice,
  AdminExecutiveStateView,
  OrganizationKind,
} from "@undugu/contracts";
import type { createApiClient } from "./client";

type ApiClient = ReturnType<typeof createApiClient>;

export function createCommunityApi(protectedClient: ApiClient) {
  return {
    readClientCommunity(cursor?: string, limit = 50) {
      if (cursor !== undefined && !isUuid(cursor))
        throw new Error("Invalid community page cursor.");
      if (!Number.isInteger(limit) || limit < 1 || limit > 100)
        throw new Error("Invalid community page size.");
      return protectedClient.request<ClientCommunityResponse>(
        "/api/v1/client/community",
        { query: { ...(cursor ? { cursor } : {}), limit }, cache: "no-store" },
      );
    },
    readAdminCommunity(
      cursor?: string,
      limit = 50,
      search?: string,
      kind?: OrganizationKind,
    ) {
      if (cursor !== undefined && !isUuid(cursor))
        throw new Error("Invalid community page cursor.");
      if (!Number.isInteger(limit) || limit < 1 || limit > 100)
        throw new Error("Invalid community page size.");
      const query = {
        ...(cursor ? { cursor } : {}),
        limit,
        ...(search?.trim() ? { search: search.trim() } : {}),
        ...(kind ? { kind } : {}),
      };
      return protectedClient.request<AdminCommunityResponse>(
        "/api/v1/admin/community",
        { query, cache: "no-store" },
      );
    },
    readAdminStaff(organizationId: string, cursor?: string, limit = 50) {
      if (!isUuid(organizationId)) throw new Error("Invalid staff scope identifier.");
      if (cursor !== undefined && !isUuid(cursor))
        throw new Error("Invalid staff page cursor.");
      if (!Number.isInteger(limit) || limit < 1 || limit > 100)
        throw new Error("Invalid staff page size.");
      return protectedClient.request<AdminStaffResponse>(
        "/api/v1/admin/community/staff",
        {
          query: { organization_id: organizationId, ...(cursor ? { cursor } : {}), limit },
          cache: "no-store",
        },
      );
    },
    revokeAdminStaff(assignmentId: string, expectedVersion: number, idempotencyKey: string) {
      if (!isUuid(assignmentId)) throw new Error("Invalid staff assignment identifier.");
      if (!Number.isInteger(expectedVersion) || expectedVersion < 1)
        throw new Error("Invalid staff assignment revision.");
      if (!idempotencyKey.trim()) throw new Error("An idempotency key is required.");
      return protectedClient.request<AdminStaffStateView>(
        `/api/v1/admin/community/staff/${assignmentId}/revoke`,
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          body: { expected_version: expectedVersion },
        },
      );
    },
    changeAdminStaffRole(
      assignmentId: string,
      expectedVersion: number,
      organizationId: string,
      role: OpenApiOperations["/api/v1/admin/community/staff/{assignment_id}/role-change"]["post"]["requestBody"]["role"],
      idempotencyKey: string,
    ) {
      if (!isUuid(assignmentId)) throw new Error("Invalid staff assignment identifier.");
      if (!Number.isInteger(expectedVersion) || expectedVersion < 1)
        throw new Error("Invalid staff assignment revision.");
      if (!isUuid(organizationId)) throw new Error("Invalid staff destination scope identifier.");
      if (!idempotencyKey.trim()) throw new Error("An idempotency key is required.");
      return protectedClient.request<
        OpenApiOperations["/api/v1/admin/community/staff/{assignment_id}/role-change"]["post"]["responses"]["200"]
      >(`/api/v1/admin/community/staff/${assignmentId}/role-change`, {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKey },
        body: { expected_version: expectedVersion, organization_id: organizationId, role },
      });
    },
    readAdminPeople(organizationId: string, cursor?: string, limit = 50, search?: string) {
      if (!isUuid(organizationId)) throw new Error("Invalid people scope identifier.");
      if (cursor !== undefined && !isUuid(cursor))
        throw new Error("Invalid people page cursor.");
      if (!Number.isInteger(limit) || limit < 1 || limit > 100)
        throw new Error("Invalid people page size.");
      const normalizedSearch = search?.trim();
      if (normalizedSearch && normalizedSearch.length > 120)
        throw new Error("Invalid people search query.");
      return protectedClient.request<AdminPeopleResponse>(
        "/api/v1/admin/community/people",
        {
          query: {
            organization_id: organizationId,
            ...(cursor ? { cursor } : {}),
            limit,
            ...(normalizedSearch ? { search: normalizedSearch } : {}),
          },
          cache: "no-store",
        },
      );
    },
    endAdminMembership(membershipId: string, expectedVersion: number, idempotencyKey: string) {
      if (!isUuid(membershipId)) throw new Error("Invalid membership identifier.");
      if (!Number.isInteger(expectedVersion) || expectedVersion < 1)
        throw new Error("Invalid membership revision.");
      if (!idempotencyKey.trim()) throw new Error("An idempotency key is required.");
      return protectedClient.request<AdminMembershipStateView>(
        `/api/v1/admin/community/people/${membershipId}/end`,
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          body: { expected_version: expectedVersion },
        },
      );
    },
    suspendAdminMembership(membershipId: string, expectedVersion: number, idempotencyKey: string) {
      if (!isUuid(membershipId)) throw new Error("Invalid membership identifier.");
      if (!Number.isInteger(expectedVersion) || expectedVersion < 1)
        throw new Error("Invalid membership revision.");
      if (!idempotencyKey.trim()) throw new Error("An idempotency key is required.");
      return protectedClient.request<AdminMembershipStateView>(
        `/api/v1/admin/community/people/${membershipId}/suspend`,
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          body: { expected_version: expectedVersion },
        },
      );
    },
    reactivateAdminMembership(membershipId: string, expectedVersion: number, idempotencyKey: string) {
      if (!isUuid(membershipId)) throw new Error("Invalid membership identifier.");
      if (!Number.isInteger(expectedVersion) || expectedVersion < 1)
        throw new Error("Invalid membership revision.");
      if (!idempotencyKey.trim()) throw new Error("An idempotency key is required.");
      return protectedClient.request<AdminMembershipStateView>(
        `/api/v1/admin/community/people/${membershipId}/reactivate`,
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          body: { expected_version: expectedVersion },
        },
      );
    },
    createAdminGroupTransfer(
      membershipId: string,
      destinationGroupId: string,
      expectedVersion: number,
      idempotencyKey: string,
    ) {
      if (!isUuid(membershipId)) throw new Error("Invalid membership identifier.");
      if (!isUuid(destinationGroupId)) throw new Error("Invalid destination Group identifier.");
      if (!Number.isInteger(expectedVersion) || expectedVersion < 1)
        throw new Error("Invalid membership revision.");
      if (!idempotencyKey.trim()) throw new Error("An idempotency key is required.");
      return protectedClient.request<
        OpenApiOperations["/api/v1/admin/community/people/{membership_id}/group-transfers"]["post"]["responses"]["201"]
      >(`/api/v1/admin/community/people/${membershipId}/group-transfers`, {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKey },
        body: { destination_group_id: destinationGroupId, expected_version: expectedVersion },
      });
    },
    appointAdminExecutive(
      organizationId: string,
      membershipId: string,
      office: ExecutiveOffice,
      expectedVersion: number | null,
      idempotencyKey: string,
    ) {
      if (!isUuid(organizationId) || !isUuid(membershipId))
        throw new Error("Invalid executive appointment scope or membership.");
      if (expectedVersion !== null && (!Number.isInteger(expectedVersion) || expectedVersion < 1))
        throw new Error("Invalid executive appointment revision.");
      if (!idempotencyKey.trim()) throw new Error("An idempotency key is required.");
      return protectedClient.request<AdminExecutiveStateView>(
        `/api/v1/admin/community/organizations/${organizationId}/executives/${membershipId}`,
        {
          method: "PUT",
          headers: { "Idempotency-Key": idempotencyKey },
          body: { office, expected_version: expectedVersion },
        },
      );
    },
    demoteAdminExecutive(appointmentId: string, expectedVersion: number, idempotencyKey: string) {
      if (!isUuid(appointmentId)) throw new Error("Invalid executive appointment identifier.");
      if (!Number.isInteger(expectedVersion) || expectedVersion < 1)
        throw new Error("Invalid executive appointment revision.");
      if (!idempotencyKey.trim()) throw new Error("An idempotency key is required.");
      return protectedClient.request<AdminExecutiveStateView>(
        `/api/v1/admin/community/executives/${appointmentId}/demote`,
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          body: { expected_version: expectedVersion },
        },
      );
    },
    readAdminApprovals(
      organizationId: string,
      cursor?: string,
      limit = 50,
      placementCursor?: string,
    ) {
      if (!isUuid(organizationId)) throw new Error("Invalid approval scope identifier.");
      if (cursor !== undefined && !isUuid(cursor))
        throw new Error("Invalid approval page cursor.");
      if (placementCursor !== undefined && !isUuid(placementCursor))
        throw new Error("Invalid Group placement request page cursor.");
      if (!Number.isInteger(limit) || limit < 1 || limit > 100)
        throw new Error("Invalid approval page size.");
      return protectedClient.request<AdminApprovalsResponse>(
        "/api/v1/admin/community/approvals",
        {
          query: {
            organization_id: organizationId,
            ...(cursor ? { cursor } : {}),
            ...(placementCursor ? { placement_cursor: placementCursor } : {}),
            limit,
          },
          cache: "no-store",
        },
      );
    },
    decideAdminMembership(
      membershipId: string,
      decision: "approve" | "reject",
      expectedVersion: number,
      idempotencyKey: string,
    ) {
      if (!isUuid(membershipId)) throw new Error("Invalid membership identifier.");
      if (!Number.isInteger(expectedVersion) || expectedVersion < 1)
        throw new Error("Invalid membership revision.");
      if (!idempotencyKey.trim()) throw new Error("An idempotency key is required.");
      return protectedClient.request<AdminMembershipStateView>(
        `/api/v1/admin/community/approvals/${membershipId}/decision`,
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          body: { decision, expected_version: expectedVersion },
        },
      );
    },
    decideAdminGroupPlacementRequest(
      requestId: string,
      decision: "approve" | "reject",
      expectedVersion: number,
      idempotencyKey: string,
    ) {
      if (!isUuid(requestId)) throw new Error("Invalid Group placement request identifier.");
      if (!Number.isInteger(expectedVersion) || expectedVersion < 1)
        throw new Error("Invalid Group placement request revision.");
      if (!idempotencyKey.trim()) throw new Error("An idempotency key is required.");
      return protectedClient.request<AdminGroupPlacementDecisionView>(
        `/api/v1/admin/community/placement-requests/${requestId}/decision`,
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          body: { decision, expected_version: expectedVersion },
        },
      );
    },
    readAdminFactorRecoveryQueue(organizationId: string, limit = 50) {
      if (!isUuid(organizationId))
        throw new Error("Invalid recovery review scope identifier.");
      if (!Number.isInteger(limit) || limit < 1 || limit > 100)
        throw new Error("Invalid recovery review page size.");
      return protectedClient.get<
        OpenApiOperations["/api/v1/admin/factor-recovery/pending"]["get"]["responses"]["200"]
      >("/api/v1/admin/factor-recovery/pending", {
        query: { organization_id: organizationId, limit },
        cache: "no-store",
      });
    },
    readAdminFactorRecoveryEvidence(caseId: string) {
      if (!isUuid(caseId)) throw new Error("Invalid recovery case identifier.");
      return protectedClient.getBinary(
        `/api/v1/admin/factor-recovery/${caseId}/evidence`,
      );
    },
    reviewAdminFactorRecovery(
      caseId: string,
      body: OpenApiOperations["/api/v1/admin/factor-recovery/{case_id}/review"]["post"]["requestBody"],
    ) {
      if (!isUuid(caseId)) throw new Error("Invalid recovery case identifier.");
      return protectedClient.post<
        OpenApiOperations["/api/v1/admin/factor-recovery/{case_id}/review"]["post"]["responses"]["200"]
      >(`/api/v1/admin/factor-recovery/${caseId}/review`, body);
    },
    readClientInvitations(cursor?: string, limit = 50) {
      if (cursor !== undefined && !isUuid(cursor))
        throw new Error("Invalid invitation page cursor.");
      if (!Number.isInteger(limit) || limit < 1 || limit > 100)
        throw new Error("Invalid invitation page size.");
      return protectedClient.request<ClientInvitationListResponse>(
        "/api/v1/client/invitations",
        { query: { ...(cursor ? { cursor } : {}), limit }, cache: "no-store" },
      );
    },
    respondClientInvitation(
      invitationId: string,
      action: "accept" | "decline",
      expectedRevision: number,
      idempotencyKey: string,
    ) {
      if (!isUuid(invitationId)) throw new Error("Invalid invitation identifier.");
      if (!Number.isInteger(expectedRevision) || expectedRevision < 1)
        throw new Error("Invalid invitation revision.");
      if (!idempotencyKey.trim()) throw new Error("An idempotency key is required.");
      return protectedClient.request<ClientInvitationResponse>(
        `/api/v1/client/invitations/${invitationId}/respond`,
        {
          method: "POST",
          headers: { "Idempotency-Key": idempotencyKey },
          body: { action, expected_revision: expectedRevision },
        },
      );
    },
  };
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  );
}
