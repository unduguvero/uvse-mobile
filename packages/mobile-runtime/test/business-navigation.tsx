import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import type { ComponentType } from "react";
import { AppState } from "react-native";
import { businessPair, createMemorySessionStorage } from "@undugu/auth";
import type {
  BusinessSessionResponse,
  FinanceOverviewResponse,
  NotificationInboxResponse,
  WorkspaceView,
} from "@undugu/contracts";
import {
  MobileAppearanceProvider,
  MobileSessionProvider,
  createMobileServices,
} from "../src";

type Routes = Record<
  | "home"
  | "finance"
  | "community"
  | "grow"
  | "settings"
  | "notifications"
  | "account"
  | "wallet-pin"
  | "security"
  | "workspace-switcher",
  ComponentType
> & {
  "kyc-review"?: ComponentType;
  audit?: ComponentType;
  "invite-member"?: ComponentType;
};

/** Real routes, session restoration and transport; only native modules/router are replaced. */
export function businessNavigation(
  audience: "client" | "admin",
  routes: Routes,
  replace: jest.Mock,
) {
  beforeEach(() => replace.mockClear());
  async function mount(
    destination: keyof Routes = "home",
    providerAudience: "client" | "admin" = audience,
    signedOut = false,
    adminRoleOverride = "foundation_admin",
    clientExecutiveOffice: "chairperson" | null = null,
    financePolicyPermission = false,
  ) {
    const business: BusinessSessionResponse = {
      access_token: "B".repeat(43),
      token_type: "Bearer",
      refresh_token: `uvr1_${"R".repeat(43)}`,
      refresh_expires_at: "2099-01-02T00:00:00Z",
      refresh_absolute_expires_at: "2099-02-01T00:00:00Z",
      family_id: "00000000-0000-4000-8000-000000000007",
      session_id: "00000000-0000-4000-8000-000000000001",
      user_id: "00000000-0000-4000-8000-000000000002",
      audience: providerAudience,
      purpose: "business",
      expires_at: "2099-01-01T00:00:00Z",
      role: providerAudience === "client" ? "member" : adminRoleOverride,
      organization_id: "00000000-0000-4000-8000-000000000003",
      organization_name: "Owned organization",
      membership_id:
        providerAudience === "client"
          ? "00000000-0000-4000-8000-000000000004"
          : null,
      assignment_id:
        providerAudience === "admin"
          ? "00000000-0000-4000-8000-000000000004"
          : null,
      platform_grant_id: null,
      capabilities:
        providerAudience === "admin"
          ? [
              "organizations.read",
              "kyc.review",
              "audit.read",
              "invitations.create",
              ...(financePolicyPermission ? ["finance.policy.manage"] : []),
            ]
          : ["organizations.read"],
      receipt_id: "00000000-0000-4000-8000-000000000006",
    };
    const workspace: WorkspaceView = {
      session: business,
      profile: null,
      kyc: {
        status: "skipped",
        revision: 1,
        organization_id: business.organization_id,
        documents: [],
      },
      organizations: [
        {
          id: business.organization_id!,
          kind:
            adminRoleOverride === "cbo_admin"
              ? "cbo"
              : adminRoleOverride === "group_leader"
                ? "group"
                : adminRoleOverride === "branch_admin"
                  ? "branch"
                  : "foundation",
          name: "Owned organization",
          parent_id: null,
          state: "active",
          version: 1,
          contact_name: null,
          contact_email: null,
          contact_phone: null,
          contact_public: false,
        },
        {
          id: "00000000-0000-4000-8000-000000000020",
          kind: "group",
          name: "QA Group",
          parent_id: business.organization_id!,
          state: "active",
          version: 1,
          contact_name: null,
          contact_email: null,
          contact_phone: null,
          contact_public: false,
        },
      ],
    };
    const requests: string[] = [];
    const queryStrings: string[] = [];
    let remoteRevoked = false;
    const subjectId = "00000000-0000-4000-8000-000000000010";
    const assetId = "00000000-0000-4000-8000-000000000011";
    let kycStatus = "pending_verification";
    let kycRevision = 2;
    const groupId = "00000000-0000-4000-8000-000000000020";
    const auditEventId = "00000000-0000-4000-8000-000000000040";
    let inbox: NotificationInboxResponse = {
      audience: providerAudience,
      unread_count: 2,
      items: [
        {
          id: "00000000-0000-4000-8000-000000000050",
          notice_kind: "mfa.verified",
          category: "security",
          title: "Authenticator enabled",
          message: "Your authenticator was enabled.",
          severity: "normal",
          created_at: "2026-11-02T00:00:00Z",
          read_at: null,
        },
        {
          id: "00000000-0000-4000-8000-000000000051",
          notice_kind: "wallet_pin.changed",
          category: "security",
          title: "Wallet PIN updated",
          message: "Your Wallet PIN was changed.",
          severity: "normal",
          created_at: "2026-11-01T00:00:00Z",
          read_at: null,
        },
      ],
    };
    const financeOverview: FinanceOverviewResponse = {
      wallet: {
        wallet_id: "00000000-0000-4000-8000-000000000090",
        owner_kind: providerAudience === "client" ? "personal" : "cbo",
        organization_id: providerAudience === "client" ? null : business.organization_id,
        organization_name: providerAudience === "client" ? null : business.organization_name,
        currency: "KES",
        posted_minor: "20300",
        held_minor: "300",
        available_minor: "20000",
        version: 4,
      },
      metrics: { period_days: 30, inflow_minor: "2300", outflow_minor: "1200" },
      items: [
        {
          entry_id: "00000000-0000-4000-8000-000000000091",
          posted_at: "2026-11-02T00:00:00Z",
          direction: "credit",
          amount_minor: "2300",
          operation: "internal_transfer.settled",
        },
      ],
      next_cursor: null,
    };
    const createdInvitation = {
      id: "00000000-0000-4000-8000-000000000030",
      audience: "client",
      target_role: "member",
      recipient_email: "member@example.test",
      organization_id: groupId,
      revision: 1,
      state: "pending",
      expires_at: "2026-11-14T00:00:00Z",
      delivery: {
        id: "00000000-0000-4000-8000-000000000031",
        state: "queued",
        attempts: 0,
        valid_until: "2026-11-14T00:00:00Z",
        completed_at: null,
        last_error_code: null,
      },
    };
    let invitations: typeof createdInvitation[] = [];
    let staffRevoked = false;
    let membershipEnded = false;
    let membershipApproved = false;
    let executiveOffice: "chairperson" | null = null;
    const appointmentId = "00000000-0000-4000-8000-000000000080";
    const services = createMobileServices(providerAudience, {
      baseUrl: "https://api.example",
      storage: createMemorySessionStorage(
        signedOut
          ? null
          : businessPair(
              business,
              { audience: providerAudience, user_id: business.user_id },
              Date.now(),
            ),
      ),
      fetchImpl: async (input, init) => {
        const url = new URL(String(input));
        const path = url.pathname;
        requests.push(path);
        queryStrings.push(url.search);
        if (path === "/api/v1/auth/session") return Response.json(business);
        if (path === "/api/v1/auth/sessions")
          return Response.json({
            items: [
              {
                session_id: business.session_id,
                audience: providerAudience,
                purpose: "business",
                current: true,
                created_at: "2026-11-01T00:00:00Z",
                expires_at: business.expires_at,
                family_id: business.family_id,
                last_refreshed_at: null,
                refresh_expires_at: business.refresh_expires_at,
                refresh_absolute_expires_at:
                  business.refresh_absolute_expires_at,
                device_id: "current-device",
                device_label: "This phone",
                device_platform: "android",
                revoked_at: null,
                status: "active",
              },
              {
                session_id: "00000000-0000-4000-8000-000000000008",
                audience: providerAudience,
                purpose: "business",
                current: false,
                created_at: "2026-10-31T00:00:00Z",
                expires_at: business.expires_at,
                family_id: "00000000-0000-4000-8000-000000000009",
                last_refreshed_at: null,
                refresh_expires_at: business.refresh_expires_at,
                refresh_absolute_expires_at:
                  business.refresh_absolute_expires_at,
                device_id: "remote-device",
                device_label: "Tablet",
                device_platform: "android",
                revoked_at: remoteRevoked ? "2026-11-02T00:00:00Z" : null,
                status: remoteRevoked ? "revoked" : "active",
              },
            ],
            next_cursor: null,
          });
        if (
          path.endsWith(
            "/auth/sessions/00000000-0000-4000-8000-000000000008/revoke",
          )
        ) {
          expect(init?.method).toBe("POST");
          expect(init?.body).toBe(
            JSON.stringify({ audience: providerAudience }),
          );
          remoteRevoked = true;
          return new Response(null, { status: 204 });
        }
        if (path === `/api/v1/admin/kyc/${subjectId}`)
          return Response.json({
            status: kycStatus,
            revision: kycRevision,
            organization_id: business.organization_id,
            documents: [
              {
                id: assetId,
                document_type: "passport",
                media_type: "image/png",
                byte_length: 4,
                created_at: "2026-11-01T00:00:00Z",
              },
            ],
          });
        if (path === "/api/v1/admin/kyc/pending") {
          expect(url.searchParams.get("organization_id")).toBe(
            business.organization_id,
          );
          expect(url.searchParams.get("limit")).toBe("50");
          return Response.json({
            cases: [
              {
                subject_id: subjectId,
                organization_id: business.organization_id,
                status: "pending_verification",
                revision: 2,
                document_count: 1,
                updated_at: "2026-11-01T00:00:00Z",
              },
            ],
          });
        }
        if (path === "/api/v1/admin/audit") {
          expect(url.searchParams.get("organization_id")).toBe(
            business.organization_id,
          );
          expect(url.searchParams.get("limit")).toBe("50");
          return Response.json({
            organization_id: business.organization_id,
            events: [
              {
                id: auditEventId,
                actor_type: "user",
                actor_id: business.user_id,
                action: "kyc.reviewed",
                resource_type: "kyc_case",
                resource_id: subjectId,
                scope_id: business.organization_id,
                request_id: "00000000-0000-4000-8000-000000000041",
                outcome: "success",
                details: { state: "verified", version: 3 },
                occurred_at: "2026-11-02T00:00:00Z",
              },
            ],
          });
        }
        if (path === `/api/v1/${providerAudience}/notifications` && init?.method === "GET")
          return Response.json(inbox);
        if (path === `/api/v1/${providerAudience}/identity-links/pending`)
          return Response.json({ items: [] });
        if (path === `/api/v1/${providerAudience}/identity-links/linked`)
          return Response.json({ items: [] });
        if (path.endsWith("/notifications/read-all")) {
          const updatedCount = inbox.items.filter((item) => item.read_at === null).length;
          inbox = {
            ...inbox,
            unread_count: 0,
            items: inbox.items.map((item) => ({
              ...item,
              read_at: item.read_at ?? "2026-11-03T00:00:00Z",
            })),
          };
          return Response.json({ updated_count: updatedCount });
        }
        if (path.includes("/notifications/") && path.endsWith("/read")) {
          const notificationId = path.split("/").at(-2);
          const readAt = "2026-11-03T00:00:00Z";
          inbox = {
            ...inbox,
            unread_count: inbox.items.filter((item) =>
              item.id === notificationId ? false : item.read_at === null,
            ).length,
            items: inbox.items.map((item) =>
              item.id === notificationId ? { ...item, read_at: readAt } : item,
            ),
          };
          return Response.json({ id: notificationId, read_at: readAt });
        }
        if (path.includes("/notifications/") && path.endsWith("/archive")) {
          const notificationId = path.split("/").at(-2);
          inbox = {
            ...inbox,
            items: inbox.items.filter((item) => item.id !== notificationId),
          };
          return Response.json({
            id: notificationId,
            archived_at: "2026-11-03T00:00:00Z",
          });
        }
        if (path === `/api/v1/admin/kyc/${subjectId}/review`) {
          expect(init?.method).toBe("POST");
          expect(JSON.parse(String(init?.body))).toEqual({
            decision: "verified",
            expected_revision: 2,
            reason_code: "documents_match",
          });
          kycStatus = "verified";
          kycRevision = 3;
          return Response.json({
            status: kycStatus,
            revision: kycRevision,
            organization_id: business.organization_id,
            documents: [
              {
                id: assetId,
                document_type: "passport",
                media_type: "image/png",
                byte_length: 4,
                created_at: "2026-11-01T00:00:00Z",
              },
            ],
          });
        }
        if (path === `/api/v1/kyc/admin/documents/${assetId}`)
          return new Response(new Uint8Array([137, 80, 78, 71]), {
            headers: { "Content-Type": "image/png", "Cache-Control": "no-store" },
          });
        if (path === "/api/v1/admin/invitations" && init?.method === "GET") {
          expect(new URL(String(input)).searchParams.get("organization_id")).toBe(
            groupId,
          );
          return Response.json({ invitations });
        }
        if (path === "/api/v1/admin/invitations" && init?.method === "POST") {
          expect(new Headers(init.headers).get("Idempotency-Key")).toBe(
            "10000000-0000-4000-8000-000000000001",
          );
          expect(JSON.parse(String(init.body))).toEqual({
            recipient_email: "member@example.test",
            target_role: "member",
            organization_id: groupId,
            expires_in_hours: 72,
          });
          invitations = [createdInvitation];
          return Response.json(createdInvitation, { status: 201 });
        }
        if (path === "/api/v1/admin/organizations" && init?.method === "POST") {
          expect(JSON.parse(String(init.body))).toEqual({
            kind: "branch",
            name: "North Branch",
            parent_id: business.organization_id,
          });
          expect(new Headers(init.headers).get("Idempotency-Key")).toMatch(/^[0-9a-f-]{36}$/i);
          return Response.json({
            id: "00000000-0000-4000-8000-000000000060",
            kind: "branch",
            name: "North Branch",
            parent_id: business.organization_id,
            state: "active",
            version: 1,
            contact_name: null,
            contact_email: null,
            contact_phone: null,
            contact_public: false,
          }, { status: 201 });
        }
        if (
          path === `/api/v1/admin/organizations/${groupId}` &&
          init?.method === "PATCH"
        ) {
          expect(JSON.parse(String(init.body))).toEqual({
            expected_version: 1,
            name: "Updated QA Group",
            contact_name: null,
            contact_email: null,
            contact_phone: null,
            contact_public: false,
          });
          expect(new Headers(init.headers).get("Idempotency-Key")).toMatch(/^[0-9a-f-]{36}$/i);
          return Response.json({
            id: groupId,
            kind: "group",
            name: "Updated QA Group",
            parent_id: business.organization_id,
            state: "active",
            version: 2,
            contact_name: null,
            contact_email: null,
            contact_phone: null,
            contact_public: false,
          });
        }
        if (
          path === "/api/v1/client/home" ||
          path === "/api/v1/admin/workspace"
        )
          return Response.json(workspace);
        if (path === `/api/v1/${providerAudience}/finance`)
          return Response.json(financeOverview);
        if (path === "/api/v1/admin/finance/policies" && init?.method === "GET")
          return Response.json({
            items: [
              {
                policy_id: "00000000-0000-4000-8000-000000000080",
                policy_type: "fee",
                version: 1,
                state: "published",
                effective_at: "2026-11-01T00:00:00Z",
                threshold_minor: "20000",
                rate_basis_points: 200,
                tiers: [],
              },
              {
                policy_id: "00000000-0000-4000-8000-000000000081",
                policy_type: "approval",
                version: 1,
                state: "published",
                effective_at: "2026-11-01T00:00:00Z",
                tiers: [{ minimum_amount_minor: "0", additional_approvals: 0 }],
              },
            ],
          });
        if (path === "/api/v1/client/community")
          return Response.json({
            cbo: { id: groupId, kind: "cbo", name: "Test CBO", parent_id: null },
            group: null,
            membership_state: "active",
            cbo_executive_office: clientExecutiveOffice,
            group_executive_office: null,
            member_directory_state: "not_in_group",
            members: [],
            next_cursor: null,
          });
        if (path === "/api/v1/admin/community")
          return Response.json({
            role: adminRoleOverride as "platform_admin" | "foundation_admin" | "branch_admin" | "cbo_admin" | "group_leader",
            scope: {
              id: business.organization_id,
              kind: adminRoleOverride === "cbo_admin" ? "cbo" : adminRoleOverride === "group_leader" ? "group" : "foundation",
              name: "Test Foundation",
              parent_id: null,
              state: "active",
              version: 1,
              contact_name: null,
              contact_email: null,
              contact_phone: null,
              contact_public: false,
            },
            organizations: workspace.organizations.filter(
              (organization) =>
                url.searchParams.get("kind") === null ||
                organization.kind === url.searchParams.get("kind"),
            ),
            next_cursor: null,
          });
        if (path === "/api/v1/admin/community/approvals") {
          expect(url.searchParams.get("organization_id")).toBe(business.organization_id);
          return Response.json({
            organization_id: business.organization_id,
            memberships: membershipApproved ? [] : [
              {
                membership_id: "00000000-0000-4000-8000-000000000070",
                display_name: "Persephone Member",
                organization_id: business.organization_id,
                organization_name: "Owned organization",
                decision_type: adminRoleOverride === "group_leader" ? "group_placement" : "cbo_admission",
                state: "pending",
                version: 1,
                starts_at: "2026-11-01T00:00:00Z",
              },
            ],
            next_cursor: null,
          });
        }
        if (path === "/api/v1/admin/community/approvals/00000000-0000-4000-8000-000000000070/decision") {
          expect(init?.method).toBe("POST");
          expect(JSON.parse(String(init?.body))).toEqual({ decision: "approve", expected_version: 1 });
          expect(new Headers(init?.headers).get("Idempotency-Key")).toBeTruthy();
          membershipApproved = true;
          return Response.json({ membership_id: "00000000-0000-4000-8000-000000000070", state: "active", version: 2 });
        }
        if (path === "/api/v1/admin/community/staff") {
          expect(url.searchParams.get("organization_id")).toBe(business.organization_id);
          expect(url.searchParams.get("limit")).toBe("50");
          return Response.json({
            organization_id: business.organization_id,
            assignments: [
              {
                assignment_id: "00000000-0000-4000-8000-000000000060",
                user_id: "00000000-0000-4000-8000-000000000061",
                display_name: "Ruth Staff",
                email: "ruth@example.test",
                organization_id: business.organization_id,
                organization_name: "Owned organization",
                role: "branch_admin",
                state: staffRevoked ? "revoked" : "active",
                version: staffRevoked ? 2 : 1,
                starts_at: "2026-11-01T00:00:00Z",
                expires_at: null,
              },
            ],
            next_cursor: null,
          });
        }
        if (path === "/api/v1/admin/community/staff/00000000-0000-4000-8000-000000000060/revoke") {
          expect(init?.method).toBe("POST");
          expect(JSON.parse(String(init?.body))).toEqual({ expected_version: 1 });
          expect(new Headers(init?.headers).get("Idempotency-Key")).toBeTruthy();
          staffRevoked = true;
          return Response.json({
            assignment_id: "00000000-0000-4000-8000-000000000060",
            user_id: "00000000-0000-4000-8000-000000000061",
            organization_id: business.organization_id,
            role: "branch_admin",
            state: "revoked",
            version: 2,
          });
        }
        if (path === "/api/v1/admin/community/people") {
          expect(url.searchParams.get("organization_id")).toBe(business.organization_id);
          expect(url.searchParams.get("limit")).toBe("50");
          return Response.json({
            organization_id: business.organization_id,
            memberships: [
              {
                membership_id: "00000000-0000-4000-8000-000000000070",
                display_name: "Nia Member",
                cbo_id: business.organization_id,
                group_id: null,
                organization_name: "Owned organization",
                state: membershipEnded ? "revoked" : "active",
                version: membershipEnded ? 2 : 1,
                starts_at: "2026-11-01T00:00:00Z",
                expires_at: null,
                executive_appointment_id: executiveOffice ? appointmentId : null,
                executive_office: executiveOffice,
                executive_version: executiveOffice ? 1 : null,
              },
            ],
            next_cursor: null,
          });
        }
        if (path === "/api/v1/admin/community/people/00000000-0000-4000-8000-000000000070/end") {
          expect(init?.method).toBe("POST");
          expect(JSON.parse(String(init?.body))).toEqual({ expected_version: 1 });
          expect(new Headers(init?.headers).get("Idempotency-Key")).toBeTruthy();
          membershipEnded = true;
          return Response.json({
            membership_id: "00000000-0000-4000-8000-000000000070",
            state: "revoked",
            version: 2,
          });
        }
        if (path === `/api/v1/admin/community/organizations/${business.organization_id}/executives/00000000-0000-4000-8000-000000000070`) {
          expect(init?.method).toBe("PUT");
          expect(JSON.parse(String(init?.body))).toEqual({
            office: "chairperson",
            expected_version: null,
          });
          expect(new Headers(init?.headers).get("Idempotency-Key")).toBeTruthy();
          executiveOffice = "chairperson";
          return Response.json({
            appointment_id: appointmentId,
            membership_id: "00000000-0000-4000-8000-000000000070",
            organization_id: business.organization_id,
            office: "chairperson",
            state: "active",
            version: 1,
          });
        }
        if (path === `/api/v1/admin/community/executives/${appointmentId}/demote`) {
          expect(init?.method).toBe("POST");
          expect(JSON.parse(String(init?.body))).toEqual({ expected_version: 1 });
          executiveOffice = null;
          return Response.json({
            appointment_id: appointmentId,
            membership_id: "00000000-0000-4000-8000-000000000070",
            organization_id: business.organization_id,
            office: "chairperson",
            state: "revoked",
            version: 2,
          });
        }
        throw new Error(`Unexpected dashboard request: ${path}`);
      },
    });
    function content(name: keyof Routes) {
      const Route = routes[name];
      if (!Route) throw new Error(`Missing test route: ${name}`);
      return (
        <MobileAppearanceProvider>
          <MobileSessionProvider
            audience={providerAudience}
            services={services}
          >
            <Route />
          </MobileSessionProvider>
        </MobileAppearanceProvider>
      );
    }
    const screen = await render(content(destination));
    return {
      screen,
      requests,
      queryStrings,
      navigate: (name: keyof Routes) => screen.rerender(content(name)),
    };
  }

  it("navigates all five tabs with the correct selected destination and opens notifications", async () => {
    const { screen, navigate, requests } = await mount();
    await waitFor(() =>
      expect(screen.getByRole("tab", { name: "Home screen" })).toBeTruthy(),
    );
    expect(
      screen.getAllByRole("tab").map((tab) => tab.props.accessibilityLabel),
    ).toEqual([
      "Home screen",
      "Finance screen",
      "Grow screen",
      "Community screen",
      "Settings screen",
    ]);
    for (const [tab, label, path] of [
      ["finance", "Finance", "/finance"],
      ["community", "Community", "/community"],
      ["grow", "Grow", "/grow"],
      ["settings", "Settings", "/settings"],
      ["home", "Home", audience === "client" ? "/member" : "/workspace"],
    ] as const) {
      await fireEvent.press(
        screen.getByRole("tab", { name: `${label} screen` }),
      );
      expect(replace).toHaveBeenLastCalledWith(path);
      await navigate(tab);
      await waitFor(() =>
        expect(
          screen.getByRole("tab", { name: `${label} screen` }).props
            .accessibilityState.selected,
        ).toBe(true),
      );
      if (tab === "community") {
        await waitFor(() =>
          expect(
            screen.getByText(
              audience === "client" ? "My membership" : "Branches",
            ),
          ).toBeTruthy(),
        );
      }
    }
    await fireEvent.press(
      screen.getByRole("button", { name: "Open notifications" }),
    );
    expect(replace).toHaveBeenLastCalledWith("/notifications");
    await navigate("notifications");
    await waitFor(() =>
      expect(screen.getByText("2 unread notifications")).toBeTruthy(),
    );
    expect(requests).toContain(`/api/v1/${audience}/notifications`);
    expect(
      screen.getByRole("tab", { name: "Settings screen" }).props
        .accessibilityState.selected,
    ).toBe(true);
    expect(
      requests.every((path) =>
        [
          "/api/v1/auth/session",
          audience === "client"
            ? "/api/v1/client/home"
            : "/api/v1/admin/workspace",
          `/api/v1/${audience}/finance`,
          ...(audience === "client"
            ? [
                "/api/v1/client/finance/transfer-destinations",
                "/api/v1/client/finance/requests",
              ]
            : []),
          `/api/v1/${audience}/community`,
          `/api/v1/${audience}/identity-links/pending`,
          `/api/v1/${audience}/identity-links/linked`,
          `/api/v1/${audience}/notifications`,
        ].includes(path),
      ),
    ).toBe(true);
  });

  it("shows finance policy controls only to a platform-granted Admin session", async () => {
    if (audience !== "admin") return;
    const { screen, requests } = await mount(
      "finance",
      "admin",
      false,
      "foundation_admin",
      null,
      true,
    );
    await waitFor(() =>
      expect(screen.getByText("Finance policy management")).toBeTruthy(),
    );
    expect(requests).toContain("/api/v1/admin/finance/policies");

    const ordinaryAdmin = await mount("finance", "admin");
    await waitFor(() =>
      expect(ordinaryAdmin.screen.getByText("Available balance")).toBeTruthy(),
    );
    expect(
      ordinaryAdmin.screen.queryByText("Finance policy management"),
    ).toBeNull();
    expect(ordinaryAdmin.requests).not.toContain("/api/v1/admin/finance/policies");
  });

  it("creates scoped Branch organizations and saves real organization changes", async () => {
    if (audience !== "admin") return;
    const { screen, requests } = await mount("community");
    await waitFor(() => expect(screen.getByRole("tab", { name: "Branches" })).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: "Add branch" }));
    await fireEvent.changeText(screen.getByPlaceholderText("branch name"), "North Branch");
    await fireEvent.press(screen.getByRole("button", { name: "Save organization" }));
    await waitFor(() => expect(requests).toContain("/api/v1/admin/organizations"));
    await waitFor(() => expect(screen.getByText("branch created.")).toBeTruthy());

    await fireEvent.press(screen.getByRole("tab", { name: "Groups" }));
    await fireEvent.press(screen.getByRole("button", { name: /QA Group/ }));
    await fireEvent.changeText(screen.getByPlaceholderText("Organization name"), "Updated QA Group");
    await fireEvent.press(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(screen.getByText("Organization details saved.")).toBeTruthy());
    expect(requests).toContain("/api/v1/admin/organizations/00000000-0000-4000-8000-000000000020");
  });

  it("lists and revokes authorized staff assignments from Admin Community", async () => {
    if (audience !== "admin") return;
    const { screen } = await mount("community");
    await waitFor(() => expect(screen.getByRole("tab", { name: "Staff" })).toBeTruthy());
    await fireEvent.press(screen.getByRole("tab", { name: "Staff" }));
    await waitFor(() => expect(screen.getByText("Ruth Staff")).toBeTruthy());
    expect(screen.getByText("ruth@example.test")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Revoke assignment" }));
    await waitFor(() => expect(screen.getByText("revoked", { exact: false })).toBeTruthy());
  });

  it("shows scoped people and ends a membership only from an authorized admin role", async () => {
    if (audience !== "admin") return;
    const { screen } = await mount("community");
    await waitFor(() => expect(screen.getByRole("tab", { name: "People" })).toBeTruthy());
    await fireEvent.press(screen.getByRole("tab", { name: "People" }));
    await waitFor(() => expect(screen.getByText("Nia Member")).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: "End membership" }));
    await fireEvent.press(screen.getByRole("button", { name: "Confirm end membership" }));
    await waitFor(() => expect(screen.getByText("revoked · Owned organization")).toBeTruthy());
  });

  it("approves a pending CBO admission through the saved role scoped queue", async () => {
    if (audience !== "admin") return;
    const { screen, requests } = await mount("community", "admin", false, "cbo_admin");
    await waitFor(() => expect(screen.getByRole("tab", { name: "Approvals" })).toBeTruthy());
    await fireEvent.press(screen.getByRole("tab", { name: "Approvals" }));
    await waitFor(() => expect(screen.getByText("Persephone Member")).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: "Approve" }));
    await fireEvent.press(screen.getByRole("button", { name: "Confirm approval" }));
    await waitFor(() => expect(screen.getByText("Membership approved and saved.")).toBeTruthy());
    expect(requests).toContain("/api/v1/admin/community/approvals");
    expect(requests).toContain("/api/v1/admin/community/approvals/00000000-0000-4000-8000-000000000070/decision");
  });

  it("lets a CBO Admin assign and demote a member executive office", async () => {
    if (audience !== "admin") return;
    const { screen, requests } = await mount("community", "admin", false, "cbo_admin");
    await waitFor(() => expect(screen.getByRole("tab", { name: "Members" })).toBeTruthy());
    await fireEvent.press(screen.getByRole("tab", { name: "Members" }));
    await waitFor(() => expect(screen.getByText("Nia Member")).toBeTruthy());
    await fireEvent.press(screen.getByRole("button", { name: "Appoint Chairperson" }));
    await fireEvent.press(screen.getByRole("button", { name: "Confirm appointment" }));
    await waitFor(() => expect(screen.getByText("Chairperson appointment saved.")).toBeTruthy());
    expect(screen.getByText("Executive · Chairperson")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Demote to ordinary member" }));
    await fireEvent.press(screen.getByRole("button", { name: "Confirm demotion" }));
    await waitFor(() => expect(screen.getByText("Executive office removed. The member remains an ordinary member.")).toBeTruthy());
    expect(requests).toContain(
      "/api/v1/admin/community/organizations/00000000-0000-4000-8000-000000000003/executives/00000000-0000-4000-8000-000000000070",
    );
  });

  it("shows a Client member's own executive office without changing the member audience", async () => {
    if (audience !== "client") return;
    const { screen } = await mount("community", "client", false, "foundation_admin", "chairperson");
    await waitFor(() => expect(screen.getByText("Community based organization")).toBeTruthy());
    expect(screen.getByText("Executive · Chairperson")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Appoint|Demote to ordinary member/ })).toBeNull();
  });

  it("opens Group Leaders on the role-specific Members tab", async () => {
    if (audience !== "admin") return;
    const { screen } = await mount("community", "admin", false, "group_leader");
    await waitFor(() =>
      expect(
        screen.getByRole("tab", { name: "Members" }).props.accessibilityState.selected,
      ).toBe(true),
    );
    expect(screen.queryByRole("tab", { name: "Branches" })).toBeNull();
  });

  it("shows the API-backed Finance overview, search controls and transaction details", async () => {
    const { screen, requests, queryStrings } = await mount("finance");
    await waitFor(() =>
      expect(screen.getByRole("tab", { name: "Finance screen" })).toBeTruthy(),
    );
    await waitFor(() => expect(screen.getByText("KES 200.00")).toBeTruthy());
    expect(screen.getByText("Past 30 days · In KES 23.00 · Out KES 12.00")).toBeTruthy();
    expect(screen.getByLabelText("Search transactions")).toBeTruthy();
    expect(screen.getByText("internal transfer settled")).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText("Search transactions"), "transfer");
    await fireEvent.press(screen.getByRole("button", { name: "Apply search" }));
    await waitFor(() =>
      expect(
        queryStrings.some((query) => {
          const params = new URLSearchParams(query);
          return params.get("search") === "transfer" && params.get("limit") === "50";
        }),
      ).toBe(true),
      { timeout: 1000 },
    );
    await fireEvent.press(screen.getByRole("button", { name: "Money in" }));
    await waitFor(() =>
      expect(
        queryStrings.some((query) => {
          const params = new URLSearchParams(query);
          return (
            params.get("search") === "transfer" &&
            params.get("direction") === "credit" &&
            params.get("limit") === "50"
          );
        }),
      ).toBe(true),
    );
    await fireEvent.press(screen.getByRole("button", { name: "Transaction details" }));
    expect(screen.getByText(/Transaction reference:/)).toBeTruthy();
    expect(screen.getByText("Activity: internal_transfer.settled")).toBeTruthy();
    if (audience === "client") {
      expect(
        screen.getByRole("button", {
          name: "Send. Transfer to your CBO or Group, or request organization approval.",
        }),
      ).toBeEnabled();
      for (const label of ["Request", "Deposit", "Withdraw"]) {
        expect(
          screen.getByRole("button", { name: `${label}. This action will be available when its payment flow is ready.` }),
        ).toBeDisabled();
      }
    } else {
      for (const label of ["Transfer", "Deposit", "Withdraw", "Approvals"]) {
        expect(
          screen.getByRole("button", {
            name: `${label}. This action will be available when its payment flow is ready.`,
          }),
        ).toBeDisabled();
      }
    }
    expect(requests).toContain(`/api/v1/${audience}/finance`);
  });

  it("connects grouped settings to real account and PIN destinations", async () => {
    const { screen, navigate } = await mount("settings");
    await waitFor(() =>
      expect(screen.getByRole("tab", { name: "Settings screen" })).toBeTruthy(),
    );
    await fireEvent.press(
      screen.getByRole("button", {
        name:
          audience === "client" ? "Account and privacy" : "Personal account",
      }),
    );
    expect(replace).toHaveBeenLastCalledWith("/account");
    await navigate("account");
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Manage identity documents" }),
      ).toBeTruthy(),
    );
    await navigate("settings");
    await fireEvent.press(screen.getByRole("button", { name: "Wallet PIN" }));
    expect(replace).toHaveBeenLastCalledWith("/wallet-pin");
    await navigate("wallet-pin");
    await waitFor(() =>
      expect(
        screen.getByLabelText("Authenticator code for PIN security"),
      ).toBeTruthy(),
    );
  });

  if (audience === "admin") {
    it("opens workspace switching from settings", async () => {
      const { screen } = await mount("settings");
      await waitFor(() =>
        expect(screen.getByRole("tab", { name: "Settings screen" })).toBeTruthy(),
      );
      await fireEvent.press(
        screen.getByRole("button", { name: "Switch workspace" }),
      );
      expect(replace).toHaveBeenLastCalledWith("/workspace-switcher");
    });

    it("opens scoped KYC review from settings only for authorized admins", async () => {
      const { screen } = await mount("settings");
      await waitFor(() =>
        expect(screen.getByRole("tab", { name: "Settings screen" })).toBeTruthy(),
      );
      await fireEvent.press(screen.getByRole("button", { name: "KYC review" }));
      expect(replace).toHaveBeenLastCalledWith("/kyc-review");
    });

    it("loads only scoped FastAPI audit events", async () => {
      const { screen } = await mount("settings");
      await waitFor(() =>
        expect(screen.getByRole("tab", { name: "Settings screen" })).toBeTruthy(),
      );
      await fireEvent.press(screen.getByRole("button", { name: "Audit trail" }));
      expect(replace).toHaveBeenLastCalledWith("/audit");
      const { screen: auditScreen, requests: auditRequests } = await mount("audit");
      await waitFor(() =>
        expect(auditScreen.getByText("kyc.reviewed")).toBeTruthy(),
      );
      expect(auditRequests).toContain("/api/v1/admin/audit");
      expect(auditScreen.getByText(/state: verified · version: 3/)).toBeTruthy();
    });

    it("reads and updates only the active audience notification inbox", async () => {
      const { screen, requests } = await mount("notifications");
      await waitFor(() =>
        expect(screen.getByText("2 unread notifications")).toBeTruthy(),
      );
      expect(screen.getByText("Your authenticator was enabled.")).toBeTruthy();
      expect(requests).toContain(`/api/v1/${audience}/notifications`);
      await fireEvent.press(screen.getAllByRole("button", { name: "Mark as read" })[0]!);
      await waitFor(() =>
        expect(screen.getByText("1 unread notifications")).toBeTruthy(),
      );
      await fireEvent.press(screen.getByRole("button", { name: "Mark all as read" }));
      await waitFor(() =>
        expect(screen.getByText("0 unread notifications")).toBeTruthy(),
      );
      expect(screen.queryByRole("button", { name: "Mark as read" })).toBeNull();
      expect(requests).toContain(`/api/v1/${audience}/notifications/read-all`);
      await fireEvent.press(screen.getAllByRole("button", { name: "Archive" })[0]!);
      await waitFor(() =>
        expect(screen.queryByText("Your authenticator was enabled.")).toBeNull(),
      );
      expect(requests).toContain(
        `/api/v1/${audience}/notifications/00000000-0000-4000-8000-000000000050/archive`,
      );
    });

    it("creates a Client invitation only through the authorized FastAPI scope", async () => {
      const { screen, navigate, requests } = await mount("settings");
      await waitFor(() =>
        expect(screen.getByRole("tab", { name: "Settings screen" })).toBeTruthy(),
      );
      await fireEvent.press(
        screen.getByRole("button", { name: "Invitation management" }),
      );
      expect(replace).toHaveBeenLastCalledWith("/invite-member");
      await navigate("invite-member");
      await waitFor(() =>
        expect(screen.getByLabelText("Invitee email address")).toBeTruthy(),
      );
      await fireEvent.press(screen.getByRole("button", { name: "QA Group" }));
      await fireEvent.changeText(
        screen.getByLabelText("Invitee email address"),
        "member@example.test",
      );
      await fireEvent.press(screen.getByRole("button", { name: "Create invitation" }));
      await waitFor(() =>
        expect(screen.getByText("member@example.test")).toBeTruthy(),
      );
      expect(requests).toContain("/api/v1/admin/invitations");
      expect(screen.queryByText(/invitation_proof|proof_token/i)).toBeNull();
    });

    it("loads a member case, previews its private document, and confirms a revisioned review", async () => {
      let onChange:
        | ((state: import("react-native").AppStateStatus) => void)
        | undefined;
      const listener = jest
        .spyOn(AppState, "addEventListener")
        .mockImplementation((type, callback) => {
          if (type === "change") onChange = callback;
          return { remove: jest.fn() };
        });
      const { screen, requests } = await mount("kyc-review");
      await waitFor(() =>
        expect(screen.getByRole("button", {
          name: "Open pending review for 00000000-0000-4000-8000-000000000010",
        })).toBeTruthy(),
      );
      await fireEvent.press(screen.getByRole("button", {
        name: "Open pending review for 00000000-0000-4000-8000-000000000010",
      }));
      await waitFor(() =>
        expect(requests).toContain(
          "/api/v1/admin/kyc/00000000-0000-4000-8000-000000000010",
        ),
      );
      await waitFor(() =>
        expect(screen.getByText(/Status: pending verification · revision 2/)).toBeTruthy(),
      );
      await fireEvent.press(screen.getByRole("button", { name: "View passport" }));
      await waitFor(() =>
        expect(screen.getByLabelText("Private identity document")).toBeTruthy(),
      );
      await fireEvent.press(
        screen.getByRole("button", { name: "Hide private document" }),
      );
      expect(screen.queryByLabelText("Private identity document")).toBeNull();
      await fireEvent.press(screen.getByRole("button", { name: "View passport" }));
      await waitFor(() =>
        expect(screen.getByLabelText("Private identity document")).toBeTruthy(),
      );
      await act(async () => onChange?.("background"));
      expect(screen.queryByLabelText("Private identity document")).toBeNull();
      await fireEvent.press(screen.getByRole("button", { name: "Verify documents" }));
      await fireEvent.press(
        screen.getByRole("button", { name: "Confirm review decision" }),
      );
      await waitFor(() =>
        expect(screen.getByText(/Status: verified · revision 3/)).toBeTruthy(),
      );
      listener.mockRestore();
    });
  }

  it("shows real own sessions and revokes a remote device without revoking this phone", async () => {
    const { screen, navigate, requests } = await mount("settings");
    await waitFor(() =>
      expect(screen.getByRole("tab", { name: "Settings screen" })).toBeTruthy(),
    );
    await fireEvent.press(
      screen.getByRole("button", { name: "Security and devices" }),
    );
    expect(replace).toHaveBeenLastCalledWith("/security");
    await navigate("security");
    await waitFor(() => expect(screen.getByText("This device")).toBeTruthy());
    expect(screen.getByText("Tablet")).toBeTruthy();
    await fireEvent.press(
      screen.getByRole("button", { name: "Revoke session" }),
    );
    await waitFor(() => expect(screen.getByText(/revoked ·/)).toBeTruthy());
    expect(requests).toContain(
      "/api/v1/auth/sessions/00000000-0000-4000-8000-000000000008/revoke",
    );
    expect(screen.getByText("This device")).toBeTruthy();
  });

  it.each([
    "home",
    "finance",
    "community",
    "grow",
    "settings",
    "security",
    "notifications",
    "account",
    "wallet-pin",
  ] as const)(
    "rejects a signed-out %s deep link before protected reads",
    async (destination) => {
      const { screen, requests } = await mount(destination, audience, true);
      await waitFor(() => expect(replace).toHaveBeenCalledWith("/welcome"));
      expect(screen.queryByRole("tab", { name: "Home screen" })).toBeNull();
      expect(requests).toEqual([]);
    },
  );

  it("rejects another audience's restored business session before reading its workspace", async () => {
    const { screen, requests } = await mount(
      "home",
      audience === "client" ? "admin" : "client",
    );
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/welcome"));
    expect(screen.queryByRole("tab", { name: "Home screen" })).toBeNull();
    expect(requests.filter((path) => path !== "/api/v1/auth/session")).toEqual(
      [],
    );
  });
}
