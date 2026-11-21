import { describe, expect, it, vi } from "vitest";
import { ApiError, createApiClient } from "./client";
import { createOnboardingApi } from "./onboarding";

const subject = "00000000-0000-4000-8000-000000000001";
const asset = "00000000-0000-4000-8000-000000000002";

describe("scoped admin KYC transport", () => {
  it("rejects malformed KYC responses without reflecting identity data", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(
      Response.json({
        status: "pending_verification",
        revision: "raw-national-id-12345678",
        documents: [],
        organization_id: null,
        national_id_number: "12345678",
        kra_pin: "A123456789Z",
      }),
    );
    const protectedClient = createApiClient({
      baseUrl: "https://api.example",
      fetchImpl,
      accessTokenProvider: async () => "reviewer-token",
    });
    const api = createOnboardingApi(
      createApiClient({ baseUrl: "https://api.example", fetchImpl }),
      protectedClient,
    );

    try {
      await api.businessKyc("client");
      throw new Error("Expected malformed KYC response to be rejected");
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      expect(error).toMatchObject({
        code: "response_invalid",
        status: 200,
        message: "The server response did not match the expected format.",
      });
      const serialized = JSON.stringify(error);
      expect(serialized).not.toContain("12345678");
      expect(serialized).not.toContain("A123456789Z");
      expect(serialized).not.toContain("raw-national-id");
    }
  });

  it("reads, reviews, and downloads private documents through protected FastAPI routes", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input));
      expect(new Headers(init?.headers).get("Authorization")).toBe(
        `Bearer ${"a".repeat(43)}`,
      );
      if (url.pathname === `/api/v1/admin/kyc/${subject}`)
        return Response.json({
          status: "pending_verification",
          revision: 2,
          documents: [],
          organization_id: subject,
        });
      if (url.pathname === `/api/v1/admin/kyc/${subject}/review`) {
        expect(init?.method).toBe("POST");
        expect(JSON.parse(String(init?.body))).toEqual({
          decision: "verified",
          expected_revision: 2,
          reason_code: "documents_match",
        });
        return Response.json({
          status: "verified",
          revision: 3,
          documents: [],
          organization_id: subject,
        });
      }
      expect(url.pathname).toBe(`/api/v1/kyc/admin/documents/${asset}`);
      expect(init?.cache).toBe("no-store");
      return new Response(new Uint8Array([137, 80, 78, 71]), {
        headers: { "Content-Type": "image/png", "Cache-Control": "no-store" },
      });
    });
    const publicClient = createApiClient({
      baseUrl: "https://api.example",
      fetchImpl,
    });
    const protectedClient = createApiClient({
      baseUrl: "https://api.example",
      fetchImpl,
      accessTokenProvider: async () => "a".repeat(43),
    });
    const api = createOnboardingApi(publicClient, protectedClient);
    await expect(api.adminKyc(subject)).resolves.toMatchObject({
      status: "pending_verification",
      revision: 2,
    });
    await expect(
      api.reviewAdminKyc(subject, {
        decision: "verified",
        expected_revision: 2,
        reason_code: "documents_match",
      }),
    ).resolves.toMatchObject({ status: "verified", revision: 3 });
    await expect(api.downloadAdminKycDocument(asset)).resolves.toMatchObject({
      mediaType: "image/png",
    });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    expect(() => api.adminKyc("not-an-id")).toThrow(
      "Invalid KYC subject identifier.",
    );
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it("creates and lists scoped invitations and rotates proofs only through idempotent FastAPI actions", async () => {
    const invitation = {
      id: "00000000-0000-4000-8000-000000000030",
      audience: "client",
      target_role: "member",
      recipient_email: "member@example.test",
      organization_id: subject,
      revision: 1,
      state: "pending",
      expires_at: "2026-11-14T00:00:00Z",
      delivery: null,
    };
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input));
      const headers = new Headers(init?.headers);
      expect(headers.get("Authorization")).toBe(`Bearer ${"a".repeat(43)}`);
      if (url.pathname === "/api/v1/admin/invitations" && init?.method === "POST") {
        expect(headers.get("Idempotency-Key")).toBe("invite-create-key");
        expect(JSON.parse(String(init.body))).toEqual({
          recipient_email: "member@example.test",
          target_role: "member",
          organization_id: subject,
          expires_in_hours: 72,
        });
        return Response.json(invitation, { status: 201 });
      }
      if (url.pathname === "/api/v1/admin/invitations" && init?.method === "GET") {
        expect(url.searchParams.get("organization_id")).toBe(subject);
        expect(url.searchParams.get("limit")).toBe("100");
        return Response.json({ invitations: [invitation] });
      }
      expect(url.pathname).toBe(`${"/api/v1/admin/invitations/"}${invitation.id}/resend`);
      expect(init?.method).toBe("POST");
      expect(headers.get("Idempotency-Key")).toBe("invite-resend-key");
      return Response.json({ ...invitation, revision: 2 });
    });
    const publicClient = createApiClient({ baseUrl: "https://api.example", fetchImpl });
    const protectedClient = createApiClient({
      baseUrl: "https://api.example",
      fetchImpl,
      accessTokenProvider: async () => "a".repeat(43),
    });
    const api = createOnboardingApi(publicClient, protectedClient);
    const created = await api.createAdminInvitation(
      {
        recipient_email: "member@example.test",
        target_role: "member",
        organization_id: subject,
        expires_in_hours: 72,
      },
      "invite-create-key",
    );
    expect(created).toMatchObject({ id: invitation.id, state: "pending" });
    expect(created).not.toHaveProperty("proof");
    await expect(api.listAdminInvitations(subject)).resolves.toEqual({
      invitations: [invitation],
    });
    await expect(
      api.changeAdminInvitation(invitation.id, "resend", "invite-resend-key"),
    ).resolves.toMatchObject({ revision: 2 });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it("reads pending KYC and audit data with explicit organization scopes", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input));
      expect(new Headers(init?.headers).get("Authorization")).toBe(
        `Bearer ${"a".repeat(43)}`,
      );
      if (url.pathname === "/api/v1/admin/kyc/pending") {
        expect(url.searchParams.get("organization_id")).toBe(subject);
        expect(url.searchParams.get("limit")).toBe("50");
        return Response.json({ cases: [] });
      }
      expect(url.pathname).toBe("/api/v1/admin/audit");
      expect(url.searchParams.get("organization_id")).toBe(subject);
      expect(url.searchParams.get("limit")).toBe("25");
      return Response.json({ organization_id: subject, events: [] });
    });
    const publicClient = createApiClient({ baseUrl: "https://api.example", fetchImpl });
    const protectedClient = createApiClient({
      baseUrl: "https://api.example",
      fetchImpl,
      accessTokenProvider: async () => "a".repeat(43),
    });
    const api = createOnboardingApi(publicClient, protectedClient);
    await expect(api.pendingAdminKyc(subject)).resolves.toEqual({ cases: [] });
    await expect(api.adminAudit(subject, 25)).resolves.toEqual({
      organization_id: subject,
      events: [],
    });
    expect(() => api.pendingAdminKyc("invalid")).toThrow(
      "Invalid KYC organization identifier.",
    );
    expect(() => api.adminAudit("invalid")).toThrow(
      "Invalid audit organization identifier.",
    );
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("uses the authenticated audience for inbox and read-state operations", async () => {
    const notificationId = "00000000-0000-4000-8000-000000000050";
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input));
      expect(new Headers(init?.headers).get("Authorization")).toBe(
        `Bearer ${"a".repeat(43)}`,
      );
      if (url.pathname === "/api/v1/admin/notifications") {
        expect(init?.method).toBe("GET");
        expect(url.searchParams.get("limit")).toBe("25");
        return Response.json({ audience: "admin", unread_count: 0, items: [] });
      }
      if (url.pathname.endsWith(`/${notificationId}/read`)) {
        expect(init?.method).toBe("POST");
        return Response.json({ id: notificationId, read_at: "2026-11-11T00:00:00Z" });
      }
      if (url.pathname.endsWith(`/${notificationId}/archive`)) {
        expect(url.pathname).toBe(`/api/v1/admin/notifications/${notificationId}/archive`);
        expect(init?.method).toBe("POST");
        return Response.json({ id: notificationId, archived_at: "2026-11-11T00:00:00Z" });
      }
      expect(url.pathname).toBe("/api/v1/client/notifications/read-all");
      expect(init?.method).toBe("POST");
      return Response.json({ updated_count: 2 });
    });
    const protectedClient = createApiClient({
      baseUrl: "https://api.example",
      fetchImpl,
      accessTokenProvider: async () => "a".repeat(43),
    });
    const api = createOnboardingApi(
      createApiClient({ baseUrl: "https://api.example", fetchImpl }),
      protectedClient,
    );
    await expect(api.notifications("admin", 25)).resolves.toEqual({
      audience: "admin",
      unread_count: 0,
      items: [],
    });
    await expect(api.markNotificationRead("admin", notificationId)).resolves.toMatchObject({
      id: notificationId,
    });
    await expect(api.archiveNotification("admin", notificationId)).resolves.toMatchObject({
      id: notificationId,
    });
    await expect(api.markAllNotificationsRead("client")).resolves.toEqual({
      updated_count: 2,
    });
    expect(() => api.markNotificationRead("admin", "invalid")).toThrow(
      "Invalid notification identifier.",
    );
    expect(fetchImpl).toHaveBeenCalledTimes(4);
  });

  it("proves TOTP for the active business audience session", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      const url = new URL(String(input));
      expect(url.pathname).toBe("/api/v1/security/client/totp/prove");
      expect(init?.method).toBe("POST");
      expect(new Headers(init?.headers).get("Authorization")).toBe(
        `Bearer ${"c".repeat(43)}`,
      );
      expect(JSON.parse(String(init?.body))).toEqual({ code: "123456" });
      return Response.json({ verified: true });
    });
    const protectedClient = createApiClient({
      baseUrl: "https://api.example",
      fetchImpl,
      accessTokenProvider: async () => "c".repeat(43),
    });
    const api = createOnboardingApi(
      createApiClient({ baseUrl: "https://api.example", fetchImpl }),
      protectedClient,
    );
    await expect(api.proveBusinessTotp("client", "123456")).resolves.toEqual({
      verified: true,
    });
    expect(fetchImpl).toHaveBeenCalledOnce();
  });
});
