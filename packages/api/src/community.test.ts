import { describe, expect, it, vi } from "vitest";
import { createApiClient } from "./client";
import { createCommunityApi } from "./community";

const id = "00000000-0000-4000-8000-000000000001";

describe("FastAPI community transport", () => {
  it("lists Client invitations through the protected, paginated FastAPI route", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input));
      expect(url.pathname).toBe("/api/v1/client/invitations");
      expect(url.searchParams.get("cursor")).toBe(id);
      expect(url.searchParams.get("limit")).toBe("10");
      expect(new Headers(init?.headers).get("Authorization")).toBe(`Bearer ${"c".repeat(43)}`);
      expect(init?.cache).toBe("no-store");
      return Response.json({ invitations: [], next_cursor: null });
    });
    const client = createApiClient({
      baseUrl: "https://api.example",
      fetchImpl,
      accessTokenProvider: async () => "c".repeat(43),
    });
    await expect(createCommunityApi(client).readClientInvitations(id, 10)).resolves.toEqual({
      invitations: [],
      next_cursor: null,
    });
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it("responds with an idempotency key and expected invitation revision", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      expect(new URL(String(input)).pathname).toBe(`/api/v1/client/invitations/${id}/respond`);
      expect(init?.method).toBe("POST");
      const headers = new Headers(init?.headers);
      expect(headers.get("Authorization")).toBe(`Bearer ${"d".repeat(43)}`);
      expect(headers.get("Idempotency-Key")).toBe("invite-response-key");
      expect(JSON.parse(String(init?.body))).toEqual({ action: "accept", expected_revision: 7 });
      return Response.json({ id, state: "accepted", revision: 8, membership_state: "pending" });
    });
    const client = createApiClient({
      baseUrl: "https://api.example",
      fetchImpl,
      accessTokenProvider: async () => "d".repeat(43),
    });
    await expect(
      createCommunityApi(client).respondClientInvitation(id, "accept", 7, "invite-response-key"),
    ).resolves.toMatchObject({ state: "accepted", revision: 8 });
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it("reads Client community pages without exposing credentials in query data", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input));
      expect(url.pathname).toBe("/api/v1/client/community");
      expect(url.searchParams.get("cursor")).toBe(id);
      expect(url.searchParams.get("limit")).toBe("25");
      expect(new Headers(init?.headers).get("Authorization")).toBe(`Bearer ${"a".repeat(43)}`);
      expect(init?.cache).toBe("no-store");
      return Response.json({
        cbo: { id, kind: "cbo", name: "Mwangaza CBO", parent_id: null },
        group: null,
        membership_state: "active",
        cbo_executive_office: null,
        group_executive_office: null,
        member_directory_state: "not_in_group",
        members: [],
        next_cursor: null,
      });
    });
    const client = createApiClient({
      baseUrl: "https://api.example",
      fetchImpl,
      accessTokenProvider: async () => "a".repeat(43),
    });
    const api = createCommunityApi(client);
    await expect(api.readClientCommunity(id, 25)).resolves.toMatchObject({
      cbo: { id, name: "Mwangaza CBO" },
      member_directory_state: "not_in_group",
      members: [],
    });
    expect(() => api.readClientCommunity("not-a-uuid")).toThrow("Invalid community page cursor.");
    expect(() => api.readClientCommunity(undefined, 101)).toThrow("Invalid community page size.");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("reads Admin community through the protected Admin endpoint", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input));
      expect(url.pathname).toBe("/api/v1/admin/community");
      expect(url.searchParams.get("cursor")).toBe(id);
      expect(url.searchParams.get("limit")).toBe("10");
      expect(url.searchParams.get("search")).toBe("Mwangaza");
      expect(url.searchParams.get("kind")).toBe("cbo");
      expect(new Headers(init?.headers).get("Authorization")).toBe(`Bearer ${"b".repeat(43)}`);
      expect(init?.cache).toBe("no-store");
      return Response.json({
        role: "branch_admin",
        scope: { id, kind: "branch", name: "North Branch", parent_id: null },
        organizations: [],
        next_cursor: null,
      });
    });
    const client = createApiClient({
      baseUrl: "https://api.example",
      fetchImpl,
      accessTokenProvider: async () => "b".repeat(43),
    });
    await expect(
      createCommunityApi(client).readAdminCommunity(id, 10, "Mwangaza", "cbo"),
    ).resolves.toMatchObject({ role: "branch_admin", scope: { id, kind: "branch" } });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("reads scoped Admin staff assignments through the protected endpoint", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input));
      expect(url.pathname).toBe("/api/v1/admin/community/staff");
      expect(url.searchParams.get("organization_id")).toBe(id);
      expect(url.searchParams.get("cursor")).toBe(id);
      expect(url.searchParams.get("limit")).toBe("10");
      expect(new Headers(init?.headers).get("Authorization")).toBe(`Bearer ${"e".repeat(43)}`);
      expect(init?.cache).toBe("no-store");
      return Response.json({ organization_id: id, assignments: [], next_cursor: null });
    });
    const client = createApiClient({
      baseUrl: "https://api.example",
      fetchImpl,
      accessTokenProvider: async () => "e".repeat(43),
    });
    await expect(createCommunityApi(client).readAdminStaff(id, id, 10)).resolves.toMatchObject({
      organization_id: id,
      assignments: [],
    });
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it("revokes a staff assignment with a revision and idempotency key", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      expect(new URL(String(input)).pathname).toBe(
        `/api/v1/admin/community/staff/${id}/revoke`,
      );
      expect(init?.method).toBe("POST");
      expect(new Headers(init?.headers).get("Idempotency-Key")).toBe("staff-revoke-key");
      expect(JSON.parse(String(init?.body))).toEqual({ expected_version: 3 });
      return Response.json({
        assignment_id: id,
        user_id: id,
        organization_id: id,
        role: "group_leader",
        state: "revoked",
        version: 4,
      });
    });
    const client = createApiClient({ baseUrl: "https://api.example", fetchImpl });
    await expect(createCommunityApi(client).revokeAdminStaff(id, 3, "staff-revoke-key")).resolves.toMatchObject({
      state: "revoked",
      version: 4,
    });
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it("requests a same-CBO Group transfer with the membership revision and idempotency key", async () => {
    const destinationId = "00000000-0000-4000-8000-000000000003";
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      expect(new URL(String(input)).pathname).toBe(
        `/api/v1/admin/community/people/${id}/group-transfers`,
      );
      expect(init?.method).toBe("POST");
      expect(new Headers(init?.headers).get("Idempotency-Key")).toBe("group-transfer-key");
      expect(JSON.parse(String(init?.body))).toEqual({
        destination_group_id: destinationId,
        expected_version: 4,
      });
      return Response.json({
        request_id: "00000000-0000-4000-8000-000000000004",
        membership_id: id,
        state: "pending",
        version: 1,
        source_group_id: "00000000-0000-4000-8000-000000000005",
        destination_group_id: destinationId,
      }, { status: 201 });
    });
    const client = createApiClient({ baseUrl: "https://api.example", fetchImpl });
    await expect(
      createCommunityApi(client).createAdminGroupTransfer(id, destinationId, 4, "group-transfer-key"),
    ).resolves.toMatchObject({ state: "pending", destination_group_id: destinationId });
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it("validates Group transfer inputs before transport", () => {
    const fetchImpl = vi.fn<typeof fetch>();
    const community = createCommunityApi(createApiClient({ baseUrl: "https://api.example", fetchImpl }));
    expect(() => community.createAdminGroupTransfer("bad", id, 1, "transfer-key"))
      .toThrow("Invalid membership identifier.");
    expect(() => community.createAdminGroupTransfer(id, "bad", 1, "transfer-key"))
      .toThrow("Invalid destination Group identifier.");
    expect(() => community.createAdminGroupTransfer(id, id, 0, "transfer-key"))
      .toThrow("Invalid membership revision.");
    expect(() => community.createAdminGroupTransfer(id, id, 1, " "))
      .toThrow("An idempotency key is required.");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("changes a staff assignment workspace and role with revision and idempotency", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      expect(new URL(String(input)).pathname).toBe(
        `/api/v1/admin/community/staff/${id}/role-change`,
      );
      expect(init?.method).toBe("POST");
      expect(new Headers(init?.headers).get("Idempotency-Key")).toBe("staff-role-change-key");
      expect(JSON.parse(String(init?.body))).toEqual({
        expected_version: 3,
        organization_id: "00000000-0000-4000-8000-000000000002",
        role: "group_leader",
      });
      return Response.json({
        assignment_id: id,
        user_id: id,
        organization_id: "00000000-0000-4000-8000-000000000002",
        role: "group_leader",
        state: "active",
        version: 4,
      });
    });
    const client = createApiClient({ baseUrl: "https://api.example", fetchImpl });
    await expect(
      createCommunityApi(client).changeAdminStaffRole(
        id,
        3,
        "00000000-0000-4000-8000-000000000002",
        "group_leader",
        "staff-role-change-key",
      ),
    ).resolves.toMatchObject({ role: "group_leader", version: 4 });
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it("validates role-change assignment, scope, and idempotency inputs before transport", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    const client = createApiClient({ baseUrl: "https://api.example", fetchImpl });
    const community = createCommunityApi(client);
    expect(() => community.changeAdminStaffRole("bad", 1, id, "group_leader", "role-change-key"))
      .toThrow("Invalid staff assignment identifier.");
    expect(() => community.changeAdminStaffRole(id, 0, id, "group_leader", "role-change-key"))
      .toThrow("Invalid staff assignment revision.");
    expect(() => community.changeAdminStaffRole(id, 1, "bad", "group_leader", "role-change-key"))
      .toThrow("Invalid staff destination scope identifier.");
    expect(() => community.changeAdminStaffRole(id, 1, id, "group_leader", " "))
      .toThrow("An idempotency key is required.");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("reads scoped Admin membership pages without returning member contact data", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input));
      expect(url.pathname).toBe("/api/v1/admin/community/people");
      expect(url.searchParams.get("organization_id")).toBe(id);
      expect(url.searchParams.get("cursor")).toBe(id);
      expect(url.searchParams.get("limit")).toBe("20");
      expect(url.searchParams.get("search")).toBe("Nia Member");
      expect(new Headers(init?.headers).get("Authorization")).toBe(`Bearer ${"f".repeat(43)}`);
      expect(init?.cache).toBe("no-store");
      return Response.json({ organization_id: id, memberships: [], next_cursor: null });
    });
    const client = createApiClient({
      baseUrl: "https://api.example",
      fetchImpl,
      accessTokenProvider: async () => "f".repeat(43),
    });
    const communityApi = createCommunityApi(client);
    await expect(communityApi.readAdminPeople(id, id, 20, " Nia Member ")).resolves.toEqual({
      organization_id: id,
      memberships: [],
      next_cursor: null,
    });
    expect(() => communityApi.readAdminPeople(id, undefined, 20, "x".repeat(121))).toThrow(
      "Invalid people search query.",
    );
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it("ends a membership with an idempotency key and expected version", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      expect(new URL(String(input)).pathname).toBe(`/api/v1/admin/community/people/${id}/end`);
      expect(init?.method).toBe("POST");
      const headers = new Headers(init?.headers);
      expect(headers.get("Authorization")).toBe(`Bearer ${"g".repeat(43)}`);
      expect(headers.get("Idempotency-Key")).toBe("membership-end-key");
      expect(JSON.parse(String(init?.body))).toEqual({ expected_version: 3 });
      return Response.json({ membership_id: id, state: "revoked", version: 4 });
    });
    const client = createApiClient({
      baseUrl: "https://api.example",
      fetchImpl,
      accessTokenProvider: async () => "g".repeat(43),
    });
    await expect(
      createCommunityApi(client).endAdminMembership(id, 3, "membership-end-key"),
    ).resolves.toMatchObject({ state: "revoked", version: 4 });
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it("suspends and reactivates a membership through versioned Admin commands", async () => {
    const paths: string[] = [];
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      const path = new URL(String(input)).pathname;
      paths.push(path);
      expect(init?.method).toBe("POST");
      const headers = new Headers(init?.headers);
      expect(headers.get("Idempotency-Key")).toMatch(/^membership-(suspend|reactivate)-key$/);
      const isSuspend = path.endsWith("/suspend");
      expect(path).toBe(
        `/api/v1/admin/community/people/${id}/${isSuspend ? "suspend" : "reactivate"}`,
      );
      expect(JSON.parse(String(init?.body))).toEqual({ expected_version: isSuspend ? 3 : 4 });
      return Response.json({
        membership_id: id,
        state: isSuspend ? "suspended" : "active",
        version: isSuspend ? 4 : 5,
      });
    });
    const client = createApiClient({
      baseUrl: "https://api.example",
      fetchImpl,
      accessTokenProvider: async () => "m".repeat(43),
    });
    const api = createCommunityApi(client);
    await expect(
      api.suspendAdminMembership(id, 3, "membership-suspend-key"),
    ).resolves.toMatchObject({ state: "suspended", version: 4 });
    await expect(
      api.reactivateAdminMembership(id, 4, "membership-reactivate-key"),
    ).resolves.toMatchObject({ state: "active", version: 5 });
    expect(paths).toEqual([
      `/api/v1/admin/community/people/${id}/suspend`,
      `/api/v1/admin/community/people/${id}/reactivate`,
    ]);
  });

  it("assigns and demotes a scoped executive appointment with revisions", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      const path = new URL(String(input)).pathname;
      const headers = new Headers(init?.headers);
      expect(headers.get("Authorization")).toBe(`Bearer ${"e".repeat(43)}`);
      expect(headers.get("Idempotency-Key")).toBe("executive-appointment-key");
      if (path === `/api/v1/admin/community/organizations/${id}/executives/${id}`) {
        expect(init?.method).toBe("PUT");
        expect(JSON.parse(String(init?.body))).toEqual({
          office: "chairperson",
          expected_version: null,
        });
        return Response.json({
          appointment_id: id,
          membership_id: id,
          organization_id: id,
          office: "chairperson",
          state: "active",
          version: 1,
        });
      }
      expect(path).toBe(`/api/v1/admin/community/executives/${id}/demote`);
      expect(init?.method).toBe("POST");
      expect(JSON.parse(String(init?.body))).toEqual({ expected_version: 1 });
      return Response.json({
        appointment_id: id,
        membership_id: id,
        organization_id: id,
        office: "chairperson",
        state: "revoked",
        version: 2,
      });
    });
    const client = createApiClient({
      baseUrl: "https://api.example",
      fetchImpl,
      accessTokenProvider: async () => "e".repeat(43),
    });
    const api = createCommunityApi(client);
    await expect(
      api.appointAdminExecutive(id, id, "chairperson", null, "executive-appointment-key"),
    ).resolves.toMatchObject({ office: "chairperson", state: "active" });
    await expect(
      api.demoteAdminExecutive(id, 1, "executive-appointment-key"),
    ).resolves.toMatchObject({ state: "revoked", version: 2 });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("reviews a Group placement request through its distinct audited route", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      expect(new URL(String(input)).pathname).toBe(
        `/api/v1/admin/community/placement-requests/${id}/decision`,
      );
      expect(init?.method).toBe("POST");
      const headers = new Headers(init?.headers);
      expect(headers.get("Authorization")).toBe(`Bearer ${"h".repeat(43)}`);
      expect(headers.get("Idempotency-Key")).toBe("placement-review-key");
      expect(JSON.parse(String(init?.body))).toEqual({
        decision: "approve",
        expected_version: 2,
      });
      return Response.json({
        request_id: id,
        request_state: "approved",
        membership_id: id,
        membership_state: "active",
        version: 3,
      });
    });
    const client = createApiClient({
      baseUrl: "https://api.example",
      fetchImpl,
      accessTokenProvider: async () => "h".repeat(43),
    });
    await expect(
      createCommunityApi(client).decideAdminGroupPlacementRequest(
        id,
        "approve",
        2,
        "placement-review-key",
      ),
    ).resolves.toMatchObject({ request_state: "approved", version: 3 });
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it("pages membership approvals and Group placement requests independently", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (input) => {
      const url = new URL(String(input));
      expect(url.pathname).toBe("/api/v1/admin/community/approvals");
      expect(url.searchParams.get("organization_id")).toBe(id);
      expect(url.searchParams.get("cursor")).toBe(id);
      expect(url.searchParams.get("placement_cursor")).toBe("00000000-0000-4000-8000-000000000002");
      expect(url.searchParams.get("limit")).toBe("25");
      return Response.json({
        organization_id: id,
        memberships: [],
        next_cursor: null,
        placement_requests: [],
        next_placement_request_cursor: null,
      });
    });
    const client = createApiClient({
      baseUrl: "https://api.example",
      fetchImpl,
      accessTokenProvider: async () => "i".repeat(43),
    });
    await expect(
      createCommunityApi(client).readAdminApprovals(
        id,
        id,
        25,
        "00000000-0000-4000-8000-000000000002",
      ),
    ).resolves.toMatchObject({ organization_id: id, memberships: [], placement_requests: [] });
    expect(fetchImpl).toHaveBeenCalledOnce();
  });
});
