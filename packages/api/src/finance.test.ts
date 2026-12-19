import { describe, expect, it, vi } from "vitest";
import { createApiClient } from "./client";
import { createFinanceApi } from "./finance";

const id = "00000000-0000-4000-8000-000000000001";

it("rejects malformed recipient lookup results before finance can use them", async () => {
  const api = createFinanceApi(
    createApiClient({
      baseUrl: "https://api.example",
      fetchImpl: async () => Response.json({ items: [{ display_name: "Unknown" }] }),
      accessTokenProvider: async () => "a".repeat(43),
    }),
  );

  await expect(
    api.lookupFinanceRecipients("client", id, "member@example.test"),
  ).rejects.toMatchObject({ code: "response_invalid" });
});

describe("FastAPI finance overview transport", () => {
  it("reads paged Client and Admin merry-go-round cycle statements", async () => {
    const programId = "00000000-0000-4000-8000-000000000020";
    const paths: URL[] = [];
    const page = {
      program_id: programId,
      items: [],
      has_more: true,
      next_before_cycle_number: 2,
    };
    const fetchImpl = vi.fn<typeof fetch>(async (input) => {
      const url = new URL(String(input));
      paths.push(url);
      return Response.json(page);
    });
    const api = createFinanceApi(createApiClient({
      baseUrl: "https://api.example",
      fetchImpl,
      accessTokenProvider: async () => "a".repeat(43),
    }));

    await expect(api.readClientMerryGoRoundHistory(programId, 2, 1)).resolves.toEqual(page);
    await expect(api.readAdminMerryGoRoundHistory(programId, 2, 1)).resolves.toEqual(page);
    expect(paths.map((url) => url.pathname)).toEqual([
      `/api/v1/client/grow/merry-go-rounds/${programId}/cycles`,
      `/api/v1/admin/grow/merry-go-rounds/${programId}/cycles`,
    ]);
    expect(paths.map((url) => url.searchParams.get("before_cycle_number"))).toEqual(["2", "2"]);
    expect(paths.map((url) => url.searchParams.get("limit"))).toEqual(["1", "1"]);
  });

  it("reads paged Client and Admin contribution cycle statements", async () => {
    const programId = "00000000-0000-4000-8000-000000000020";
    const paths: URL[] = [];
    const page = {
      program_id: programId,
      items: [],
      has_more: true,
      next_before_cycle_number: 3,
    };
    const fetchImpl = vi.fn<typeof fetch>(async (input) => {
      const url = new URL(String(input));
      paths.push(url);
      return Response.json(page);
    });
    const api = createFinanceApi(createApiClient({
      baseUrl: "https://api.example",
      fetchImpl,
      accessTokenProvider: async () => "a".repeat(43),
    }));

    await expect(api.readClientGrowContributionHistory(programId, 3, 1)).resolves.toEqual(page);
    await expect(api.readAdminGrowContributionHistory(programId, 3, 1)).resolves.toEqual(page);
    await expect(
      api.readAdminGrowContributionCycleParticipants(
        programId,
        2,
        "00000000-0000-4000-8000-000000000021",
        1,
      ),
    ).resolves.toEqual(page);
    expect(paths.map((url) => url.pathname)).toEqual([
      `/api/v1/client/grow/contribution-programs/${programId}/cycles`,
      `/api/v1/admin/grow/contribution-programs/${programId}/cycles`,
      `/api/v1/admin/grow/contribution-programs/${programId}/cycles/2/participants`,
    ]);
    expect(paths.map((url) => url.search)).toEqual([
      "?limit=1&before_cycle_number=3",
      "?limit=1&before_cycle_number=3",
      "?limit=1&before_participation_id=00000000-0000-4000-8000-000000000021",
    ]);
    expect(() => api.readClientGrowContributionHistory(programId, 0)).toThrow(
      "Invalid contribution history page.",
    );
    expect(() =>
      api.readAdminGrowContributionCycleParticipants(programId, 2, "invalid"),
    ).toThrow("Invalid contribution participant page.");
  });

  it("reads paged Client and Admin contribution payment histories", async () => {
    const programId = "00000000-0000-4000-8000-000000000020";
    const paymentId = "00000000-0000-4000-8000-000000000021";
    const paths: URL[] = [];
    const page = {
      program_id: programId,
      items: [{
        payment_id: paymentId,
        cycle_number: 2,
        amount_minor: "300",
        refunded_minor: "100",
        net_paid_minor: "200",
        created_at: "2026-11-21T12:30:00Z",
      }],
      has_more: true,
      next_before_payment_id: paymentId,
    };
    const fetchImpl = vi.fn<typeof fetch>(async (input) => {
      paths.push(new URL(String(input)));
      return Response.json(page);
    });
    const api = createFinanceApi(createApiClient({
      baseUrl: "https://api.example",
      fetchImpl,
      accessTokenProvider: async () => "a".repeat(43),
    }));

    await expect(api.readClientGrowContributionPayments(programId, paymentId, 1)).resolves.toEqual(page);
    await expect(api.readAdminGrowContributionPayments(programId, paymentId, 1)).resolves.toEqual(page);
    expect(paths.map((url) => url.pathname)).toEqual([
      `/api/v1/client/grow/contribution-programs/${programId}/payments`,
      `/api/v1/admin/grow/contribution-programs/${programId}/payments`,
    ]);
    expect(paths.map((url) => url.search)).toEqual([
      `?limit=1&before_payment_id=${paymentId}`,
      `?limit=1&before_payment_id=${paymentId}`,
    ]);
    expect(() => api.readClientGrowContributionPayments(programId, "invalid")).toThrow(
      "Invalid contribution payment page.",
    );
    expect(() => api.readAdminGrowContributionPayments(programId, undefined, 51)).toThrow(
      "Invalid contribution payment page.",
    );
  });

  it("reads paged obligation contribution payment histories by audience", async () => {
    const obligationId = "00000000-0000-4000-8000-000000000120";
    const paymentId = "00000000-0000-4000-8000-000000000121";
    const paths: URL[] = [];
    const page = {
      items: [{
        payment_id: paymentId,
        amount_minor: "500",
        created_at: "2026-11-21T12:30:00Z",
      }],
      has_more: true,
      next_before_payment_id: paymentId,
    };
    const adminPage = {
      ...page,
      items: [{ ...page.items[0], payer_display_name: "Athena Member" }],
    };
    const fetchImpl = vi.fn<typeof fetch>(async (input) => {
      const url = new URL(String(input));
      paths.push(url);
      return Response.json(url.pathname.startsWith("/api/v1/admin/") ? adminPage : page);
    });
    const api = createFinanceApi(createApiClient({
      baseUrl: "https://api.example",
      fetchImpl,
      accessTokenProvider: async () => "a".repeat(43),
    }));

    await expect(
      api.readClientContributionObligationPayments(obligationId, paymentId, 1),
    ).resolves.toEqual(page);
    await expect(
      api.readAdminContributionObligationPayments(obligationId, paymentId, 1),
    ).resolves.toEqual(adminPage);
    expect(paths.map((url) => url.pathname)).toEqual([
      `/api/v1/client/finance/contributions/${obligationId}/payments`,
      `/api/v1/admin/finance/contributions/${obligationId}/payments`,
    ]);
    expect(paths.map((url) => url.search)).toEqual([
      `?limit=1&before_payment_id=${paymentId}`,
      `?limit=1&before_payment_id=${paymentId}`,
    ]);
    expect(() => api.readClientContributionObligationPayments(obligationId, "invalid")).toThrow(
      "Invalid contribution obligation payment page.",
    );
    expect(() => api.readAdminContributionObligationPayments(obligationId, undefined, 101)).toThrow(
      "Invalid contribution obligation payment page.",
    );
  });

  it("uses scoped merry-go-round status, approval and lifecycle contracts", async () => {
    const programId = "00000000-0000-4000-8000-000000000020";
    const memberA = "00000000-0000-4000-8000-000000000021";
    const memberB = "00000000-0000-4000-8000-000000000022";
    const paths: string[] = [];
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input));
      paths.push(url.pathname);
      const headers = new Headers(init?.headers);
      expect(init?.cache).toBe("no-store");
      if (url.pathname.endsWith(`/client/grow/merry-go-rounds/${programId}`))
        return Response.json({ program_id: programId, title: "Group rotation", recurrence: "monthly", program_state: "active", program_version: 3 });
      if (url.pathname.endsWith(`/admin/grow/merry-go-rounds/${programId}`))
        return Response.json({ program_id: programId, title: "Group rotation", recurrence: "monthly", program_state: "proposed", program_version: 2, participants: [] });
      if (url.pathname.endsWith(`/admin/grow/merry-go-rounds/${programId}/approve`)) {
        expect(headers.get("Idempotency-Key")).toBe("mgr-approval-request-key");
        expect(JSON.parse(String(init?.body))).toEqual({
          expected_program_version: 2,
          participant_membership_ids: [memberA, memberB],
          per_member_minor: "5000",
        });
        return Response.json({ program_id: programId, cycle_id: memberA, round_id: memberB, round_number: 1, recipient_membership_id: memberA, per_member_minor: "5000", cycle_target_minor: "10000", due_at: "2026-12-31T20:59:59Z", state: "active", scope_organization_id: memberB, participant_membership_ids: [memberA, memberB] });
      }
      if (url.pathname.endsWith(`/admin/grow/merry-go-rounds/${programId}/restart`) || url.pathname.endsWith(`/admin/grow/merry-go-rounds/${programId}/stop`)) {
        expect(headers.get("Idempotency-Key")).toMatch(/^mgr-state-request-key/);
        expect(JSON.parse(String(init?.body))).toEqual({ expected_program_version: 3 });
        return Response.json({ program_id: programId, state: url.pathname.endsWith("/restart") ? "active" : "stopped", version: 4 });
      }
      throw new Error(`Unexpected request: ${url.pathname}`);
    });
    const api = createFinanceApi(createApiClient({
      baseUrl: "https://api.example",
      fetchImpl,
      accessTokenProvider: async () => "a".repeat(43),
    }));
    await expect(api.readClientMerryGoRound(programId)).resolves.toMatchObject({ program_state: "active" });
    await expect(api.readAdminMerryGoRound(programId)).resolves.toMatchObject({ program_state: "proposed" });
    await expect(api.approveAdminMerryGoRound(programId, {
      expected_program_version: 2,
      participant_membership_ids: [memberA, memberB],
      per_member_minor: "5000",
    }, "mgr-approval-request-key")).resolves.toMatchObject({ round_number: 1 });
    await expect(api.restartAdminMerryGoRound(programId, { expected_program_version: 3 }, "mgr-state-request-key1")).resolves.toMatchObject({ state: "active" });
    await expect(api.stopAdminMerryGoRound(programId, { expected_program_version: 3 }, "mgr-state-request-key2")).resolves.toMatchObject({ state: "stopped" });
    expect(paths).toEqual([
      `/api/v1/client/grow/merry-go-rounds/${programId}`,
      `/api/v1/admin/grow/merry-go-rounds/${programId}`,
      `/api/v1/admin/grow/merry-go-rounds/${programId}/approve`,
      `/api/v1/admin/grow/merry-go-rounds/${programId}/restart`,
      `/api/v1/admin/grow/merry-go-rounds/${programId}/stop`,
    ]);
  });

  it("uses the Grow participation invitation and assignment contracts", async () => {
    const programId = "00000000-0000-4000-8000-000000000020";
    const inviteeId = "00000000-0000-4000-8000-000000000021";
    const participationId = "00000000-0000-4000-8000-000000000022";
    const participation = {
      program_id: programId,
      participation_id: participationId,
      membership_id: inviteeId,
      title: "School fees",
      state: "accepted",
      assigned_minor: null,
      program_version: 3,
      participation_version: 2,
    };
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input));
      const headers = new Headers(init?.headers);
      expect(init?.cache).toBe("no-store");
      if (url.pathname === "/api/v1/client/grow/contribution-invitations")
        return Response.json({ items: [participation] });
      if (url.pathname.endsWith("/participation/request"))
        return Response.json({ ...participation, state: "requested" }, { status: 201 });
      if (url.pathname.endsWith("/participation/suggestions")) {
        expect(headers.get("Idempotency-Key")).toBe("grow-suggestion-request-key");
        expect(JSON.parse(String(init?.body))).toEqual({ membership_id: inviteeId });
        return Response.json({ ...participation, state: "suggested" }, { status: 201 });
      }
      if (url.pathname.endsWith("/participation/respond")) {
        expect(JSON.parse(String(init?.body))).toEqual({ decision: "accept" });
        return Response.json({ ...participation, state: "accepted" });
      }
      if (url.pathname === `/api/v1/admin/grow/contribution-programs/${programId}/participants`)
        return Response.json({ items: [participation] });
      if (url.pathname.endsWith(`/participants/${inviteeId}/invite`))
        return Response.json({ ...participation, state: "invited" }, { status: 201 });
      if (url.pathname.endsWith(`/participants/${inviteeId}/approve`)) {
        expect(JSON.parse(String(init?.body))).toEqual({
          assigned_minor: "5000",
          expected_program_version: 3,
        });
        return Response.json({ ...participation, state: "approved", assigned_minor: "5000" });
      }
      throw new Error(`Unexpected request: ${url.pathname}`);
    });
    const api = createFinanceApi(
      createApiClient({
        baseUrl: "https://api.example",
        fetchImpl,
        accessTokenProvider: async () => "a".repeat(43),
      }),
    );
    await expect(api.readClientGrowInvitations()).resolves.toMatchObject({ items: [{ state: "accepted" }] });
    await expect(api.requestClientGrowParticipation(programId, "grow-participation-key")).resolves.toMatchObject({ state: "requested" });
    await expect(api.suggestClientGrowParticipant(programId, { membership_id: inviteeId }, "grow-suggestion-request-key")).resolves.toMatchObject({ state: "suggested" });
    await expect(api.respondClientGrowInvitation(programId, { decision: "accept" }, "grow-invitation-answer-key")).resolves.toMatchObject({ state: "accepted" });
    await expect(api.readAdminGrowParticipants(programId)).resolves.toMatchObject({ items: [{ membership_id: inviteeId }] });
    await expect(api.inviteAdminGrowParticipant(programId, inviteeId, "grow-admin-invite-key")).resolves.toMatchObject({ state: "invited" });
    await expect(api.approveAdminGrowParticipant(programId, inviteeId, { assigned_minor: "5000", expected_program_version: 3 }, "grow-assignment-key")).resolves.toMatchObject({ state: "approved" });
    expect(fetchImpl).toHaveBeenCalledTimes(7);
  });

  it("uses scoped organization invitation, response, and idempotency contracts", async () => {
    const programId = "00000000-0000-4000-8000-000000000020";
    const groupId = "00000000-0000-4000-8000-000000000021";
    const participationId = "00000000-0000-4000-8000-000000000022";
    const paths: string[] = [];
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input));
      paths.push(url.pathname);
      expect(init?.cache).toBe("no-store");
      if (url.pathname === "/api/v1/admin/grow/contribution-organization-invitations") {
        expect(url.searchParams.get("organization_id")).toBe(groupId);
        return Response.json({ items: [{ program_id: programId, participation_id: participationId, target_organization_id: groupId, title: "Ithaca project", state: "invited", program_version: 2, participation_version: 1 }] });
      }
      const headers = new Headers(init?.headers);
      if (url.pathname.endsWith(`/organizations/${groupId}/invite`)) {
        expect(headers.get("Idempotency-Key")).toBe("org-grow-invite-request-key");
        return Response.json({ program_id: programId, participation_id: participationId, target_organization_id: groupId, title: "Ithaca project", state: "invited", program_version: 2, participation_version: 1 }, { status: 201 });
      }
      if (url.pathname.endsWith(`/contribution-organization-invitations/${participationId}/respond`)) {
        expect(headers.get("Idempotency-Key")).toBe("org-grow-response-key");
        expect(JSON.parse(String(init?.body))).toEqual({ decision: "accept" });
        return Response.json({ program_id: programId, participation_id: participationId, target_organization_id: groupId, title: "Ithaca project", state: "accepted", program_version: 2, participation_version: 2 });
      }
      throw new Error(`Unexpected request: ${url.pathname}`);
    });
    const api = createFinanceApi(createApiClient({
      baseUrl: "https://api.example",
      fetchImpl,
      accessTokenProvider: async () => "a".repeat(43),
    }));
    await expect(api.readAdminGrowOrganizationInvitations(groupId)).resolves.toMatchObject({ items: [{ target_organization_id: groupId }] });
    await expect(api.inviteAdminGrowOrganization(programId, groupId, "org-grow-invite-request-key")).resolves.toMatchObject({ state: "invited" });
    await expect(api.respondAdminGrowOrganizationInvitation(participationId, { decision: "accept" }, "org-grow-response-key")).resolves.toMatchObject({ state: "accepted" });
    expect(paths).toEqual([
      "/api/v1/admin/grow/contribution-organization-invitations",
      `/api/v1/admin/grow/contribution-programs/${programId}/organizations/${groupId}/invite`,
      `/api/v1/admin/grow/contribution-organization-invitations/${participationId}/respond`,
    ]);
  });

  it("uses Grow contribution program routes with scoped queries and idempotency keys", async () => {
    const programId = "00000000-0000-4000-8000-000000000020";
    const cycleId = "00000000-0000-4000-8000-000000000021";
    const participationId = "00000000-0000-4000-8000-000000000022";
    const organizationId = "00000000-0000-4000-8000-000000000023";
    const extensionId = "00000000-0000-4000-8000-000000000025";
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input));
      const headers = new Headers(init?.headers);
      expect(init?.cache).toBe("no-store");
      if (url.pathname === "/api/v1/client/grow/contribution-programs" && init?.method === "POST") {
        expect(headers.get("Idempotency-Key")).toBe("grow-proposal-request-key");
        expect(JSON.parse(String(init.body))).toMatchObject({ scope_organization_id: organizationId, title: "School fees", target_minor: "10000" });
        return Response.json({ program_id: programId, scope_organization_id: organizationId, program_type: "personal_goal", funding_mode: "fixed_total", title: "School fees", target_minor: "10000", collected_minor: "0", due_at: "2026-12-31T20:59:59Z", state: "proposed", version: 1 }, { status: 201 });
      }
      if (url.pathname === "/api/v1/client/grow/contribution-programs")
        return Response.json({ items: [] });
      if (url.pathname === "/api/v1/admin/grow/contribution-programs") {
        expect(url.searchParams.get("organization_id")).toBe(organizationId);
        return Response.json({ items: [] });
      }
      if (url.pathname === `/api/v1/admin/grow/contribution-programs/${programId}/approve`) {
        expect(headers.get("Idempotency-Key")).toBe("grow-approval-request-key");
        return Response.json({ program_id: programId, scope_organization_id: organizationId, program_type: "personal_goal", funding_mode: "fixed_total", title: "School fees", target_minor: "10000", collected_minor: "0", due_at: "2026-12-31T20:59:59Z", state: "active", version: 2, cycle_id: cycleId });
      }
      if (url.pathname === `/api/v1/admin/grow/contribution-programs/${programId}/decline`) {
        expect(headers.get("Idempotency-Key")).toBe("grow-decline-request-key");
        expect(JSON.parse(String(init?.body))).toEqual({
          expected_version: 1,
          reason: "Please revise the goal budget before resubmitting.",
        });
        return Response.json({
          program_id: programId,
          scope_organization_id: organizationId,
          program_type: "personal_goal",
          funding_mode: "fixed_total",
          title: "School fees",
          target_minor: "10000",
          collected_minor: "0",
          due_at: "2026-12-31T20:59:59Z",
          state: "declined",
          version: 2,
          decline_reason: "Please revise the goal budget before resubmitting.",
        });
      }
      if (url.pathname === "/api/v1/admin/grow/contribution-releases") {
        expect(url.searchParams.get("organization_id")).toBe(organizationId);
        return Response.json({ organization_id: organizationId, approval_side: "owner_admin", items: [] });
      }
      if (url.pathname === "/api/v1/admin/grow/branch-escrow-cycles") {
        expect(url.searchParams.get("organization_id")).toBe(organizationId);
        expect(url.searchParams.get("before_cycle_id")).toBe(cycleId);
        expect(url.searchParams.get("limit")).toBe("20");
        return Response.json({
          organization_id: organizationId,
          items: [],
          has_more: true,
          next_before_cycle_id: cycleId,
        });
      }
      if (url.pathname === `/api/v1/admin/grow/contribution-cycles/${cycleId}/reconcile`) {
        expect(url.searchParams.get("organization_id")).toBe(organizationId);
        expect(headers.get("Idempotency-Key")).toBe("grow-reconcile-request-key");
        return Response.json({ cycle_id: cycleId, program_id: programId, title: "School fees", currency: "KES", cycle_state: "active", collected_minor: "0", ledger_balance_minor: "0", status: "balanced", checked_at: "2026-11-15T20:00:00Z" });
      }
      if (url.pathname === `/api/v1/admin/grow/contribution-cycles/${cycleId}/schedule`) {
        expect(headers.get("Idempotency-Key")).toBe("grow-cycle-schedule-key");
        expect(JSON.parse(String(init?.body))).toEqual({});
        return Response.json({ cycle_id: cycleId, state: "scheduled", collected_minor: "0", target_minor: "10000" });
      }
      if (url.pathname === `/api/v1/client/grow/contribution-cycles/${cycleId}/opt-out`) {
        expect(headers.get("Idempotency-Key")).toBe("grow-cycle-opt-out-key");
        return Response.json({ cycle_id: cycleId, state: "cancelled", collected_minor: "0", target_minor: "1" });
      }
      if (url.pathname === `/api/v1/admin/grow/contribution-cycles/${cycleId}/refunds`) {
        expect(headers.get("Idempotency-Key")).toBe("grow-refund-request-key");
        return Response.json([]);
      }
      if (url.pathname === "/api/v1/admin/grow/contribution-refunds/00000000-0000-4000-8000-000000000024/approve/owner_admin") {
        expect(headers.get("Idempotency-Key")).toBe("grow-refund-approve-key");
        return Response.json({ record_id: "00000000-0000-4000-8000-000000000024", state: "approved" });
      }
      if (url.pathname === `/api/v1/client/grow/contribution-cycles/${cycleId}/payments`) {
        expect(headers.get("Idempotency-Key")).toBe("grow-payment-request-key");
        expect(JSON.parse(String(init?.body))).toEqual({ participation_id: participationId, amount_minor: "500" });
        return Response.json({ cycle_id: cycleId, state: "active", collected_minor: "500", target_minor: "10000" }, { status: 201 });
      }
      if (url.pathname === `/api/v1/client/grow/contribution-cycles/${cycleId}/extensions`) {
        expect(headers.get("Idempotency-Key")).toBe("grow-extension-request-key");
        expect(JSON.parse(String(init?.body))).toEqual({
          requested_due_at: "2027-01-14T20:59:59Z",
          reason: "The payment date changed.",
        });
        return Response.json({ extension_id: extensionId, cycle_id: cycleId, state: "pending" }, { status: 201 });
      }
      if (url.pathname === `/api/v1/admin/grow/contribution-extensions/${extensionId}/decision`) {
        expect(headers.get("Idempotency-Key")).toBe("grow-extension-decision-key");
        expect(JSON.parse(String(init?.body))).toEqual({ decision: "approve" });
        return Response.json({ extension_id: extensionId, cycle_id: cycleId, state: "approved" });
      }
      throw new Error(`Unexpected request: ${url.pathname}`);
    });
    const client = createApiClient({ baseUrl: "https://api.example", fetchImpl, accessTokenProvider: async () => "a".repeat(43) });
    const api = createFinanceApi(client);
    await expect(api.readClientGrowPrograms()).resolves.toEqual({ items: [] });
    await expect(api.createClientGrowProgram({ scope_organization_id: organizationId, program_type: "personal_goal", funding_mode: "fixed_total", title: "School fees", description: "Term fees", target_minor: "10000", due_at: "2026-12-31T20:59:59Z" }, "grow-proposal-request-key")).resolves.toMatchObject({ state: "proposed" });
    await expect(api.readAdminGrowPrograms(organizationId)).resolves.toEqual({ items: [] });
    await expect(api.approveAdminGrowProgram(programId, "grow-approval-request-key")).resolves.toMatchObject({ state: "active", cycle_id: cycleId });
    await expect(api.declineAdminGrowProgram(
      programId,
      { expected_version: 1, reason: "Please revise the goal budget before resubmitting." },
      "grow-decline-request-key",
    )).resolves.toMatchObject({ state: "declined", decline_reason: "Please revise the goal budget before resubmitting." });
    await expect(api.readAdminGrowReleases(organizationId)).resolves.toMatchObject({ approval_side: "owner_admin", items: [] });
    await expect(api.readAdminBranchEscrowCycles(organizationId, cycleId)).resolves.toMatchObject({ has_more: true, next_before_cycle_id: cycleId });
    await expect(api.reconcileAdminGrowCycle(cycleId, organizationId, "grow-reconcile-request-key")).resolves.toMatchObject({ status: "balanced" });
    await expect(api.scheduleAdminGrowCycle(cycleId, {}, "grow-cycle-schedule-key")).resolves.toMatchObject({ state: "scheduled" });
    await expect(api.optOutClientGrowCycle(cycleId, "grow-cycle-opt-out-key")).resolves.toMatchObject({ state: "cancelled" });
    await expect(api.requestAdminGrowRefunds(cycleId, "grow-refund-request-key")).resolves.toEqual([]);
    await expect(api.approveAdminGrowRefund("00000000-0000-4000-8000-000000000024", "owner_admin", "grow-refund-approve-key")).resolves.toMatchObject({ state: "approved" });
    await expect(api.payClientGrowCycle(cycleId, { participation_id: participationId, amount_minor: "500" }, "grow-payment-request-key")).resolves.toMatchObject({ collected_minor: "500" });
    await expect(api.requestClientGrowExtension(cycleId, { requested_due_at: "2027-01-14T20:59:59Z", reason: "The payment date changed." }, "grow-extension-request-key")).resolves.toMatchObject({ state: "pending" });
    await expect(api.decideAdminGrowExtension(extensionId, { decision: "approve" }, "grow-extension-decision-key")).resolves.toMatchObject({ state: "approved" });
    expect(fetchImpl).toHaveBeenCalledTimes(15);
    expect(() => api.readAdminBranchEscrowCycles(organizationId, "invalid")).toThrow("Invalid finance page cursor.");
    expect(() => api.readAdminBranchEscrowCycles(organizationId, undefined, 51)).toThrow("Invalid Branch escrow page size.");
  });

  it("uses scoped Branch transfer and contribution enrollment contracts", async () => {
    const obligationId = "00000000-0000-4000-8000-000000000040";
    const membershipId = "00000000-0000-4000-8000-000000000041";
    const subscriptionId = "00000000-0000-4000-8000-000000000042";
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input));
      const headers = new Headers(init?.headers);
      expect(init?.cache).toBe("no-store");
      if (url.pathname.endsWith("branch-transfer-destinations"))
        return Response.json({ organizations: [], members: [], next_member_cursor: null });
      if (url.pathname === "/api/v1/admin/finance/branch-transfers") {
        expect(headers.get("Idempotency-Key")).toBe("branch-transfer-request-key");
        expect(JSON.parse(String(init?.body))).toMatchObject({ source_wallet_id: id, destination_member_id: membershipId, amount_minor: "500" });
        return Response.json({ request_id: subscriptionId, state: "posted" }, { status: 201 });
      }
      if (url.pathname.endsWith("/join"))
        return Response.json({ subscription_id: subscriptionId, obligation_id: obligationId, state: "requested", assigned_amount_minor: null, member_paid_minor: "0", member_remaining_minor: null }, { status: 201 });
      if (url.pathname.endsWith("/invitation")) {
        expect(JSON.parse(String(init?.body))).toEqual({ accept: true });
        return Response.json({ subscription_id: subscriptionId, obligation_id: obligationId, state: "requested", assigned_amount_minor: null, member_paid_minor: "0", member_remaining_minor: null });
      }
      if (url.pathname.endsWith("/subscriptions") && init?.method === "POST") {
        expect(JSON.parse(String(init.body))).toEqual({ membership_id: membershipId });
        return Response.json({ subscription_id: subscriptionId, obligation_id: obligationId, state: "invited", assigned_amount_minor: null, member_paid_minor: "0", member_remaining_minor: null }, { status: 201 });
      }
      if (url.pathname.endsWith("/subscriptions")) return Response.json({ items: [] });
      expect(headers.get("Idempotency-Key")).toBe("contribution-assignment-key");
      expect(JSON.parse(String(init?.body))).toEqual({ action: "approve", assigned_amount_minor: "500" });
      return Response.json({ subscription_id: subscriptionId, obligation_id: obligationId, state: "active", assigned_amount_minor: "500", member_paid_minor: "0", member_remaining_minor: "500" });
    });
    const client = createApiClient({
      baseUrl: "https://api.example",
      fetchImpl,
      accessTokenProvider: async () => "a".repeat(43),
    });
    const api = createFinanceApi(client);
    await expect(api.readAdminBranchTransferDestinations()).resolves.toMatchObject({ organizations: [], members: [] });
    await expect(api.createAdminBranchTransfer({ source_wallet_id: id, destination_member_id: membershipId, amount_minor: "500" }, "branch-transfer-request-key")).resolves.toMatchObject({ request_id: subscriptionId });
    await expect(api.requestClientContributionJoin(obligationId, "contribution-join-request-key")).resolves.toMatchObject({ state: "requested" });
    await expect(api.decideClientContributionInvitation(obligationId, { accept: true }, "contribution-invite-answer-key")).resolves.toMatchObject({ state: "requested" });
    await expect(api.inviteAdminContributionMember(obligationId, { membership_id: membershipId }, "contribution-member-invite-key")).resolves.toMatchObject({ state: "invited" });
    await expect(api.readAdminContributionSubscriptions(obligationId)).resolves.toEqual({ items: [] });
    await expect(api.decideAdminContributionSubscription(subscriptionId, { action: "approve", assigned_amount_minor: "500" }, "contribution-assignment-key")).resolves.toMatchObject({ state: "active" });
    expect(fetchImpl).toHaveBeenCalledTimes(7);
  });

  it("requests and decides contribution closeouts with scoped idempotent contracts", async () => {
    const cycleId = "00000000-0000-4000-8000-000000000021";
    const closeoutId = "00000000-0000-4000-8000-000000000026";
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input));
      const headers = new Headers(init?.headers);
      expect(init?.cache).toBe("no-store");
      if (url.pathname === `/api/v1/client/grow/contribution-cycles/${cycleId}/closeout`) {
        expect(init?.method).toBe("POST");
        expect(headers.get("Idempotency-Key")).toBe("grow-closeout-request-key");
        expect(JSON.parse(String(init?.body))).toEqual({
          request_type: "end",
          expected_cycle_version: 4,
          reason: "The group decided to end this goal.",
        });
        return Response.json({
          closeout_id: closeoutId,
          cycle_id: cycleId,
          request_type: "end",
          state: "pending",
          cycle_state: "end_requested",
          cycle_version: 5,
          reason: "The group decided to end this goal.",
        }, { status: 201 });
      }
      if (url.pathname === `/api/v1/admin/grow/contribution-closeouts/${closeoutId}/decision`) {
        expect(init?.method).toBe("POST");
        expect(headers.get("Idempotency-Key")).toBe("grow-closeout-decision-key");
        expect(JSON.parse(String(init?.body))).toEqual({
          decision: "approve",
          expected_cycle_version: 5,
        });
        return Response.json({
          closeout_id: closeoutId,
          cycle_id: cycleId,
          request_type: "end",
          state: "approved",
          cycle_state: "cancelled",
          cycle_version: 6,
          reason: "The group decided to end this goal.",
          resolution_type: "refund",
          resolution_id: "00000000-0000-4000-8000-000000000027",
        });
      }
      throw new Error(`Unexpected request: ${url.pathname}`);
    });
    const client = createApiClient({ baseUrl: "https://api.example", fetchImpl, accessTokenProvider: async () => "a".repeat(43) });
    const api = createFinanceApi(client);

    await expect(api.requestClientGrowCloseout(
      cycleId,
      { request_type: "end", expected_cycle_version: 4, reason: "The group decided to end this goal." },
      "grow-closeout-request-key",
    )).resolves.toMatchObject({ state: "pending", cycle_version: 5 });
    await expect(api.decideAdminGrowCloseout(
      closeoutId,
      { decision: "approve", expected_cycle_version: 5 },
      "grow-closeout-decision-key",
    )).resolves.toMatchObject({ state: "approved", resolution_type: "refund" });

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(() => api.requestClientGrowCloseout(
      "invalid",
      { request_type: "end", expected_cycle_version: 4, reason: "The group decided to end this goal." },
      "grow-closeout-request-key",
    )).toThrow("Invalid contribution cycle.");
    expect(() => api.decideAdminGrowCloseout(
      closeoutId,
      { decision: "approve", expected_cycle_version: 0 },
      "grow-closeout-decision-key",
    )).toThrow("Refresh this contribution cycle before deciding its closeout.");
  });

  it("creates and reads an idempotent Client STK deposit without caching", async () => {
    const depositId = "00000000-0000-4000-8000-000000000030";
    const payload = {
      deposit_id: depositId,
      wallet_id: id,
      amount_minor: "1000",
      currency: "KES",
      state: "processing",
      provider_receipt_id: null,
      created_at: "2026-11-12T10:00:00Z",
      settled_at: null,
    };
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input));
      const headers = new Headers(init?.headers);
      expect(init?.cache).toBe("no-store");
      if (url.pathname === "/api/v1/client/finance/deposits") {
        expect(init?.method).toBe("POST");
        expect(headers.get("Idempotency-Key")).toBe("finance-stk-deposit-key");
        expect(JSON.parse(String(init?.body))).toEqual({
          amount_minor: "1000",
          payer_phone: "+254712345678",
        });
        return Response.json(payload, { status: 202 });
      }
      expect(url.pathname).toBe(`/api/v1/client/finance/deposits/${depositId}`);
      return Response.json({ ...payload, state: "settled", provider_receipt_id: "QAB123XYZ" });
    });
    const client = createApiClient({
      baseUrl: "https://api.example",
      fetchImpl,
      accessTokenProvider: async () => "a".repeat(43),
    });
    const api = createFinanceApi(client);
    await expect(
      api.createClientFinanceDeposit(
        { amount_minor: "1000", payer_phone: "+254712345678" },
        "finance-stk-deposit-key",
      ),
    ).resolves.toMatchObject({ deposit_id: depositId, state: "processing" });
    await expect(api.readClientFinanceDeposit(depositId)).resolves.toMatchObject({
      deposit_id: depositId,
      state: "settled",
      provider_receipt_id: "QAB123XYZ",
    });
    expect(() =>
      api.createClientFinanceDeposit(
        { amount_minor: "1000", payer_phone: "0712345678" },
        "finance-stk-deposit-key",
      ),
    ).toThrow("Enter a valid Kenyan M-Pesa number in +254 format.");
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("checks and requests a full Client withdrawal reversal with idempotency", async () => {
    const requestId = "00000000-0000-4000-8000-000000000031";
    const reversal = {
      reversal_id: "00000000-0000-4000-8000-000000000032",
      withdrawal_request_id: requestId,
      state: "ready",
      amount_minor: "20100",
      platform_fee_minor: "402",
      total_debit_minor: "20502",
      provider_receipt_id: null,
      created_at: "2026-11-16T10:00:00Z",
      settled_at: null,
    };
    const paths: string[] = [];
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input));
      paths.push(url.pathname);
      expect(init?.cache).toBe("no-store");
      if (init?.method === "POST") {
        expect(new Headers(init.headers).get("Idempotency-Key")).toBe("withdrawal-reversal-request-key");
        expect(init.body).toBeUndefined();
        return Response.json(reversal, { status: 201 });
      }
      return Response.json({ eligible: true, reason: "ready", reversal: null });
    });
    const api = createFinanceApi(createApiClient({
      baseUrl: "https://api.example",
      fetchImpl,
      accessTokenProvider: async () => "a".repeat(43),
    }));

    await expect(api.readClientFinanceReversalEligibility(requestId)).resolves.toEqual({
      eligible: true,
      reason: "ready",
      reversal: null,
    });
    await expect(
      api.createClientFinanceReversal(requestId, "withdrawal-reversal-request-key"),
    ).resolves.toMatchObject({ reversal_id: reversal.reversal_id, state: "ready" });
    expect(paths).toEqual([
      `/api/v1/client/finance/withdrawals/${requestId}/reversal`,
      `/api/v1/client/finance/withdrawals/${requestId}/reversal`,
    ]);
    expect(() => api.createClientFinanceReversal(requestId, "short-key")).toThrow(
      "Invalid finance request key.",
    );
  });

  it("queues an owner-only delayed withdrawal status query with an idempotency key", async () => {
    const requestId = "00000000-0000-4000-8000-000000000041";
    const queryId = "00000000-0000-4000-8000-000000000042";
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input));
      expect(url.pathname).toBe(
        `/api/v1/client/finance/withdrawals/${requestId}/status-query`,
      );
      expect(init?.method).toBe("POST");
      expect(init?.cache).toBe("no-store");
      expect(init?.body).toBeUndefined();
      expect(new Headers(init?.headers).get("Idempotency-Key")).toBe(
        "client-withdrawal-status-query-key",
      );
      return Response.json(
        {
          query_id: queryId,
          request_id: requestId,
          state: "queued",
          created_at: "2026-11-16T10:00:00Z",
        },
        { status: 202 },
      );
    });
    const api = createFinanceApi(createApiClient({
      baseUrl: "https://api.example",
      fetchImpl,
      accessTokenProvider: async () => "a".repeat(43),
    }));

    await expect(
      api.requestClientFinanceStatusQuery(
        requestId,
        "client-withdrawal-status-query-key",
      ),
    ).resolves.toMatchObject({ query_id: queryId, request_id: requestId, state: "queued" });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(() => api.requestClientFinanceStatusQuery(requestId, "short-key")).toThrow(
      "Invalid finance request key.",
    );
  });

  it("sends idempotency keys for Admin policy draft and publish mutations", async () => {
    const policyId = "00000000-0000-4000-8000-000000000010";
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input));
      const headers = new Headers(init?.headers);
      expect(headers.get("Authorization")).toBe(`Bearer ${"a".repeat(43)}`);
      expect(init?.cache).toBe("no-store");
      if (url.pathname.endsWith("/fee/drafts")) {
        expect(headers.get("Idempotency-Key")).toBe("fee-draft-request-key");
        expect(JSON.parse(String(init?.body))).toEqual({
          expected_version: 1,
          threshold_minor: 20_000,
          rate_basis_points: 250,
        });
        return Response.json(
          {
            policy_id: policyId,
            policy_type: "fee",
            version: 2,
            state: "draft",
            effective_at: null,
          },
          { status: 201 },
        );
      }
      if (url.pathname.endsWith("/approval/drafts")) {
        expect(headers.get("Idempotency-Key")).toBe("approval-draft-request-key");
        expect(JSON.parse(String(init?.body))).toEqual({
          expected_version: 1,
          tiers: [
            { minimum_amount_minor: 0, additional_approvals: 0 },
            { minimum_amount_minor: 500_000, additional_approvals: 2 },
          ],
        });
        return Response.json(
          {
            policy_id: "00000000-0000-4000-8000-000000000011",
            policy_type: "approval",
            version: 2,
            state: "draft",
            effective_at: null,
          },
          { status: 201 },
        );
      }
      expect(url.pathname).toBe(`/api/v1/admin/finance/policies/fee/${policyId}/publish`);
      expect(headers.get("Idempotency-Key")).toBe("fee-publish-request-key");
      return Response.json({
        policy_id: policyId,
        policy_type: "fee",
        version: 2,
        state: "published",
        effective_at: "2026-11-12T10:00:00Z",
      });
    });
    const client = createApiClient({
      baseUrl: "https://api.example",
      fetchImpl,
      accessTokenProvider: async () => "a".repeat(43),
    });
    const api = createFinanceApi(client);
    await expect(
      api.createAdminFeePolicyDraft(
        { expected_version: 1, threshold_minor: 20_000, rate_basis_points: 250 },
        "fee-draft-request-key",
      ),
    ).resolves.toMatchObject({ policy_id: policyId, state: "draft" });
    await expect(
      api.createAdminApprovalPolicyDraft(
        {
          expected_version: 1,
          tiers: [
            { minimum_amount_minor: 0, additional_approvals: 0 },
            { minimum_amount_minor: 500_000, additional_approvals: 2 },
          ],
        },
        "approval-draft-request-key",
      ),
    ).resolves.toMatchObject({
      policy_id: "00000000-0000-4000-8000-000000000011",
      state: "draft",
    });
    await expect(
      api.publishAdminFinancePolicy(
        "fee",
        policyId,
        { expected_version: 2 },
        "fee-publish-request-key",
      ),
    ).resolves.toMatchObject({ policy_id: policyId, state: "published" });
    expect(() =>
      api.createAdminFeePolicyDraft(
        { expected_version: 1, threshold_minor: 20_000, rate_basis_points: 250 },
        "short",
      ),
    ).toThrow("Invalid finance request key.");
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it("creates, reads, and validates Client finance quotes without caching", async () => {
    const quoteId = "00000000-0000-4000-8000-000000000002";
    const response = {
      quote_id: quoteId,
      operation: "withdrawal",
      source_wallet_id: id,
      destination_wallet_id: null,
      amount_minor: "20100",
      platform_fee_minor: "402",
      provider_charge_minor: "0",
      total_debit_minor: "20502",
      fee_policy_version: 1,
      approval_policy_version: 1,
      required_source_approvals: 0,
      snapshot_digest: "a".repeat(64),
      state: "issued",
      created_at: "2026-11-12T10:00:00Z",
      expires_at: "2026-11-12T10:05:00Z",
    };
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input));
      expect(new Headers(init?.headers).get("Authorization")).toBe(`Bearer ${"c".repeat(43)}`);
      expect(init?.cache).toBe("no-store");
      if (url.pathname === "/api/v1/client/finance/quotes") {
        expect(init?.method).toBe("POST");
        expect(new Headers(init?.headers).get("Idempotency-Key")).toBe("request-key-123456");
        expect(JSON.parse(String(init?.body))).toMatchObject({
          operation: "withdrawal",
          amount_minor: "20100",
        });
        return Response.json(response, { status: 201 });
      }
      if (url.pathname.endsWith("/validate"))
        return Response.json({ valid: true, reason: "current" });
      expect(url.pathname).toBe(`/api/v1/client/finance/quotes/${quoteId}`);
      return Response.json(response);
    });
    const api = createFinanceApi(
      createApiClient({
        baseUrl: "https://api.example",
        fetchImpl,
        accessTokenProvider: async () => "c".repeat(43),
      }),
    );
    const quote = await api.createClientFinanceQuote(
      { operation: "withdrawal", source_wallet_id: id, amount_minor: "20100" },
      "request-key-123456",
    );
    expect(quote.total_debit_minor).toBe("20502");
    await expect(api.readClientFinanceQuote(quoteId)).resolves.toMatchObject({
      quote_id: quoteId,
    });
    await expect(api.validateClientFinanceQuote(quoteId)).resolves.toEqual({
      valid: true,
      reason: "current",
    });
    expect(() => api.readClientFinanceQuote("invalid")).toThrow("Invalid finance quote.");
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it("allows single-member internal transfer quotes and rejects withdrawal destinations", async () => {
    const memberId = "00000000-0000-4000-8000-000000000032";
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input));
      expect(url.pathname).toBe("/api/v1/client/finance/quotes");
      expect(JSON.parse(String(init?.body))).toEqual({
        operation: "internal_transfer",
        source_wallet_id: id,
        destination_member_id: memberId,
        amount_minor: "1000",
      });
      return Response.json({
        quote_id: "00000000-0000-4000-8000-000000000033",
        operation: "internal_transfer",
        source_wallet_id: id,
        destination_wallet_id: null,
        allocations: [],
        amount_minor: "1000",
        platform_fee_minor: "0",
        provider_charge_minor: "0",
        total_debit_minor: "1000",
        fee_policy_version: 1,
        approval_policy_version: 1,
        required_source_approvals: 0,
        snapshot_digest: "a".repeat(64),
        state: "issued",
        created_at: "2026-11-12T10:00:00Z",
        expires_at: "2026-11-12T10:05:00Z",
      }, { status: 201 });
    });
    const api = createFinanceApi(createApiClient({
      baseUrl: "https://api.example",
      fetchImpl,
      accessTokenProvider: async () => "c".repeat(43),
    }));

    await expect(api.createClientFinanceQuote({
      operation: "internal_transfer",
      source_wallet_id: id,
      destination_member_id: memberId,
      amount_minor: "1000",
    }, "single-member-transfer-key")).resolves.toMatchObject({
      operation: "internal_transfer",
    });
    expect(() => api.createClientFinanceQuote({
      operation: "withdrawal",
      source_wallet_id: id,
      destination_member_id: memberId,
      amount_minor: "1000",
    }, "withdrawal-destination-key")).toThrow(
      "A withdrawal cannot have an internal destination.",
    );
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it("reads a Client wallet and statement using the protected audience route", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input));
      expect(url.pathname).toBe("/api/v1/client/finance");
      expect(url.searchParams.get("cursor")).toBe(id);
      expect(url.searchParams.get("limit")).toBe("20");
      expect(url.searchParams.get("search")).toBe("transfer");
      expect(url.searchParams.get("direction")).toBe("credit");
      expect(new Headers(init?.headers).get("Authorization")).toBe(`Bearer ${"c".repeat(43)}`);
      expect(init?.cache).toBe("no-store");
      return Response.json({
        wallet: {
          wallet_id: id,
          account_number: "UVSE-000000000001",
          owner_kind: "personal",
          organization_id: null,
          organization_name: null,
          currency: "KES",
          posted_minor: "20300",
          held_minor: "300",
          available_minor: "20000",
          version: 4,
        },
        metrics: { period_days: 30, inflow_minor: "2300", outflow_minor: "1200" },
        items: [],
        next_cursor: null,
      });
    });
    const client = createApiClient({
      baseUrl: "https://api.example",
      fetchImpl,
      accessTokenProvider: async () => "c".repeat(43),
    });
    const api = createFinanceApi(client);
    await expect(api.readClientFinance(id, 20, " transfer ", "credit")).resolves.toMatchObject({
      wallet: { posted_minor: "20300", available_minor: "20000", currency: "KES" },
      items: [],
    });
    expect(() => api.readClientFinance("invalid")).toThrow("Invalid finance page cursor.");
    expect(() => api.readClientFinance(undefined, 101)).toThrow("Invalid finance page size.");
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it.each(["group", "foundation"] as const)("reads a scoped Admin %s wallet from its protected route", async (ownerKind) => {
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input));
      expect(url.pathname).toBe("/api/v1/admin/finance");
      expect(url.searchParams.get("organization_id")).toBe(id);
      expect(url.searchParams.get("direction")).toBe("debit");
      expect(new Headers(init?.headers).get("Authorization")).toBe(`Bearer ${"a".repeat(43)}`);
      expect(init?.cache).toBe("no-store");
      return Response.json({
        wallet: {
          wallet_id: id,
          account_number: "UVSE-000000000001",
          owner_kind: ownerKind,
          organization_id: id,
          organization_name: ownerKind === "group" ? "Athena Group" : "Olympus Foundation",
          currency: "KES",
          posted_minor: "0",
          held_minor: "0",
          available_minor: "0",
          version: 1,
        },
        metrics: { period_days: 30, inflow_minor: "0", outflow_minor: "0" },
        items: [],
        next_cursor: null,
      });
    });
    const client = createApiClient({
      baseUrl: "https://api.example",
      fetchImpl,
      accessTokenProvider: async () => "a".repeat(43),
    });
    await expect(createFinanceApi(client).readAdminFinance(id, undefined, 50, undefined, "debit")).resolves.toMatchObject({
      wallet: { owner_kind: ownerKind, organization_id: id, available_minor: "0" },
    });
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it("submits Client transfers and loads scoped Admin approvals through FastAPI", async () => {
    const requestId = "00000000-0000-4000-8000-000000000020";
    const payload = {
      request_id: requestId,
      operation: "internal_transfer",
      source_wallet_id: id,
      destination_wallet_id: "00000000-0000-4000-8000-000000000002",
      source_organization_id: id,
      amount_minor: "10000",
      platform_fee_minor: "0",
      total_debit_minor: "10000",
      state: "pending_approval",
      required_approvals: 1,
      completed_approvals: 0,
      approval_policy_version: 1,
      justification: "Group transfer",
      journal_batch_id: null,
      created_at: "2026-11-12T10:00:00Z",
      expires_at: "2026-11-13T10:00:00Z",
      settled_at: null,
      revision: 3,
    };
    const adminCursors: (string | null)[] = [];
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input));
      const headers = new Headers(init?.headers);
      if (url.pathname.endsWith("transfer-destinations")) {
        expect(init?.cache).toBe("no-store");
        return Response.json({ items: [{ wallet_id: id, account_number: "UVSE-000000000001", organization_id: id, organization_kind: "group", organization_name: "Athena Group", can_initiate: true }] });
      }
      if (url.pathname === "/api/v1/client/finance/requests" && init?.method === "POST") {
        expect(headers.get("Idempotency-Key")).toBe("finance-request-create-key");
        expect(JSON.parse(String(init.body))).toEqual({ quote_id: id, wallet_pin: "123456", justification: "Group transfer" });
        return Response.json(payload, { status: 201 });
      }
      if (url.pathname === "/api/v1/client/finance/requests" && init?.method === "GET") {
        return Response.json({
          items: [{ ...payload, emergency_priority: true }],
          next_cursor: null,
        });
      }
      if (url.pathname === "/api/v1/admin/finance/requests") {
        expect(url.searchParams.get("organization_id")).toBe(id);
        const requestedCursor = url.searchParams.get("cursor");
        adminCursors.push(requestedCursor);
        return Response.json({
          items: [{ ...payload, emergency_priority: true }],
          next_cursor: requestedCursor === requestId ? requestId : `1.${requestId}`,
        });
      }
      expect(url.pathname).toBe(`/api/v1/admin/finance/requests/${requestId}/decision`);
      expect(headers.get("Idempotency-Key")).toBe("finance-request-decision-key");
      expect(JSON.parse(String(init?.body))).toEqual({ approve: true });
      return Response.json({ request: { ...payload, state: "posted", completed_approvals: 1 }, completed_approvals: 1 });
    });
    const client = createApiClient({
      baseUrl: "https://api.example",
      fetchImpl,
      accessTokenProvider: async () => "a".repeat(43),
    });
    const api = createFinanceApi(client);
    const destinations = await api.readClientFinanceTransferDestinations();
    expect(destinations.items[0]).not.toHaveProperty("posted_minor");
    expect(destinations.items[0]).not.toHaveProperty("held_minor");
    expect(destinations.items[0]).not.toHaveProperty("available_minor");
    expect(destinations).toMatchObject({
      items: [{ organization_name: "Athena Group", can_initiate: true }],
    });
    await expect(api.createClientFinanceRequest({ quote_id: id, wallet_pin: "123456", justification: "Group transfer" }, "finance-request-create-key")).resolves.toMatchObject({ request_id: requestId, state: "pending_approval", revision: 3 });
    await expect(api.readAdminFinanceRequests(id, `1.${requestId}`)).resolves.toMatchObject({
      items: [{ request_id: requestId, emergency_priority: true, revision: 3 }],
      next_cursor: `1.${requestId}`,
    });
    await expect(api.readAdminFinanceRequests(id, requestId)).resolves.toMatchObject({
      items: [{ request_id: requestId, emergency_priority: true }],
      next_cursor: requestId,
    });
    expect(adminCursors).toEqual([`1.${requestId}`, requestId]);
    expect(() => api.readAdminFinanceRequests(id, `2.${requestId}`)).toThrow("Invalid finance page cursor.");
    await expect(api.readClientFinanceRequests()).rejects.toMatchObject({ code: "response_invalid" });
    await expect(api.decideAdminFinanceRequest(requestId, { approve: true }, "finance-request-decision-key")).resolves.toMatchObject({ request: { state: "posted", revision: 3 }, completed_approvals: 1 });
    expect(() => api.createClientFinanceRequest({ quote_id: id, wallet_pin: "bad", justification: null }, "finance-request-create-key")).toThrow("Enter your six-digit Wallet PIN.");
    expect(fetchImpl).toHaveBeenCalledTimes(6);

    const missingPriorityApi = createFinanceApi(createApiClient({
      baseUrl: "https://api.example",
      fetchImpl: async () => Response.json({ items: [payload], next_cursor: null }),
      accessTokenProvider: async () => "a".repeat(43),
    }));
    await expect(missingPriorityApi.readAdminFinanceRequests(id)).rejects.toMatchObject({
      code: "response_invalid",
    });
  });

  it("quotes exact split allocations and reads privacy-filtered recipients", async () => {
    const recipientId = "00000000-0000-4000-8000-000000000030";
    const destinationWalletId = "00000000-0000-4000-8000-000000000031";
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input));
      if (url.pathname === "/api/v1/client/finance/recipients") {
        expect(url.searchParams.get("limit")).toBe("25");
        expect(init?.cache).toBe("no-store");
        return Response.json({
          items: [{ member_id: recipientId, display_name: "Athena Member", group_id: id }],
          next_cursor: null,
        });
      }
      expect(url.pathname).toBe("/api/v1/client/finance/quotes");
      expect(init?.method).toBe("POST");
      expect(JSON.parse(String(init?.body))).toMatchObject({
        operation: "internal_transfer",
        amount_minor: "10001",
        allocations: [
          { destination_member_id: recipientId, basis_points: 5000 },
          { destination_wallet_id: destinationWalletId, basis_points: 5000 },
        ],
      });
      return Response.json({
        quote_id: id,
        operation: "internal_transfer",
        source_wallet_id: id,
        destination_wallet_id: recipientId,
        allocations: [
          { destination_wallet_id: recipientId, account_number: "UVSE-000000000030", amount_minor: "5001" },
          { destination_wallet_id: destinationWalletId, account_number: "UVSE-000000000031", amount_minor: "5000" },
        ],
        amount_minor: "10001",
        platform_fee_minor: "0",
        provider_charge_minor: "0",
        total_debit_minor: "10001",
        fee_policy_version: 1,
        approval_policy_version: 1,
        required_source_approvals: 0,
        snapshot_digest: "a".repeat(64),
        state: "issued",
        created_at: "2026-11-12T10:00:00Z",
        expires_at: "2026-11-12T10:05:00Z",
      }, { status: 201 });
    });
    const api = createFinanceApi(createApiClient({
      baseUrl: "https://api.example",
      fetchImpl,
      accessTokenProvider: async () => "a".repeat(43),
    }));
    await expect(api.readClientFinanceRecipients()).resolves.toMatchObject({
      items: [{ member_id: recipientId, display_name: "Athena Member" }],
    });
    await expect(api.createClientFinanceQuote({
      operation: "internal_transfer",
      source_wallet_id: id,
      amount_minor: "10001",
      allocations: [
        { destination_member_id: recipientId, basis_points: 5000 },
        { destination_wallet_id: destinationWalletId, basis_points: 5000 },
      ],
    }, "finance-split-quote-key")).resolves.toMatchObject({
      allocations: [
        { destination_wallet_id: recipientId, amount_minor: "5001" },
        { destination_wallet_id: destinationWalletId, amount_minor: "5000" },
      ],
    });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("loads scoped withdrawal reconciliation and queues a status query", async () => {
    const requestId = "00000000-0000-4000-8000-000000000020";
    const queryId = "00000000-0000-4000-8000-000000000021";
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input));
      const headers = new Headers(init?.headers);
      if (url.pathname === "/api/v1/admin/finance/reconciliation") {
        expect(url.searchParams.get("organization_id")).toBe(id);
        expect(init?.cache).toBe("no-store");
        return Response.json({ items: [] });
      }
      expect(url.pathname).toBe(
        `/api/v1/admin/finance/reconciliation/${requestId}/status-query`,
      );
      expect(init?.method).toBe("POST");
      expect(headers.get("Idempotency-Key")).toBe("finance-status-query-key");
      expect(JSON.parse(String(init?.body))).toEqual({ organization_id: id });
      return Response.json(
        {
          query_id: queryId,
          request_id: requestId,
          state: "queued",
          created_at: "2026-11-12T10:00:00Z",
        },
        { status: 202 },
      );
    });
    const client = createApiClient({
      baseUrl: "https://api.example",
      fetchImpl,
      accessTokenProvider: async () => "a".repeat(43),
    });
    const api = createFinanceApi(client);
    await expect(api.readAdminFinanceReconciliation(id)).resolves.toEqual({
      items: [],
    });
    await expect(
      api.requestAdminFinanceStatusQuery(
        requestId,
        id,
        "finance-status-query-key",
      ),
    ).resolves.toMatchObject({ query_id: queryId, state: "queued" });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(() =>
      api.requestAdminFinanceStatusQuery(requestId, "invalid", "short"),
    ).toThrow("Invalid finance organization scope.");
  });
});

describe("FastAPI contribution contracts", () => {
  it("lists scoped obligations and creates an idempotent Admin obligation", async () => {
    const obligationId = "00000000-0000-4000-8000-000000000031";
    const organizationId = "00000000-0000-4000-8000-000000000032";
    const payload = {
      obligation_id: obligationId,
      organization_id: organizationId,
      organization_kind: "group" as const,
      title: "Monthly group contribution",
      description: null,
      currency: "KES" as const,
      target_minor: "10000",
      paid_minor: "2500",
      remaining_minor: "7500",
      due_at: null,
      state: "open" as const,
      version: 1,
      created_at: "2026-11-13T10:00:00Z",
    };
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input));
      expect(init?.cache).toBe("no-store");
      if (url.pathname.endsWith("/obligations")) {
        expect(init?.method).toBe("POST");
        expect(new Headers(init?.headers).get("Idempotency-Key")).toBe("contribution-create-key");
        expect(JSON.parse(String(init?.body))).toEqual({
          organization_id: organizationId,
          title: "Monthly group contribution",
          description: null,
          target_minor: "10000",
          due_at: "2026-11-25T20:59:59.000Z",
        });
        return Response.json(payload, { status: 201 });
      }
      expect(url.pathname).toBe("/api/v1/admin/finance/contributions");
      expect(url.searchParams.get("organization_id")).toBe(organizationId);
      return Response.json({ items: [payload] });
    });
    const client = createApiClient({
      baseUrl: "https://api.example",
      fetchImpl,
      accessTokenProvider: async () => "a".repeat(43),
    });
    const api = createFinanceApi(client);
    await expect(
      api.createAdminContributionObligation(
        {
          organization_id: organizationId,
          title: "Monthly group contribution",
          description: null,
          target_minor: "10000",
          due_at: "2026-11-25T20:59:59.000Z",
        },
        "contribution-create-key",
      ),
    ).resolves.toMatchObject({ obligation_id: obligationId, remaining_minor: "7500" });
    await expect(api.readAdminContributions(organizationId)).resolves.toMatchObject({
      items: [{ obligation_id: obligationId }],
    });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });
});
