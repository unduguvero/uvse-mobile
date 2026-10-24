import { describe, expect, it, vi } from "vitest";
import type { PayoutScheduleSchema } from "@undugu/contracts";
import { createApiClient } from "./client";
import { createUnduguApi } from "./undugu";

describe("undugu domain api", () => {
  it("loads legal documents and uploads onboarding assets with idempotency", async () => {
    const requests: Array<{ init?: RequestInit; url: string }> = [];
    const api = createUnduguApi(
      createApiClient({
        baseUrl: "https://api.example.com",
        fetchImpl: async (input, init) => {
          const url = String(input);
          requests.push({ init, url });
          if (url.endsWith("/api/legal/documents/active")) {
            return Response.json({
              documents: [
                {
                  body: [],
                  content_hash: `sha256:${"a".repeat(64)}`,
                  effective_at: "2025-01-01T00:00:00Z",
                  id: "legalDocument-privacy-1",
                  kind: "privacy",
                  title: "Privacy Policy",
                  version: "1.0.0",
                },
                {
                  body: [],
                  content_hash: `sha256:${"b".repeat(64)}`,
                  effective_at: "2025-01-01T00:00:00Z",
                  id: "legalDocument-terms-1",
                  kind: "terms",
                  title: "Terms of Service",
                  version: "1.0.0",
                },
              ],
            });
          }
          if (url.endsWith("/assets")) {
            return Response.json(
              { kind: "avatar", status: "ready" },
              { status: 201 },
            );
          }
          return Response.json({
            access: "client-access",
            audience: "client",
            refresh: "client-refresh",
            user: { id: "member-user" },
          });
        },
      }),
    );

    await expect(api.getActiveLegalDocuments()).resolves.toMatchObject({
      documents: [{ kind: "privacy" }, { kind: "terms" }],
    });
    await api.uploadMemberOnboardingAsset(
      "avatar",
      new Blob(["image bytes"], { type: "image/png" }),
      "avatar.png",
      "onboarding-upload-key",
    );
    const uploadBody = requests[1]?.init?.body;
    expect(uploadBody).toBeInstanceOf(FormData);
    if (!(uploadBody instanceof FormData)) {
      throw new Error("Expected onboarding upload to use multipart FormData.");
    }
    expect(uploadBody.get("kind")).toBe("avatar");
    expect(new Headers(requests[1]?.init?.headers).get("Idempotency-Key")).toBe(
      "onboarding-upload-key",
    );

    await api.completeMemberOnboarding(
      [
        {
          accepted: true,
          content_hash: `sha256:${"a".repeat(64)}`,
          kind: "privacy",
          version: "1.0.0",
        },
        {
          accepted: true,
          content_hash: `sha256:${"b".repeat(64)}`,
          kind: "terms",
          version: "1.0.0",
        },
      ],
      "onboarding-completion-key",
    );
    expect(JSON.parse(String(requests[2]?.init?.body))).toHaveProperty(
      "legal_consents",
    );
    expect(new Headers(requests[2]?.init?.headers).get("Idempotency-Key")).toBe(
      "onboarding-completion-key",
    );
  });

  it("uses the restricted onboarding routes and generated request contracts", async () => {
    const requests: Array<{ url: string; method: string; body: string }> = [];
    const client = createApiClient({
      baseUrl: "https://api.example.com",
      fetchImpl: async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        requests.push({
          url,
          method: init?.method ?? "GET",
          body: typeof init?.body === "string" ? init.body : "",
        });
        if (url.endsWith("/api/users/auth/invitations/accept")) {
          return Response.json({ temp_token: "claim-token", message: "Check email" });
        }
        if (url.endsWith("/api/client/onboarding/verify-registration")) {
          return Response.json({
            access: "onboarding-access",
            refresh: "onboarding-refresh",
            audience: "onboarding",
            assignments: [],
            selected_assignment_id: null,
            user: {
              id: "member-1",
              email: "member@example.com",
              username: "member",
              role: "member",
              date_joined: "2026-01-01T00:00:00Z",
              is_active: true,
            },
          });
        }
        if (url.endsWith("/api/client/onboarding/resend-verification")) {
          return Response.json({ message: "A new verification code was sent." });
        }
        if (url.endsWith("/api/client/onboarding/status")) {
          return Response.json({
            email_verified: true,
            membership_status: "pending",
            profile: { first_name: null, middle_name: null, last_name: null, phone: null, dob: null, gender: null },
          });
        }
        if (url.endsWith("/api/client/onboarding/profile")) {
          return Response.json({ first_name: "Miriam", phone: "+254712345678" });
        }
        if (url.endsWith("/api/client/onboarding/refresh")) {
          return Response.json({ access: "rotated", refresh: "rotated-refresh", audience: "onboarding" });
        }
        if (url.endsWith("/api/client/onboarding/logout")) {
          return Response.json({ message: "Logged out" });
        }
        return Response.json({ detail: "unexpected route" }, { status: 404 });
      },
    });
    const api = createUnduguApi(client);

    await expect(api.acceptMemberInvitation({
      token: "invite-token",
      email: "member@example.com",
      username: "member",
      password: "secret",
    })).resolves.toMatchObject({ temp_token: "claim-token" });
    await expect(api.resendMemberInvitationVerification({
      temp_token: "claim-token",
    })).resolves.toMatchObject({ message: "A new verification code was sent." });
    await expect(api.verifyMemberInvitation({
      temp_token: "claim-token",
      code: "123456",
    })).resolves.toMatchObject({
      kind: "onboarding",
      tokens: { accessToken: "onboarding-access", refreshToken: "onboarding-refresh" },
    });
    await expect(api.getMemberOnboardingStatus()).resolves.toMatchObject({
      membership_status: "pending",
    });
    await expect(api.updateMemberOnboardingProfile({
      first_name: "Miriam",
      phone: "+254712345678",
    })).resolves.toMatchObject({ first_name: "Miriam" });
    await expect(api.refreshMemberOnboarding("onboarding-refresh")).resolves.toMatchObject({
      audience: "onboarding",
    });
    await expect(api.logoutMemberOnboarding({
      refresh: "rotated-refresh",
      all_sessions: false,
    })).resolves.toMatchObject({ message: "Logged out" });

    expect(requests.map(({ url, method }) => [method, url])).toEqual([
      ["POST", "https://api.example.com/api/users/auth/invitations/accept"],
      ["POST", "https://api.example.com/api/client/onboarding/resend-verification"],
      ["POST", "https://api.example.com/api/client/onboarding/verify-registration"],
      ["GET", "https://api.example.com/api/client/onboarding/status"],
      ["PATCH", "https://api.example.com/api/client/onboarding/profile"],
      ["POST", "https://api.example.com/api/client/onboarding/refresh"],
      ["POST", "https://api.example.com/api/client/onboarding/logout"],
    ]);
    expect(requests[4]?.body).toBe(JSON.stringify({ first_name: "Miriam", phone: "+254712345678" }));
  });

  it("redeems invitation codes only through the role-specific onboarding routes", async () => {
    const requests: Array<{ url: string; method: string; body: string }> = [];
    const client = createApiClient({
      baseUrl: "https://api.example.com",
      fetchImpl: async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        requests.push({
          url,
          method: init?.method ?? "GET",
          body: typeof init?.body === "string" ? init.body : "",
        });
        if (url.endsWith("/invitations/redeem")) {
          return Response.json({
            message: "Invitation verified.",
            state: "registration_required",
          });
        }
        if (url.endsWith("/invitations/accept-code")) {
          return Response.json({
            message: "Check your email.",
            temp_token: "onboarding-temp-token",
          });
        }
        return Response.json({ detail: "unexpected route" }, { status: 404 });
      },
    });
    const api = createUnduguApi(client);
    const codePayload = {
      code: "ABCD2345EFGH",
      email: "invitee@example.test",
    };

    await expect(api.redeemMemberInvitationCode(codePayload)).resolves.toMatchObject({
      state: "registration_required",
    });
    await expect(api.acceptStaffInvitationWithCode({
      ...codePayload,
      password: "member-test-password",
      username: "invitee",
    })).resolves.toMatchObject({ temp_token: "onboarding-temp-token" });

    expect(requests.map(({ url, method }) => [method, url])).toEqual([
      ["POST", "https://api.example.com/api/users/auth/invitations/redeem"],
      ["POST", "https://api.example.com/api/admin/onboarding/invitations/accept-code"],
    ]);
    expect(JSON.parse(requests[1]?.body ?? "{}")).toEqual({
      ...codePayload,
      password: "member-test-password",
      username: "invitee",
    });
  });

  it("classifies backend login device verification challenges by HTTP status", async () => {
    const client = createApiClient({
      baseUrl: "https://api.example.com",
      fetchImpl: async () =>
        Response.json(
          { verification_token: "device-token", message: "Verify this device" },
          { status: 202 },
        ),
    });
    const api = createUnduguApi(client);

    await expect(
      api.login({
        email: "member@example.com",
        password: "secret",
        user_agent: "test-agent",
      }),
    ).resolves.toEqual({
      kind: "device_verification_required",
      message: "Verify this device",
      verificationToken: "device-token",
    });
  });

  it("creates Admin invitations through the Admin auth route", async () => {
    const requests: Array<{ url: string; method: string }> = [];
    const client = createApiClient({
      baseUrl: "https://api.example.com",
      fetchImpl: async (input: RequestInfo | URL, init?: RequestInit) => {
        requests.push({
          url: String(input),
          method: init?.method ?? "GET",
        });
        return Response.json({
          id: "00000000-0000-4000-8000-000000000001",
          recipient_email: "member@example.test",
          target_role: "member",
          scope_type: "cbo",
          scope_object_id: "cbo-1",
          status: "pending",
          delivery_status: "delivered",
          referrer_profile_id: null,
          expires_at: "2026-01-01T00:00:00Z",
          correlation_id: "00000000-0000-4000-8000-000000000002",
        });
      },
    });
    const api = createUnduguApi(client);

    await expect(
      api.createOnboardingInvitation({
        email: "member@example.test",
        target_role: "member",
        scope_type: "cbo",
        scope_id: "cbo-1",
      }),
    ).resolves.toMatchObject({
      recipient_email: "member@example.test",
      scope_type: "cbo",
      scope_object_id: "cbo-1",
    });

    expect(requests).toEqual([
      {
        url: "https://api.example.com/api/admin/auth/invitations",
        method: "POST",
      },
    ]);
  });

  it("uses fixed Client and Admin auth route families", async () => {
    const requests: string[] = [];
    const client = createApiClient({
      baseUrl: "https://api.example.com",
      fetchImpl: async (input: RequestInfo | URL) => {
        const url = String(input);
        requests.push(url);

        if (url.endsWith("/api/client/auth/login")) {
          return Response.json(
            {
              temp_token: "client-challenge",
              message: "Verify sign in",
              audience: "client",
            },
            { status: 203 },
          );
        }

        if (url.endsWith("/api/client/auth/verify-login-2fa")) {
          return Response.json({
            access: "client-access",
            refresh: "client-refresh",
            audience: "client",
            assignments: [],
            selected_assignment_id: null,
            user: {
              id: "client-user",
              email: "member@example.com",
              username: "member",
              role: "member",
              date_joined: "2026-01-01T00:00:00Z",
              is_active: true,
            },
          });
        }

        if (url.endsWith("/api/client/auth/refresh")) {
          return Response.json({
            access: "rotated-client-access",
            refresh: "rotated-client-refresh",
            audience: "client",
          });
        }

        return Response.json({ message: "Logged out" });
      },
    });
    const api = createUnduguApi(client);

    await expect(
      api.loginForAudience("client", {
        email: "member@example.com",
        password: "secret",
        user_agent: "client-test",
      }),
    ).resolves.toMatchObject({
      kind: "two_factor_required",
      tempToken: "client-challenge",
    });
    await api.verifyLogin2FAForAudience("client", {
      code: "123456",
      temp_token: "client-challenge",
    });
    await api.refreshTokensForAudience("client", "client-refresh");
    await api.logoutForAudience("admin", { refresh: "admin-refresh" });

    expect(requests).toEqual([
      "https://api.example.com/api/client/auth/login",
      "https://api.example.com/api/client/auth/verify-login-2fa",
      "https://api.example.com/api/client/auth/refresh",
      "https://api.example.com/api/admin/auth/logout",
    ]);
  });

  it("uses audience-scoped MFA onboarding endpoints", async () => {
    const requests: Array<{ method: string; url: string }> = [];
    const client = createApiClient({
      baseUrl: "https://api.example.com",
      fetchImpl: async (input: RequestInfo | URL, init?: RequestInit) => {
        requests.push({
          method: init?.method ?? "GET",
          url: String(input),
        });
        return Response.json({});
      },
    });
    const api = createUnduguApi(client);

    await api.getSecuritySetupStatus("client");
    await api.setupMfaFactor("client", { factor_type: "totp" });
    await api.saveMfaPreferences("admin", {
      factor_id: "factor-1",
      local_biometrics_enabled: false,
    });
    await api.setPersonalWalletPin("admin", {
      pin: "123456",
      pin_confirmation: "123456",
    });
    await api.generateRecoveryCodes("client");
    await api.completeSecurityOnboarding("client", {
      acknowledged_recovery_codes: true,
    });

    expect(requests).toEqual([
      {
        method: "GET",
        url: "https://api.example.com/api/client/onboarding/security/status",
      },
      {
        method: "POST",
        url: "https://api.example.com/api/client/onboarding/security/setup-mfa",
      },
      {
        method: "POST",
        url: "https://api.example.com/api/admin/onboarding/security/preferences",
      },
      {
        method: "POST",
        url: "https://api.example.com/api/admin/onboarding/security/wallet-pin",
      },
      {
        method: "POST",
        url: "https://api.example.com/api/client/onboarding/security/generate-recovery-codes",
      },
      {
        method: "POST",
        url: "https://api.example.com/api/client/onboarding/security/complete",
      },
    ]);
  });

  it("uses the scoped mobile onboarding, member, and Admin workspace APIs", async () => {
    const requests: Array<{
      body: string;
      headers: Headers;
      method: string;
      url: string;
    }> = [];
    const client = createApiClient({
      baseUrl: "https://api.example.com",
      fetchImpl: async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        requests.push({
          body: typeof init?.body === "string" ? init.body : "",
          headers: new Headers(init?.headers),
          method: init?.method ?? "GET",
          url,
        });
        if (url.endsWith("/api/client/onboarding/complete")) {
          return Response.json({
            access: "client-access",
            audience: "client",
            refresh: "client-refresh",
            user: { id: "member-user" },
          });
        }
        if (url.endsWith("/api/client/member/me")) {
          return Response.json({
            membership: {
              cbo: { id: "cbo-1", name: "Community" },
              id: "membership-1",
              status: "active",
            },
            profile: { first_name: "Miriam", last_name: "Member" },
            profile_id: "profile-1",
          });
        }
        if (url.endsWith("/api/admin/workspaces/current")) {
          return Response.json({
            assignments: [{
              assignment_id: "assignment-1",
              created_at: "2026-10-21T00:00:00Z",
              role: "cbo_admin",
              scope_id: "cbo-1",
              scope_name: "Community",
              scope_type: "cbo",
              start_date: "2026-10-21",
            }],
            selected_assignment_id: "assignment-1",
          });
        }
        if (url.endsWith("/api/admin/workspaces/select")) {
          return Response.json({
            assignments: [],
            selected_assignment_id: "assignment-1",
          });
        }
        if (url.includes("/eligible-candidates")) {
          return Response.json({ count: 0, page: 2, page_size: 5, results: [] });
        }
        if (url.endsWith("/approve")) {
          return Response.json({ id: "approval-1" }, { status: 201 });
        }
        if (url.endsWith("/api/admin/auth/invitations")) {
          return Response.json({
            correlation_id: "invitation-1",
            delivery_status: "delivered",
            expires_at: "2026-10-28T00:00:00Z",
            id: "invitation-1",
            recipient_email: "member@example.test",
            referrer_profile_id: null,
            scope_object_id: "cbo-1",
            scope_type: "cbo",
            status: "pending",
            target_role: "member",
          }, { status: 201 });
        }
        return Response.json({ detail: "unexpected route" }, { status: 404 });
      },
    });
    const api = createUnduguApi(client);

    await expect(api.completeMemberOnboarding(
      [
        {
          accepted: true,
          content_hash: `sha256:${"a".repeat(64)}`,
          kind: "privacy",
          version: "1.0.0",
        },
        {
          accepted: true,
          content_hash: `sha256:${"b".repeat(64)}`,
          kind: "terms",
          version: "1.0.0",
        },
      ],
      "onboarding-completion-key",
    )).resolves.toMatchObject({
      kind: "authenticated",
      tokens: {
        accessToken: "client-access",
        refreshToken: "client-refresh",
      },
    });
    await expect(api.getClientMemberSelf()).resolves.toMatchObject({
      membership: { status: "active" },
      profile_id: "profile-1",
    });
    await expect(api.getAdminWorkspaceContext()).resolves.toMatchObject({
      selected_assignment_id: "assignment-1",
    });
    await api.selectAdminWorkspace("assignment-1", "step-up-grant");
    const selectionRequest = requests.at(-1);
    expect(selectionRequest).toMatchObject({
      body: JSON.stringify({ assignment_id: "assignment-1" }),
      method: "POST",
      url: "https://api.example.com/api/admin/workspaces/select",
    });
    expect(selectionRequest?.headers.get("x-step-up-token")).toBe(
      "step-up-grant",
    );
    await expect(api.getAdminMobileMembershipCandidates("cbo/1", {
      page: 2,
      pageSize: 5,
      query: " Miriam ",
    })).resolves.toMatchObject({ count: 0, page: 2 });
    await api.approveAdminMobileCboMembership(
      "cbo/1",
      {
        invitation_correlation_id: "invitation-1",
        profile_id: "profile-1",
      },
      "00000000-0000-4000-8000-000000000001",
    );
    await expect(api.createOnboardingInvitation({
      email: "member@example.test",
      scope_id: "cbo-1",
      scope_type: "cbo",
      target_role: "member",
    })).resolves.toMatchObject({
      delivery_status: "delivered",
      scope_object_id: "cbo-1",
    });

    expect(requests.map(({ method, url }) => [method, url])).toEqual([
      ["POST", "https://api.example.com/api/client/onboarding/complete"],
      ["GET", "https://api.example.com/api/client/member/me"],
      ["GET", "https://api.example.com/api/admin/workspaces/current"],
      ["POST", "https://api.example.com/api/admin/workspaces/select"],
      [
        "GET",
        "https://api.example.com/api/admin/memberships/cbos/cbo%2F1/eligible-candidates?q=Miriam&page=2&page_size=5",
      ],
      ["POST", "https://api.example.com/api/admin/memberships/cbos/cbo%2F1/approve"],
      ["POST", "https://api.example.com/api/admin/auth/invitations"],
    ]);
    expect(requests[5]?.headers.get("Idempotency-Key")).toBe(
      "00000000-0000-4000-8000-000000000001",
    );
    expect(requests[5]?.body).toBe(JSON.stringify({
      invitation_correlation_id: "invitation-1",
      profile_id: "profile-1",
    }));
    expect(requests[6]?.body).toBe(JSON.stringify({
      email: "member@example.test",
      scope_id: "cbo-1",
      scope_type: "cbo",
      target_role: "member",
    }));
  });

  it("aggregates the authenticated client dashboard from real backend endpoints", async () => {
    const requestedUrls: string[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      requestedUrls.push(url);

      if (url.endsWith("/api/users/profiles/me")) {
        return Response.json({
          id: "user-1",
          email: "member@example.com",
          username: "member",
          role: "member",
          date_joined: "2026-01-01T00:00:00Z",
          is_active: true,
        });
      }

      if (url.endsWith("/api/wallets/profile/wallets")) {
        return Response.json([
          { name: "GENERAL", balance: { amount: 1200, currency: "KES" } },
        ]);
      }

      if (url.includes("/api/wallets/profile/general/transactions")) {
        return Response.json({
          items: [
            {
              internal_ref: "TXN-1",
              amount: { amount: 300, currency: "KES" },
              transaction_type: "deposit",
              status: "completed",
            },
          ],
          count: 1,
        });
      }

      if (url.endsWith("/api/helpdesk/tickets/me")) {
        return Response.json([
          { ticket_id: "HD-1", subject: "Support", status: "open" },
        ]);
      }

      if (url.endsWith("/api/helpdesk/dashboard/stats")) {
        return Response.json({
          total_tickets: 1,
          open_tickets: 1,
          resolved_tickets: 0,
        });
      }

      if (url.endsWith("/api/finance/mgr/me/mgr-cycles")) {
        return Response.json([{ status: "active", schedule: "weekly" }]);
      }

      if (url.endsWith("/api/analytics/stats")) {
        return Response.json({
          total_users: 20,
          new_users_last_24h: 2,
          online_users: 5,
        });
      }

      return Response.json({ detail: "unexpected" }, { status: 404 });
    });
    const api = createUnduguApi(
      createApiClient({
        baseUrl: "https://api.example.com",
        fetchImpl: fetchMock,
      }),
    );

    await expect(api.getClientDashboardSummary()).resolves.toMatchObject({
      analytics: { online_users: 5, total_users: 20 },
      helpdesk: { tickets: [{ ticket_id: "HD-1" }] },
      transactions: [{ internal_ref: "TXN-1" }],
      user: { role: "member" },
      wallets: [{ balance: { amount: 1200 } }],
    });
    expect(requestedUrls).toEqual(
      expect.arrayContaining([
        "https://api.example.com/api/users/profiles/me",
        "https://api.example.com/api/wallets/profile/wallets",
        "https://api.example.com/api/wallets/profile/general/transactions?page=1&page_size=5",
        "https://api.example.com/api/helpdesk/tickets/me",
        "https://api.example.com/api/helpdesk/dashboard/stats",
        "https://api.example.com/api/finance/mgr/me/mgr-cycles",
        "https://api.example.com/api/analytics/stats",
      ]),
    );
  });

  it("fetches backend-authorized Client and Admin Home snapshots", async () => {
    const requestedUrls: string[] = [];
    const api = createUnduguApi(
      createApiClient({
        baseUrl: "https://api.example.test",
        fetchImpl: async (input: RequestInfo | URL) => {
          const url = String(input);
          requestedUrls.push(url);
          return Response.json({ source: "backend" });
        },
      }),
    );

    await expect(api.getClientHomeDashboard()).resolves.toEqual({
      source: "backend",
    });
    await expect(api.getAdminHomeDashboard()).resolves.toEqual({
      source: "backend",
    });
    expect(requestedUrls).toEqual([
      "https://api.example.test/api/client/member/home",
      "https://api.example.test/api/admin/workspaces/home",
    ]);
  });

  it("fetches personal transaction detail through the owner-scoped profile route", async () => {
    const requests: string[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      requests.push(String(input));
      return Response.json({
        id: "transaction-1",
        internal_ref: "TXN-1",
        amount: { amount: 250, currency: "KES" },
        transaction_type: "deposit",
        status: "completed",
        linked_records: [
          { id: "request-1", type: "money_request", status: "approved" },
        ],
        can_report_problem: true,
      });
    });
    const api = createUnduguApi(
      createApiClient({
        baseUrl: "https://api.example.com",
        fetchImpl: fetchMock,
      }),
    );

    await expect(
      api.getProfileTransaction("transaction 1"),
    ).resolves.toMatchObject({
      can_report_problem: true,
      id: "transaction-1",
      linked_records: [{ type: "money_request" }],
    });
    expect(requests).toEqual([
      "https://api.example.com/api/wallets/profile/general/transactions/transaction%201",
    ]);
  });

  it("searches scoped loan guarantor candidates", async () => {
    const requests: string[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      requests.push(String(input));
      return Response.json([
        {
          profile_id: "profile-1",
          username: "alice_guarantor",
          display_name: "Alice Guarantor",
          masked_email: "a***@example.com",
          masked_phone: "***1222",
          group_id: "grp-1",
          group_name: "Loan Group",
        },
      ]);
    });
    const api = createUnduguApi(
      createApiClient({
        baseUrl: "https://api.example.com",
        fetchImpl: fetchMock,
      }),
    );

    await expect(
      api.searchLoanGuarantorCandidates("Alice Guarantor"),
    ).resolves.toMatchObject([
      { profile_id: "profile-1", masked_email: "a***@example.com" },
    ]);
    expect(requests).toEqual([
      "https://api.example.com/api/finance/loans/guarantor-candidates?q=Alice%20Guarantor",
    ]);
  });

  it("calls member loan workflow endpoints", async () => {
    const requests: Array<{ body?: unknown; method: string; url: string }> = [];
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        requests.push({
          body:
            typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
          method: init?.method ?? "GET",
          url: String(input),
        });

        return Response.json({ ok: true });
      },
    );
    const api = createUnduguApi(
      createApiClient({
        baseUrl: "https://api.example.com",
        fetchImpl: fetchMock,
      }),
    );

    await api.listLoanProducts();
    await api.listMyLoanApplications();
    await api.createLoanApplication({
      amount_requested: 1000,
      duration_months: 6,
      guarantor_profile_ids: ["profile-2"],
      loan_product_id: "loan-product-1",
      purpose: "School fees",
    });
    await api.updateLoanApplication("application 1", {
      amount_requested: 1200,
      duration_months: 8,
      purpose: "Updated school fees",
    });
    await api.submitLoanApplication("application 1");
    await api.listMyGuaranteeRequests();
    await api.respondToGuaranteeRequest("guarantee 1", {
      is_approved: true,
      message: "I can guarantee this loan.",
    });
    await api.listMyLoans();
    await api.getLoanDetails("loan 1");
    await api.listLoanRepayments("loan 1");

    expect(requests).toEqual([
      {
        body: undefined,
        method: "GET",
        url: "https://api.example.com/api/finance/loans/products",
      },
      {
        body: undefined,
        method: "GET",
        url: "https://api.example.com/api/finance/loans/applications/me",
      },
      {
        body: {
          amount_requested: 1000,
          duration_months: 6,
          guarantor_profile_ids: ["profile-2"],
          loan_product_id: "loan-product-1",
          purpose: "School fees",
        },
        method: "POST",
        url: "https://api.example.com/api/finance/loans/applications",
      },
      {
        body: {
          amount_requested: 1200,
          duration_months: 8,
          purpose: "Updated school fees",
        },
        method: "PUT",
        url: "https://api.example.com/api/finance/loans/applications/application%201",
      },
      {
        body: {},
        method: "POST",
        url: "https://api.example.com/api/finance/loans/applications/application%201/submit",
      },
      {
        body: undefined,
        method: "GET",
        url: "https://api.example.com/api/finance/loans/guarantees/me",
      },
      {
        body: { is_approved: true, message: "I can guarantee this loan." },
        method: "POST",
        url: "https://api.example.com/api/finance/loans/guarantees/guarantee%201/respond",
      },
      {
        body: undefined,
        method: "GET",
        url: "https://api.example.com/api/finance/loans/loans/me",
      },
      {
        body: undefined,
        method: "GET",
        url: "https://api.example.com/api/finance/loans/loans/loan%201",
      },
      {
        body: undefined,
        method: "GET",
        url: "https://api.example.com/api/finance/loans/loans/loan%201/repayments",
      },
    ]);
  });

  it("lists member savings products and accounts through finance endpoints", async () => {
    const requests: string[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      requests.push(String(input));

      if (String(input).endsWith("/api/finance/savings/savings-products")) {
        return Response.json([
          {
            created_at: "2026-06-01T00:00:00Z",
            id: "product-1",
            minimum_balance: { amount: 100, currency: "KES" },
            monthly_fee: { amount: 0, currency: "KES" },
            name: "Member Savings",
            updated_at: "2026-06-01T00:00:00Z",
          },
        ]);
      }

      return Response.json([
        {
          account_number: "SAV-001",
          account_type: {
            created_at: "2026-06-01T00:00:00Z",
            minimum_balance: { amount: 100, currency: "KES" },
            monthly_fee: { amount: 0, currency: "KES" },
            name: "Member Savings",
            updated_at: "2026-06-01T00:00:00Z",
          },
          balance: { amount: 500, currency: "KES" },
          created_at: "2026-06-01T00:00:00Z",
          id: "savings-1",
          profile: {},
          updated_at: "2026-06-01T00:00:00Z",
        },
      ]);
    });
    const api = createUnduguApi(
      createApiClient({
        baseUrl: "https://api.example.com",
        fetchImpl: fetchMock,
      }),
    );

    await expect(api.listSavingsProducts()).resolves.toHaveLength(1);
    await expect(api.listMySavingsAccounts()).resolves.toHaveLength(1);
    expect(requests).toEqual([
      "https://api.example.com/api/finance/savings/savings-products",
      "https://api.example.com/api/finance/savings/savings-accounts/me",
    ]);
  });

  it("lists fixed deposit products and member deposits through finance endpoints", async () => {
    const requests: string[] = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      requests.push(String(input));

      if (
        String(input).endsWith("/api/finance/savings/fixed-deposit-products")
      ) {
        return Response.json([
          {
            created_at: "2026-06-01T00:00:00Z",
            id: "fixed-product-1",
            minimum_amount: { amount: 500, currency: "KES" },
            name: "Three Month Fixed",
            term_months: 3,
            updated_at: "2026-06-01T00:00:00Z",
          },
        ]);
      }

      return Response.json([
        {
          created_at: "2026-06-01T00:00:00Z",
          deposit_type: {
            created_at: "2026-06-01T00:00:00Z",
            minimum_amount: { amount: 500, currency: "KES" },
            name: "Three Month Fixed",
            term_months: 3,
            updated_at: "2026-06-01T00:00:00Z",
          },
          id: "fixed-deposit-1",
          maturity_date: "2026-09-01",
          principal_amount: { amount: 500, currency: "KES" },
          profile: {},
          updated_at: "2026-06-01T00:00:00Z",
          withdrawal_calculation: {},
          withdrawal_quote: {
            early_penalty: { amount: 0, currency: "KES" },
            early_penalty_method: "none",
            early_withdrawal_allowed: true,
            earning_months: "3",
            gross_interest: { amount: 25, currency: "KES" },
            is_early: false,
            net_proceeds: { amount: 525, currency: "KES" },
            principal: { amount: 500, currency: "KES" },
            withholding_tax: { amount: 0, currency: "KES" },
          },
        },
      ]);
    });
    const api = createUnduguApi(
      createApiClient({
        baseUrl: "https://api.example.com",
        fetchImpl: fetchMock,
      }),
    );

    await expect(api.listFixedDepositProducts()).resolves.toHaveLength(1);
    await expect(api.listMyFixedDeposits()).resolves.toHaveLength(1);
    expect(requests).toEqual([
      "https://api.example.com/api/finance/savings/fixed-deposit-products",
      "https://api.example.com/api/finance/savings/fixed-deposits/me",
    ]);
  });

  it("returns the typed MGR payout schedule envelope", async () => {
    const requests: string[] = [];
    const expectedSchedule: PayoutScheduleSchema = {
      cycle_id: "cycle-1",
      payouts: [
        {
          full_name: "Amina Member",
          payout_date: "2026-08-03",
          position: 1,
          profile_id: "profile-1",
          user_id: "user-1",
          username: "amina",
        },
      ],
      schedule: "weekly",
      start_date: "2026-08-03",
    };
    const api = createUnduguApi(
      createApiClient({
        baseUrl: "https://api.example.com",
        fetchImpl: async (input) => {
          requests.push(String(input));
          return Response.json(expectedSchedule);
        },
      }),
    );

    const schedule: PayoutScheduleSchema =
      await api.getPayoutSchedule("cycle 1");

    expect(schedule.payouts).toEqual(expectedSchedule.payouts);
    expect(requests).toEqual([
      "https://api.example.com/api/finance/mgr/mgr-cycles/cycle%201/payout-schedule",
    ]);
  });

  it("uses audience-scoped IAM APIs and binds PIN changes to step-up grants", async () => {
    const requests: Array<{
      body?: unknown;
      headers: Headers;
      method: string;
      url: string;
    }> = [];
    const api = createUnduguApi(
      createApiClient({
        baseUrl: "https://api.example.com",
        fetchImpl: async (input, init) => {
          requests.push({
            body:
              typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
            headers: new Headers(init?.headers),
            method: init?.method ?? "GET",
            url: String(input),
          });
          return Response.json({ ok: true });
        },
      }),
    );

    await api.registerTrustedPushDevice("admin", {
      platform: "android",
      push_token: "ExpoPushToken[test-device]",
    });
    await api.createNumberMatchingChallenge("admin", {
      operation: "wallet.pin.change",
    });
    await api.getNumberMatchingChallengeStatus("admin", "challenge/1");
    await api.verifyStepUp("admin", {
      password: "account-password",
      scope: "wallet.pin.change",
      totp_code: "123456",
    });
    await api.changePersonalWalletPin(
      "admin",
      {
        current_pin: "123456",
        pin: "654321",
        pin_confirmation: "654321",
      },
      "step-up-secret",
    );
    await api.requestWalletPinReset("admin", {
      password: "account-password",
      totp_code: "123456",
    });
    await api.confirmWalletPinReset("admin", {
      pin: "654321",
      pin_confirmation: "654321",
      reset_token: "single-use-reset-token",
    });

    expect(requests.map(({ method, url }) => ({ method, url }))).toEqual([
      {
        method: "POST",
        url: "https://api.example.com/api/admin/onboarding/security/push/devices/register",
      },
      {
        method: "POST",
        url: "https://api.example.com/api/admin/onboarding/security/push/challenges",
      },
      {
        method: "GET",
        url: "https://api.example.com/api/admin/onboarding/security/push/challenges/challenge%2F1",
      },
      {
        method: "POST",
        url: "https://api.example.com/api/admin/onboarding/security/step-up/verify",
      },
      {
        method: "POST",
        url: "https://api.example.com/api/admin/onboarding/security/wallet-pin/change",
      },
      {
        method: "POST",
        url: "https://api.example.com/api/admin/onboarding/security/wallet-pin/reset/request",
      },
      {
        method: "POST",
        url: "https://api.example.com/api/admin/onboarding/security/wallet-pin/reset/confirm",
      },
    ]);
    expect(requests[4]?.headers.get("X-Step-Up-Token")).toBe("step-up-secret");
  });

  it("uses step-up and idempotency headers for account deletion and posts cancellation tokens", async () => {
    const requests: Array<{
      body?: unknown;
      headers: Headers;
      method: string;
      url: string;
    }> = [];
    const api = createUnduguApi(
      createApiClient({
        baseUrl: "https://api.example.com",
        fetchImpl: async (input, init) => {
          requests.push({
            body:
              typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
            headers: new Headers(init?.headers),
            method: init?.method ?? "GET",
            url: String(input),
          });
          if (init?.method === "GET") {
            return Response.json(
              {
                code: "ACCOUNT_DELETION_NOT_FOUND",
                error: "No account-deletion request exists.",
              },
              { status: 404 },
            );
          }
          return Response.json(
            init?.method === "DELETE"
              ? {
                  cancellation_email_sent: true,
                  last_error_code: "",
                  request_id: "deletion-1",
                  requested_at: "2026-10-23T12:00:00Z",
                  scheduled_for: "2026-11-22T12:00:00Z",
                  status: "pending",
                }
              : { cancelled: true },
            { status: init?.method === "DELETE" ? 202 : 200 },
          );
        },
      }),
    );

    await expect(api.getAccountDeletionStatus()).resolves.toBeNull();
    await api.requestAccountDeletion("step-up-secret", "delete-idempotency-key");
    await api.cancelAccountDeletion("single-use-email-token");

    expect(requests.map(({ method, url }) => ({ method, url }))).toEqual([
      {
        method: "GET",
        url: "https://api.example.com/api/v1/users/me/deletion/",
      },
      { method: "DELETE", url: "https://api.example.com/api/v1/users/me/" },
      {
        method: "POST",
        url: "https://api.example.com/api/v1/users/me/deletion/cancel/",
      },
    ]);
    expect(requests[1]?.body).toEqual({ confirmation: "DELETE" });
    expect(requests[1]?.headers.get("X-Step-Up-Token")).toBe("step-up-secret");
    expect(requests[1]?.headers.get("Idempotency-Key")).toBe(
      "delete-idempotency-key",
    );
    expect(requests[2]?.body).toEqual({ token: "single-use-email-token" });
    expect(requests[2]?.url).not.toContain("single-use-email-token");
  });

  it("calls mobile workflow endpoints with typed request payloads", async () => {
    const requests: Array<{ body?: unknown; method: string; url: string }> = [];
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        requests.push({
          body:
            typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
          method: init?.method ?? "GET",
          url: String(input),
        });

        return Response.json({ ok: true });
      },
    );
    const api = createUnduguApi(
      createApiClient({
        baseUrl: "https://api.example.com",
        fetchImpl: fetchMock,
      }),
    );

    await api.deposit({
      amount: 100,
      authorization_challenge_id: "challenge-deposit-1",
      currency: "KES",
      payment_gateway: "cash",
    });
    await api.sendMoney({
      amount: 50,
      authorization_challenge_id: "challenge-send-1",
      recipient_id: "user-2",
    });
    await api.requestMoney({
      amount: 25,
      identifier: "member@example.com",
    });
    await api.createMgrCycle("group-1", {
      contribution_amount: 500,
      member_profile_ids: ["profile-1", "profile-2"],
      schedule: "weekly",
      start_date: "2026-06-22",
    });
    await api.getMyInvitations();
    await api.respondToInvitation("invite-1", { accepted: true });
    await api.createGroup("cbo-1", {
      cbo_id: "cbo-1",
      name: "Market Women Group",
    });
    await api.getCboGroups("cbo-1");
    await api.lookupGroupInvitationCandidate("group-1", {
      identifier: "member@example.com",
    });
    await api.createGroupInvitation("group-1", {
      expires_in_days: 7,
      lookup_token: "lookup-token",
      message: "Please join",
    });
    await api.deleteGroupFromCbo("cbo-1", "group-1");
    await api.deleteCboFromBranch("branch-1", "cbo-1");
    await api.deleteFoundationBranch("branch-1");
    await api.assignGroupMember("group-1", { profile_id: "profile-1" });
    await api.removeGroupMember("group-1", { profile_id: "profile-1" });
    await api.removeBranchAdmin("branch-1", { user_id: "user-1" });
    await api.removeCboAdmin("cbo-1", { user_id: "user-1" });
    await api.removeFoundationAdmin({ user_id: "user-1" });
    await api.removeGroupLeader("group-1", { user_id: "user-1" });
    await api.replaceBranchAdmin("branch-1", {
      incoming_user_id: "user-2",
      outgoing_user_id: "user-1",
      reason: "Branch administrator handover",
    });
    await api.replaceCboAdmin("cbo-1", {
      incoming_user_id: "user-2",
      outgoing_user_id: "user-1",
      reason: "CBO administrator handover",
    });
    await api.replaceFoundationAdmin({
      incoming_user_id: "user-2",
      outgoing_user_id: "user-1",
      reason: "Foundation administrator handover",
    });
    await api.replaceGroupLeader("group-1", {
      incoming_user_id: "user-2",
      outgoing_user_id: "user-1",
      reason: "Scheduled leadership rotation",
    });
    await api.leaderPayMgrContribution("contribution-1", {
      amount: 500,
      authorization_challenge_id: "challenge-leader-pay-1",
      mandate_id: "mandate-1",
    });
    await api.updateMgrCycle("cycle-1", {
      contribution_amount: 750,
      schedule: "weekly",
      start_date: "2026-07-01",
    });
    await api.deleteMgrCycle("cycle-1");
    await api.updateBranch("branch-1", { name: "Nairobi Branch" });
    await api.searchMembers("amina");
    await api.updateMyProfile({ first_name: "Amina" });

    expect(requests).toEqual(
      expect.arrayContaining([
        {
          body: {
            amount: 100,
            authorization_challenge_id: "challenge-deposit-1",
            currency: "KES",
            payment_gateway: "cash",
          },
          method: "POST",
          url: "https://api.example.com/api/wallets/profile/deposit",
        },
        {
          body: undefined,
          method: "DELETE",
          url: "https://api.example.com/api/org/foundation/branches/branch-1",
        },
        {
          body: {
            amount: 50,
            authorization_challenge_id: "challenge-send-1",
            recipient_id: "user-2",
          },
          method: "POST",
          url: "https://api.example.com/api/wallets/profile/send-money",
        },
        {
          body: { amount: 25, identifier: "member@example.com" },
          method: "POST",
          url: "https://api.example.com/api/wallets/profile/request-money",
        },
        {
          body: {
            contribution_amount: 500,
            member_profile_ids: ["profile-1", "profile-2"],
            schedule: "weekly",
            start_date: "2026-06-22",
          },
          method: "POST",
          url: "https://api.example.com/api/finance/mgr/groups/group-1/mgr-cycles",
        },
        {
          body: undefined,
          method: "GET",
          url: "https://api.example.com/api/communications/invitations/me",
        },
        {
          body: { accepted: true },
          method: "POST",
          url: "https://api.example.com/api/communications/invitations/invite-1/respond",
        },
        {
          body: { cbo_id: "cbo-1", name: "Market Women Group" },
          method: "POST",
          url: "https://api.example.com/api/org/cbos/cbo-1/groups",
        },
        {
          body: undefined,
          method: "GET",
          url: "https://api.example.com/api/org/cbos/cbo-1/groups",
        },
        {
          body: { identifier: "member@example.com" },
          method: "POST",
          url: "https://api.example.com/api/org/groups/group-1/invitation-candidates/lookup",
        },
        {
          body: {
            expires_in_days: 7,
            lookup_token: "lookup-token",
            message: "Please join",
          },
          method: "POST",
          url: "https://api.example.com/api/org/groups/group-1/invitations",
        },
        {
          body: undefined,
          method: "DELETE",
          url: "https://api.example.com/api/org/cbos/cbo-1/groups/group-1",
        },
        {
          body: undefined,
          method: "DELETE",
          url: "https://api.example.com/api/org/branches/branch-1/cbos/cbo-1",
        },
        {
          body: { profile_id: "profile-1" },
          method: "POST",
          url: "https://api.example.com/api/org/groups/group-1/assign-member",
        },
        {
          body: { profile_id: "profile-1" },
          method: "POST",
          url: "https://api.example.com/api/org/groups/group-1/remove-member",
        },
        {
          body: { user_id: "user-1" },
          method: "DELETE",
          url: "https://api.example.com/api/org/roles/branches/branch-1/remove-admin",
        },
        {
          body: { user_id: "user-1" },
          method: "DELETE",
          url: "https://api.example.com/api/org/roles/cbos/cbo-1/remove-admin",
        },
        {
          body: { user_id: "user-1" },
          method: "DELETE",
          url: "https://api.example.com/api/org/roles/foundation/remove-admin",
        },
        {
          body: { user_id: "user-1" },
          method: "DELETE",
          url: "https://api.example.com/api/org/roles/groups/group-1/remove-leader",
        },
        {
          body: {
            incoming_user_id: "user-2",
            outgoing_user_id: "user-1",
            reason: "Branch administrator handover",
          },
          method: "POST",
          url: "https://api.example.com/api/org/roles/branches/branch-1/replace-admin",
        },
        {
          body: {
            incoming_user_id: "user-2",
            outgoing_user_id: "user-1",
            reason: "CBO administrator handover",
          },
          method: "POST",
          url: "https://api.example.com/api/org/roles/cbos/cbo-1/replace-admin",
        },
        {
          body: {
            incoming_user_id: "user-2",
            outgoing_user_id: "user-1",
            reason: "Foundation administrator handover",
          },
          method: "POST",
          url: "https://api.example.com/api/org/roles/foundation/replace-admin",
        },
        {
          body: {
            incoming_user_id: "user-2",
            outgoing_user_id: "user-1",
            reason: "Scheduled leadership rotation",
          },
          method: "POST",
          url: "https://api.example.com/api/org/roles/groups/group-1/replace-leader",
        },
        {
          body: {
            amount: 500,
            authorization_challenge_id: "challenge-leader-pay-1",
            mandate_id: "mandate-1",
          },
          method: "POST",
          url: "https://api.example.com/api/finance/mgr/weekly-contributions/contribution-1/leader-pay",
        },
        {
          body: {
            contribution_amount: 750,
            schedule: "weekly",
            start_date: "2026-07-01",
          },
          method: "PUT",
          url: "https://api.example.com/api/finance/mgr/mgr-cycles/cycle-1",
        },
        {
          body: undefined,
          method: "DELETE",
          url: "https://api.example.com/api/finance/mgr/mgr-cycles/cycle-1",
        },
        {
          body: { name: "Nairobi Branch" },
          method: "PUT",
          url: "https://api.example.com/api/org/branches/branch-1",
        },
        {
          body: undefined,
          method: "GET",
          url: "https://api.example.com/api/org/members/search?q=amina",
        },
        {
          body: { first_name: "Amina" },
          method: "PUT",
          url: "https://api.example.com/api/users/profiles/me",
        },
      ]),
    );
  });

  it("calls MGR rules and violation queue endpoints", async () => {
    const requests: Array<{ body?: unknown; method: string; url: string }> = [];
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        requests.push({
          body:
            typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
          method: init?.method ?? "GET",
          url: String(input),
        });

        return Response.json({ ok: true });
      },
    );
    const api = createUnduguApi(
      createApiClient({
        baseUrl: "https://api.example.com",
        fetchImpl: fetchMock,
      }),
    );
    const rulePayload = {
      grace_period_days: 3,
      minimum_collection_percent: 80,
      partial_payment_policy: "allow_partial",
      reminder_offsets_days: [3, 1],
      shortfall_policy: "leader_exception_required",
    };
    const resolutionPayload = {
      resolution_action: "approved_exception",
      resolution_note: "Leader accepted a documented exception.",
    } as const;

    await api.listGroupMgrRules("group 1");
    await api.createGroupMgrRuleVersion("group 1", rulePayload);
    await api.listWeeklyMgrViolations("weekly cycle 1");
    await api.resolveWeeklyMgrViolation(
      "weekly cycle 1",
      "violation 1",
      resolutionPayload,
    );

    expect(requests).toEqual([
      {
        body: undefined,
        method: "GET",
        url: "https://api.example.com/api/finance/mgr/groups/group%201/mgr-rules",
      },
      {
        body: rulePayload,
        method: "POST",
        url: "https://api.example.com/api/finance/mgr/groups/group%201/mgr-rules",
      },
      {
        body: undefined,
        method: "GET",
        url: "https://api.example.com/api/finance/mgr/weekly-cycles/weekly%20cycle%201/violations",
      },
      {
        body: resolutionPayload,
        method: "POST",
        url: "https://api.example.com/api/finance/mgr/weekly-cycles/weekly%20cycle%201/violations/violation%201/resolve",
      },
    ]);
  });

  it("calls MGR leader mandate and assisted payment endpoints", async () => {
    const requests: Array<{
      body?: unknown;
      idempotencyKey: string | null;
      method: string;
      url: string;
    }> = [];
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const headers = new Headers(init?.headers);
        requests.push({
          body:
            typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
          idempotencyKey: headers.get("Idempotency-Key"),
          method: init?.method ?? "GET",
          url: String(input),
        });

        return Response.json({ ok: true });
      },
    );
    const api = createUnduguApi(
      createApiClient({
        baseUrl: "https://api.example.com",
        fetchImpl: fetchMock,
      }),
    );
    const mandatePayload = {
      authorization_challenge_id: "challenge-mandate",
      expires_at: "2026-07-07T00:00:00Z",
      max_amount_per_payment: 100,
      total_amount_limit: 150,
    };
    const leaderPayPayload = {
      amount: 100,
      authorization_challenge_id: "challenge-leader-pay",
      mandate_id: "mandate 1",
    };

    await api.createMgrLeaderMandate("group 1", mandatePayload);
    await api.listMemberMgrLeaderMandates("group 1", "member/1");
    await api.listMyMgrLeaderMandates("active");
    await api.revokeMgrLeaderMandate("mandate 1");
    await api.leaderPayMgrContribution("contribution 1", leaderPayPayload, {
      idempotencyKey: "idem-leader-pay",
    });

    expect(requests).toEqual([
      {
        body: mandatePayload,
        idempotencyKey: null,
        method: "POST",
        url: "https://api.example.com/api/finance/mgr/groups/group%201/leader-payment-mandates",
      },
      {
        body: undefined,
        idempotencyKey: null,
        method: "GET",
        url: "https://api.example.com/api/finance/mgr/groups/group%201/leader-payment-mandates?member_profile_id=member%2F1",
      },
      {
        body: undefined,
        idempotencyKey: null,
        method: "GET",
        url: "https://api.example.com/api/finance/mgr/me/leader-payment-mandates?status=active",
      },
      {
        body: {},
        idempotencyKey: null,
        method: "POST",
        url: "https://api.example.com/api/finance/mgr/leader-payment-mandates/mandate%201/revoke",
      },
      {
        body: leaderPayPayload,
        idempotencyKey: "idem-leader-pay",
        method: "POST",
        url: "https://api.example.com/api/finance/mgr/weekly-contributions/contribution%201/leader-pay",
      },
    ]);
  });

  it("calls membership change governance endpoints", async () => {
    const requests: Array<{ body?: unknown; method: string; url: string }> = [];
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        requests.push({
          body:
            typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
          method: init?.method ?? "GET",
          url: String(input),
        });

        return Response.json({ ok: true });
      },
    );
    const api = createUnduguApi(
      createApiClient({
        baseUrl: "https://api.example.com",
        fetchImpl: fetchMock,
      }),
    );
    const createPayload = {
      reason: "Moving nearer to another group.",
      request_type: "transfer",
      target_group_id: "target group",
    } as const;
    const reviewPayload = {
      resolution_note: "Reviewed by group leader.",
    };

    await api.createMyMembershipChangeRequest(createPayload);
    await api.listGroupMembershipChangeRequests("group 1");
    await api.approveMembershipChangeRequest(
      "group 1",
      "request 1",
      reviewPayload,
    );
    await api.rejectMembershipChangeRequest(
      "group 1",
      "request 1",
      reviewPayload,
    );

    expect(requests).toEqual([
      {
        body: createPayload,
        method: "POST",
        url: "https://api.example.com/api/org/members/me/membership-change-requests",
      },
      {
        body: undefined,
        method: "GET",
        url: "https://api.example.com/api/org/groups/group%201/membership-change-requests?status=pending",
      },
      {
        body: reviewPayload,
        method: "POST",
        url: "https://api.example.com/api/org/groups/group%201/membership-change-requests/request%201/approve",
      },
      {
        body: reviewPayload,
        method: "POST",
        url: "https://api.example.com/api/org/groups/group%201/membership-change-requests/request%201/reject",
      },
    ]);
  });

  it("calls the scoped, idempotent CBO membership lifecycle endpoint", async () => {
    const requests: Array<{ body: unknown; url: string }> = [];
    const client = createApiClient({
      baseUrl: "https://api.example.com",
      fetchImpl: async (input: RequestInfo | URL, init?: RequestInit) => {
        requests.push({
          body: init?.body ? JSON.parse(String(init.body)) : undefined,
          url: String(input),
        });
        return Response.json({
          id: "membership-1",
          status: "suspended",
          cbo_id: "cbo-1",
          group_id: null,
          started_at: "2026-10-16T00:00:00Z",
          ended_at: null,
        });
      },
    });
    const api = createUnduguApi(client);
    const payload = {
      request_id: "b11893c7-4b23-4f6b-a97b-61261edb30e3",
      reason: "Temporary membership review.",
    };

    await expect(
      api.transitionCboMembership("profile 1", "suspend", payload),
    ).resolves.toMatchObject({ status: "suspended" });
    expect(requests).toEqual([
      {
        body: payload,
        url: "https://api.example.com/api/org/members/profile%201/cbo-membership/suspend",
      },
    ]);
  });

  it("calls profile, contact, location, document, and registration fee intent endpoints used by mobile profile workflows", async () => {
    const requests: Array<{
      body?: unknown;
      idempotencyKey: string | null;
      method: string;
      url: string;
    }> = [];
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const headers = new Headers(init?.headers);
        requests.push({
          body:
            typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
          idempotencyKey: headers.get("Idempotency-Key"),
          method: init?.method ?? "GET",
          url: String(input),
        });

        return Response.json({ ok: true });
      },
    );
    const api = createUnduguApi(
      createApiClient({
        baseUrl: "https://api.example.com",
        fetchImpl: fetchMock,
      }),
    );

    await api.updateMyLocation({ city: "Nairobi", country: "Kenya" });
    await api.listMyEmergencyContacts();
    await api.createMyEmergencyContact({
      email: "sister@example.com",
      name: "Mary Achieng",
      phone: "+254700000001",
      relationship: "sibling",
    });
    await api.updateMyEmergencyContact("contact-1", { phone: "+254700000002" });
    await api.deleteMyEmergencyContact("contact-1");
    await api.listMyNextOfKin();
    await api.createMyNextOfKin({
      email: "brother@example.com",
      name: "Otieno Achieng",
      phone: "+254700000003",
      relationship: "sibling",
    });
    await api.updateMyNextOfKin("kin-1", { relationship: "relative" });
    await api.deleteMyNextOfKin("kin-1");
    await api.listMyDocuments();
    await api.createDocument({
      doc_number: "12345678",
      doc_type: "national_id",
    });
    await api.updateDocument("document-1", {
      front_image: "https://cdn.example.com/front.jpg",
    });
    await api.deleteDocument("document-1");
    await api.payRegistrationFee(
      {
        authorization_challenge_id: "challenge-registration-1",
        phone_number: "+254712345678",
      },
      { idempotencyKey: "registration-request-1" },
    );
    await api.getRegistrationFeeStatus("intent 1");

    expect(requests).toEqual([
      {
        body: { city: "Nairobi", country: "Kenya" },
        idempotencyKey: null,
        method: "PUT",
        url: "https://api.example.com/api/users/profiles/me/location",
      },
      {
        body: undefined,
        idempotencyKey: null,
        method: "GET",
        url: "https://api.example.com/api/users/contacts/me/emergency-contacts",
      },
      {
        body: {
          email: "sister@example.com",
          name: "Mary Achieng",
          phone: "+254700000001",
          relationship: "sibling",
        },
        idempotencyKey: null,
        method: "POST",
        url: "https://api.example.com/api/users/contacts/me/emergency-contacts",
      },
      {
        body: { phone: "+254700000002" },
        idempotencyKey: null,
        method: "PUT",
        url: "https://api.example.com/api/users/contacts/me/emergency-contacts/contact-1",
      },
      {
        body: undefined,
        idempotencyKey: null,
        method: "DELETE",
        url: "https://api.example.com/api/users/contacts/me/emergency-contacts/contact-1",
      },
      {
        body: undefined,
        idempotencyKey: null,
        method: "GET",
        url: "https://api.example.com/api/users/contacts/me/next-of-kin",
      },
      {
        body: {
          email: "brother@example.com",
          name: "Otieno Achieng",
          phone: "+254700000003",
          relationship: "sibling",
        },
        idempotencyKey: null,
        method: "POST",
        url: "https://api.example.com/api/users/contacts/me/next-of-kin",
      },
      {
        body: { relationship: "relative" },
        idempotencyKey: null,
        method: "PUT",
        url: "https://api.example.com/api/users/contacts/me/next-of-kin/kin-1",
      },
      {
        body: undefined,
        idempotencyKey: null,
        method: "DELETE",
        url: "https://api.example.com/api/users/contacts/me/next-of-kin/kin-1",
      },
      {
        body: undefined,
        idempotencyKey: null,
        method: "GET",
        url: "https://api.example.com/api/users/documents",
      },
      {
        body: { doc_number: "12345678", doc_type: "national_id" },
        idempotencyKey: null,
        method: "POST",
        url: "https://api.example.com/api/users/documents",
      },
      {
        body: { front_image: "https://cdn.example.com/front.jpg" },
        idempotencyKey: null,
        method: "PUT",
        url: "https://api.example.com/api/users/documents/document-1",
      },
      {
        body: undefined,
        idempotencyKey: null,
        method: "DELETE",
        url: "https://api.example.com/api/users/documents/document-1",
      },
      {
        body: {
          authorization_challenge_id: "challenge-registration-1",
          phone_number: "+254712345678",
        },
        idempotencyKey: "registration-request-1",
        method: "POST",
        url: "https://api.example.com/api/wallets/profile/pay-reg-fee",
      },
      {
        body: undefined,
        idempotencyKey: null,
        method: "GET",
        url: "https://api.example.com/api/wallets/profile/registration-fee/intent%201",
      },
    ]);
  });

  it("uploads personal documents through multipart endpoints", async () => {
    const requests: Array<{
      body: BodyInit | null;
      contentType: string | null;
      method: string;
      url: string;
    }> = [];
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const headers = new Headers(init?.headers);

        requests.push({
          body: init?.body ?? null,
          contentType: headers.get("Content-Type"),
          method: init?.method ?? "GET",
          url: String(input),
        });

        return Response.json({
          doc_number: "12345678",
          doc_type: "national_id",
          id: "document-1",
        });
      },
    );
    const api = createUnduguApi(
      createApiClient({
        baseUrl: "https://api.example.com",
        fetchImpl: fetchMock,
      }),
    );
    const createForm = new FormData();
    createForm.append("doc_type", "national_id");
    createForm.append("doc_number", "12345678");
    const updateForm = new FormData();
    updateForm.append("doc_number", "87654321");

    await api.uploadDocument(createForm);
    await api.uploadUpdateDocument("document 1", updateForm);

    expect(requests).toEqual([
      {
        body: createForm,
        contentType: null,
        method: "POST",
        url: "https://api.example.com/api/users/documents/upload",
      },
      {
        body: updateForm,
        contentType: null,
        method: "PUT",
        url: "https://api.example.com/api/users/documents/document%201/upload",
      },
    ]);
  });

  it("calls helpdesk ticket endpoints used by the mobile Help Center", async () => {
    const requests: Array<{ body?: unknown; method: string; url: string }> = [];
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        requests.push({
          body:
            typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
          method: init?.method ?? "GET",
          url: String(input),
        });

        return Response.json({
          id: "ticket-1",
          ticket_id: "HD-1",
          subject: "Wallet issue",
        });
      },
    );
    const api = createUnduguApi(
      createApiClient({
        baseUrl: "https://api.example.com",
        fetchImpl: fetchMock,
      }),
    );

    await api.getTicketCategories();
    await api.createTicket({
      category_id: "category-1",
      description: "Deposit confirmation has not appeared in my wallet.",
      priority: "medium",
      subject: "Wallet deposit follow-up",
    });
    await api.getTicketDetails("ticket-1");
    await api.replyToTicket("ticket-1", {
      content: "I can provide the payment reference if needed.",
    });
    await api.getTicketFeedbackForm("ticket-1");
    await api.submitTicketFeedback("ticket-1", {
      feedback: "The support follow-up was clear.",
      rating: 5,
    });

    expect(requests).toEqual([
      {
        body: undefined,
        method: "GET",
        url: "https://api.example.com/api/helpdesk/categories",
      },
      {
        body: {
          category_id: "category-1",
          description: "Deposit confirmation has not appeared in my wallet.",
          priority: "medium",
          subject: "Wallet deposit follow-up",
        },
        method: "POST",
        url: "https://api.example.com/api/helpdesk/tickets",
      },
      {
        body: undefined,
        method: "GET",
        url: "https://api.example.com/api/helpdesk/tickets/ticket-1",
      },
      {
        body: { content: "I can provide the payment reference if needed." },
        method: "POST",
        url: "https://api.example.com/api/helpdesk/tickets/ticket-1/reply",
      },
      {
        body: undefined,
        method: "GET",
        url: "https://api.example.com/api/helpdesk/tickets/ticket-1/feedback-form",
      },
      {
        body: {
          feedback: "The support follow-up was clear.",
          rating: 5,
        },
        method: "POST",
        url: "https://api.example.com/api/helpdesk/tickets/ticket-1/feedback",
      },
    ]);
  });

  it("calls admin helpdesk endpoints used by elevated mobile roles", async () => {
    const requests: Array<{ body?: unknown; method: string; url: string }> = [];
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        requests.push({
          body:
            typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
          method: init?.method ?? "GET",
          url: String(input),
        });

        return Response.json({
          id: "ticket-1",
          ticket_id: "HD-1",
          subject: "Wallet issue",
        });
      },
    );
    const api = createUnduguApi(
      createApiClient({
        baseUrl: "https://api.example.com",
        fetchImpl: fetchMock,
      }),
    );

    await api.adminListAllTickets();
    await api.adminListTicketCategories();
    await api.adminAssignTicket("ticket-1", { profile_id: "profile-2" });
    await api.adminUpdateTicketStatus("ticket-1", { status: "in_progress" });
    await api.adminCreateTicketCategory({
      name: "Wallet",
      description: "Wallet support",
    });
    await api.adminUpdateTicketCategory("category-1", { name: "Wallet Ops" });
    await api.adminDeleteTicketCategory("category-1");

    expect(requests).toEqual([
      {
        body: undefined,
        method: "GET",
        url: "https://api.example.com/api/helpdesk/admin/tickets",
      },
      {
        body: undefined,
        method: "GET",
        url: "https://api.example.com/api/helpdesk/admin/categories",
      },
      {
        body: { profile_id: "profile-2" },
        method: "POST",
        url: "https://api.example.com/api/helpdesk/admin/tickets/ticket-1/assign",
      },
      {
        body: { status: "in_progress" },
        method: "POST",
        url: "https://api.example.com/api/helpdesk/admin/tickets/ticket-1/status",
      },
      {
        body: { name: "Wallet", description: "Wallet support" },
        method: "POST",
        url: "https://api.example.com/api/helpdesk/admin/categories",
      },
      {
        body: { name: "Wallet Ops" },
        method: "PUT",
        url: "https://api.example.com/api/helpdesk/admin/categories/category-1",
      },
      {
        body: undefined,
        method: "DELETE",
        url: "https://api.example.com/api/helpdesk/admin/categories/category-1",
      },
    ]);
  });

  it("sends idempotency keys for high-impact personal money mutations", async () => {
    const requests: Array<{ idempotencyKey: string | null; url: string }> = [];
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const headers = new Headers(init?.headers);
        requests.push({
          idempotencyKey: headers.get("Idempotency-Key"),
          url: String(input),
        });

        return Response.json({ ok: true });
      },
    );
    const api = createUnduguApi(
      createApiClient({
        baseUrl: "https://api.example.com",
        fetchImpl: fetchMock,
      }),
    );

    await api.deposit(
      {
        amount: 100,
        authorization_challenge_id: "challenge-deposit-1",
        currency: "KES",
        payment_gateway: "cash",
      },
      { idempotencyKey: "00000000-0000-4000-8000-000000000001" },
    );
    await api.sendMoney(
      {
        amount: 50,
        authorization_challenge_id: "challenge-send-1",
        recipient_id: "user-2",
      },
      { idempotencyKey: "00000000-0000-4000-8000-000000000002" },
    );
    await api.payToEntity(
      {
        amount: 25,
        authorization_challenge_id: "challenge-entity-1",
        entity_id: "group-1",
        wallet_purpose: "GENERAL",
      },
      { idempotencyKey: "00000000-0000-4000-8000-000000000003" },
    );
    await api.approveMoneyRequest(
      "request-1",
      { authorization_challenge_id: "challenge-approval-1" },
      { idempotencyKey: "00000000-0000-4000-8000-000000000004" },
    );
    await api.payRegistrationFee(
      {
        authorization_challenge_id: "challenge-registration-1",
        phone_number: "0712345678",
      },
      { idempotencyKey: "00000000-0000-4000-8000-000000000005" },
    );
    await api.withdraw(
      {
        amount: 40,
        authorization_challenge_id: "challenge-withdraw-1",
        payment_gateway: "cash",
        recipient_details: "+254700123456",
      },
      { idempotencyKey: "00000000-0000-4000-8000-000000000013" },
    );
    await api.completeCashWithdrawal(
      "withdrawal-1",
      { identity_verified: true, operator_note: "Cash paid" },
      { idempotencyKey: "00000000-0000-4000-8000-000000000014" },
    );
    await api.payMgrContribution(
      "contribution-1",
      { amount: 100, authorization_challenge_id: "challenge-mgr-1" },
      { idempotencyKey: "00000000-0000-4000-8000-000000000006" },
    );
    await api.depositToSavings(
      "savings-1",
      { amount: 75, authorization_challenge_id: "challenge-savings-deposit-1" },
      { idempotencyKey: "00000000-0000-4000-8000-000000000007" },
    );
    await api.withdrawFromSavings(
      "savings-1",
      {
        amount: 25,
        authorization_challenge_id: "challenge-savings-withdraw-1",
      },
      { idempotencyKey: "00000000-0000-4000-8000-000000000008" },
    );
    await api.createFixedDeposit(
      {
        authorization_challenge_id: "challenge-fixed-create-1",
        deposit_type_id: "fixed-product-1",
        principal_amount: 500,
      },
      { idempotencyKey: "00000000-0000-4000-8000-000000000009" },
    );
    await api.withdrawFixedDeposit(
      "fixed-deposit-1",
      {
        authorization_challenge_id: "challenge-fixed-withdraw-1",
        force_early_withdrawal: false,
      },
      { idempotencyKey: "00000000-0000-4000-8000-000000000010" },
    );
    await api.repayLoan(
      "loan-1",
      { amount: 100, authorization_challenge_id: "challenge-loan-repay-1" },
      { idempotencyKey: "00000000-0000-4000-8000-000000000011" },
    );
    await api.payCboContribution(
      "cbo-contribution-1",
      {
        amount: 100,
        authorization_challenge_id: "challenge-cbo-contribution-1",
        cbo_source_wallet_id: "cbo-wallet-1",
      },
      { idempotencyKey: "00000000-0000-4000-8000-000000000012" },
    );
    await api.closeWeeklyCycle(
      "weekly-cycle-1",
      { authorization_challenge_id: "challenge-close-1" },
      { idempotencyKey: "00000000-0000-4000-8000-000000000016" },
    );
    await api.processWeeklyPayout(
      "weekly-cycle-1",
      { authorization_challenge_id: "challenge-1" },
      { idempotencyKey: "00000000-0000-4000-8000-000000000015" },
    );

    expect(requests).toEqual([
      {
        idempotencyKey: "00000000-0000-4000-8000-000000000001",
        url: "https://api.example.com/api/wallets/profile/deposit",
      },
      {
        idempotencyKey: "00000000-0000-4000-8000-000000000002",
        url: "https://api.example.com/api/wallets/profile/send-money",
      },
      {
        idempotencyKey: "00000000-0000-4000-8000-000000000003",
        url: "https://api.example.com/api/wallets/profile/pay-to-entity",
      },
      {
        idempotencyKey: "00000000-0000-4000-8000-000000000004",
        url: "https://api.example.com/api/wallets/profile/money-requests/request-1/approve",
      },
      {
        idempotencyKey: "00000000-0000-4000-8000-000000000005",
        url: "https://api.example.com/api/wallets/profile/pay-reg-fee",
      },
      {
        idempotencyKey: "00000000-0000-4000-8000-000000000013",
        url: "https://api.example.com/api/wallets/profile/withdraw",
      },
      {
        idempotencyKey: "00000000-0000-4000-8000-000000000014",
        url: "https://api.example.com/api/wallets/profile/withdrawals/withdrawal-1/complete-cash",
      },
      {
        idempotencyKey: "00000000-0000-4000-8000-000000000006",
        url: "https://api.example.com/api/finance/mgr/weekly-contributions/contribution-1/pay",
      },
      {
        idempotencyKey: "00000000-0000-4000-8000-000000000007",
        url: "https://api.example.com/api/finance/savings/savings-accounts/savings-1/deposit",
      },
      {
        idempotencyKey: "00000000-0000-4000-8000-000000000008",
        url: "https://api.example.com/api/finance/savings/savings-accounts/savings-1/withdraw",
      },
      {
        idempotencyKey: "00000000-0000-4000-8000-000000000009",
        url: "https://api.example.com/api/finance/savings/fixed-deposits",
      },
      {
        idempotencyKey: "00000000-0000-4000-8000-000000000010",
        url: "https://api.example.com/api/finance/savings/fixed-deposits/fixed-deposit-1/withdraw",
      },
      {
        idempotencyKey: "00000000-0000-4000-8000-000000000011",
        url: "https://api.example.com/api/finance/loans/loans/loan-1/repay",
      },
      {
        idempotencyKey: "00000000-0000-4000-8000-000000000012",
        url: "https://api.example.com/api/org/contributions/cbo-contribution-1/pay",
      },
      {
        idempotencyKey: "00000000-0000-4000-8000-000000000016",
        url: "https://api.example.com/api/finance/mgr/weekly-cycles/weekly-cycle-1/close-for-payout",
      },
      {
        idempotencyKey: "00000000-0000-4000-8000-000000000015",
        url: "https://api.example.com/api/finance/mgr/weekly-cycles/weekly-cycle-1/process-payout",
      },
    ]);
  });

  it("requests send-money quotes without idempotency keys", async () => {
    const requests: Array<{
      body?: unknown;
      idempotencyKey: string | null;
      method: string;
      url: string;
    }> = [];
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const headers = new Headers(init?.headers);
        requests.push({
          body:
            typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
          idempotencyKey: headers.get("Idempotency-Key"),
          method: init?.method ?? "GET",
          url: String(input),
        });

        return Response.json({
          amount: { amount: 50, currency: "KES" },
          expires_at: "2026-06-30T07:00:00Z",
          fee: { amount: 0, currency: "KES" },
          projected_balance: { amount: 450, currency: "KES" },
          quote_id: "signed-quote",
          recipient_id: "user-2",
          recipient_username: "recipient",
          source_balance: { amount: 500, currency: "KES" },
          source_wallet_id: "wallet-1",
          total_debit: { amount: 50, currency: "KES" },
        });
      },
    );
    const api = createUnduguApi(
      createApiClient({
        baseUrl: "https://api.example.com",
        fetchImpl: fetchMock,
      }),
    );

    await expect(
      api.quoteSendMoney({
        amount: 50,
        description: "Personal transfer",
        recipient_id: "user-2",
      }),
    ).resolves.toMatchObject({
      projected_balance: { amount: 450, currency: "KES" },
      quote_id: "signed-quote",
    });

    expect(requests).toEqual([
      {
        body: {
          amount: 50,
          description: "Personal transfer",
          recipient_id: "user-2",
        },
        idempotencyKey: null,
        method: "POST",
        url: "https://api.example.com/api/wallets/profile/send-money/quote",
      },
    ]);
  });

  it("requests fixed deposit withdrawal quotes without mutating funds", async () => {
    const requests: Array<{
      body?: unknown;
      idempotencyKey: string | null;
      method: string;
      url: string;
    }> = [];
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const headers = new Headers(init?.headers);
        requests.push({
          body:
            typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
          idempotencyKey: headers.get("Idempotency-Key"),
          method: init?.method ?? "GET",
          url: String(input),
        });

        return Response.json({
          early_penalty: { amount: 30, currency: "KES" },
          early_penalty_method: "forfeit_interest",
          early_withdrawal_allowed: true,
          earning_months: "6.0000",
          gross_interest: { amount: 30, currency: "KES" },
          is_early: true,
          net_proceeds: { amount: 500, currency: "KES" },
          principal: { amount: 500, currency: "KES" },
          withholding_tax: { amount: 0, currency: "KES" },
        });
      },
    );
    const api = createUnduguApi(
      createApiClient({
        baseUrl: "https://api.example.com",
        fetchImpl: fetchMock,
      }),
    );

    await expect(
      api.quoteFixedDepositWithdrawal("fixed-deposit-1"),
    ).resolves.toMatchObject({
      early_penalty_method: "forfeit_interest",
      net_proceeds: { amount: 500, currency: "KES" },
    });

    expect(requests).toEqual([
      {
        body: {},
        idempotencyKey: null,
        method: "POST",
        url: "https://api.example.com/api/finance/savings/fixed-deposits/fixed-deposit-1/withdrawal-quote",
      },
    ]);
  });

  it("calls communications meeting endpoints used by mobile meeting workflows", async () => {
    const requests: Array<{ body?: unknown; method: string; url: string }> = [];
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        requests.push({
          body:
            typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
          method: init?.method ?? "GET",
          url: String(input),
        });

        return Response.json({ ok: true });
      },
    );
    const api = createUnduguApi(
      createApiClient({
        baseUrl: "https://api.example.com",
        fetchImpl: fetchMock,
      }),
    );

    await api.listMeetings();
    await api.createMeeting({
      attendee_profile_ids: ["profile-1", "profile-2"],
      description: "Monthly group planning",
      end_time: "2026-07-01T10:00:00.000Z",
      meeting_type: "group",
      start_time: "2026-07-01T09:00:00.000Z",
      title: "Planning",
    });
    await api.rsvpToMeeting("meeting-1", { status: "accepted" });
    await api.updateMeeting("meeting-1", { location: "Kibera Hall" });
    await api.cancelMeeting("meeting-1");

    expect(requests).toEqual([
      {
        body: undefined,
        method: "GET",
        url: "https://api.example.com/api/communications/meetings",
      },
      {
        body: {
          attendee_profile_ids: ["profile-1", "profile-2"],
          description: "Monthly group planning",
          end_time: "2026-07-01T10:00:00.000Z",
          meeting_type: "group",
          start_time: "2026-07-01T09:00:00.000Z",
          title: "Planning",
        },
        method: "POST",
        url: "https://api.example.com/api/communications/meetings",
      },
      {
        body: { status: "accepted" },
        method: "POST",
        url: "https://api.example.com/api/communications/meetings/meeting-1/rsvp",
      },
      {
        body: { location: "Kibera Hall" },
        method: "PUT",
        url: "https://api.example.com/api/communications/meetings/meeting-1",
      },
      {
        body: undefined,
        method: "DELETE",
        url: "https://api.example.com/api/communications/meetings/meeting-1",
      },
    ]);
  });

  it("calls organization finance and branch reversal endpoints with idempotency where required", async () => {
    const requests: Array<{
      body?: unknown;
      idempotencyKey: string | null;
      method: string;
      url: string;
    }> = [];
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const headers = new Headers(init?.headers);
        requests.push({
          body:
            typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
          idempotencyKey: headers.get("Idempotency-Key"),
          method: init?.method ?? "GET",
          url: String(input),
        });

        return Response.json({ ok: true });
      },
    );
    const api = createUnduguApi(
      createApiClient({
        baseUrl: "https://api.example.com",
        fetchImpl: fetchMock,
      }),
    );

    await api.getBranchFinancialSummary("branch-1");
    await api.getRecentBranchTransactions("branch-1");
    await api.getAllBranchTransactions("branch-1");
    await api.getCboEcosystemWallets("cbo-1");
    await api.getRecentCboTransactions("cbo-1");
    await api.getCboContributions("cbo-1");
    await api.getBranchCboContributions("branch-1");
    await api.getRecentGroupTransactions("group-1");
    await api.getAllGroupTransactions("group-1");
    await api.createBranchDeposit(
      "branch-1",
      {
        amount: 100,
        authorization_challenge_id: "challenge-branch-deposit-1",
        currency: "KES",
        description: "Counter cash",
        destination_wallet_id: "branch-wallet-1",
        payment_gateway: "cash",
      },
      { idempotencyKey: "00000000-0000-4000-8000-000000000101" },
    );
    await api.createBranchTransfer(
      "branch-1",
      {
        amount: 75,
        authorization_challenge_id: "challenge-branch-transfer-1",
        description: "Move branch funds",
        destination_wallet_id: "branch-wallet-2",
        source_wallet_id: "branch-wallet-1",
      },
      { idempotencyKey: "00000000-0000-4000-8000-000000000102" },
    );
    await api.createCboDeposit(
      "cbo-1",
      {
        amount: 50,
        authorization_challenge_id: "challenge-cbo-deposit-1",
        currency: "KES",
        destination_wallet_id: "cbo-wallet-1",
        payment_gateway: "cash",
      },
      { idempotencyKey: "00000000-0000-4000-8000-000000000103" },
    );
    await api.createCboTransfer(
      "cbo-1",
      {
        amount: 40,
        authorization_challenge_id: "challenge-cbo-transfer-1",
        destination_wallet_id: "cbo-wallet-2",
        source_wallet_id: "cbo-wallet-1",
      },
      { idempotencyKey: "00000000-0000-4000-8000-000000000104" },
    );
    await api.createGroupDeposit(
      "group-1",
      {
        amount: 30,
        authorization_challenge_id: "challenge-group-deposit-1",
        currency: "KES",
        destination_wallet_id: "group-wallet-1",
        payment_gateway: "cash",
      },
      { idempotencyKey: "00000000-0000-4000-8000-000000000105" },
    );
    await api.createGroupTransfer(
      "group-1",
      {
        amount: 20,
        authorization_challenge_id: "challenge-group-transfer-1",
        destination_wallet_id: "group-wallet-2",
        source_wallet_id: "group-wallet-1",
      },
      { idempotencyKey: "00000000-0000-4000-8000-000000000106" },
    );
    await api.requestBranchTransactionReversal(
      "transaction-1",
      { reason: "Duplicate counter posting" },
      { idempotencyKey: "00000000-0000-4000-8000-000000000107" },
    );
    await api.listPendingBranchReversals("branch-1");
    await api.approveBranchReversalRequest(
      "branch-1",
      "reversal-1",
      {
        approver_comment: "Validated duplicate",
        authorization_challenge_id: "challenge-reversal-1",
      },
      { idempotencyKey: "00000000-0000-4000-8000-000000000108" },
    );
    await api.rejectBranchReversalRequest("branch-1", "reversal-2", {
      rejection_reason: "Original transaction is valid",
    });

    expect(requests).toEqual([
      {
        body: undefined,
        idempotencyKey: null,
        method: "GET",
        url: "https://api.example.com/api/org/branches/branch-1/financial-summary",
      },
      {
        body: undefined,
        idempotencyKey: null,
        method: "GET",
        url: "https://api.example.com/api/org/branches/branch-1/transactions/recent",
      },
      {
        body: undefined,
        idempotencyKey: null,
        method: "GET",
        url: "https://api.example.com/api/org/branches/branch-1/transactions/all",
      },
      {
        body: undefined,
        idempotencyKey: null,
        method: "GET",
        url: "https://api.example.com/api/org/cbos/cbo-1/ecosystem-wallets",
      },
      {
        body: undefined,
        idempotencyKey: null,
        method: "GET",
        url: "https://api.example.com/api/org/cbos/cbo-1/transactions/recent",
      },
      {
        body: undefined,
        idempotencyKey: null,
        method: "GET",
        url: "https://api.example.com/api/org/contributions/cbo/cbo-1",
      },
      {
        body: undefined,
        idempotencyKey: null,
        method: "GET",
        url: "https://api.example.com/api/org/contributions/branch/branch-1",
      },
      {
        body: undefined,
        idempotencyKey: null,
        method: "GET",
        url: "https://api.example.com/api/org/groups/group-1/transactions/recent",
      },
      {
        body: undefined,
        idempotencyKey: null,
        method: "GET",
        url: "https://api.example.com/api/org/groups/group-1/transactions/all",
      },
      {
        body: {
          amount: 100,
          authorization_challenge_id: "challenge-branch-deposit-1",
          currency: "KES",
          description: "Counter cash",
          destination_wallet_id: "branch-wallet-1",
          payment_gateway: "cash",
        },
        idempotencyKey: "00000000-0000-4000-8000-000000000101",
        method: "POST",
        url: "https://api.example.com/api/wallets/branch/deposit/branch-1",
      },
      {
        body: {
          amount: 75,
          authorization_challenge_id: "challenge-branch-transfer-1",
          description: "Move branch funds",
          destination_wallet_id: "branch-wallet-2",
          source_wallet_id: "branch-wallet-1",
        },
        idempotencyKey: "00000000-0000-4000-8000-000000000102",
        method: "POST",
        url: "https://api.example.com/api/wallets/branch/transfer/branch-1",
      },
      {
        body: {
          amount: 50,
          authorization_challenge_id: "challenge-cbo-deposit-1",
          currency: "KES",
          destination_wallet_id: "cbo-wallet-1",
          payment_gateway: "cash",
        },
        idempotencyKey: "00000000-0000-4000-8000-000000000103",
        method: "POST",
        url: "https://api.example.com/api/wallets/cbo/deposit/cbo-1",
      },
      {
        body: {
          amount: 40,
          authorization_challenge_id: "challenge-cbo-transfer-1",
          destination_wallet_id: "cbo-wallet-2",
          source_wallet_id: "cbo-wallet-1",
        },
        idempotencyKey: "00000000-0000-4000-8000-000000000104",
        method: "POST",
        url: "https://api.example.com/api/wallets/cbo/transfer/cbo-1",
      },
      {
        body: {
          amount: 30,
          authorization_challenge_id: "challenge-group-deposit-1",
          currency: "KES",
          destination_wallet_id: "group-wallet-1",
          payment_gateway: "cash",
        },
        idempotencyKey: "00000000-0000-4000-8000-000000000105",
        method: "POST",
        url: "https://api.example.com/api/wallets/group/deposit/group-1",
      },
      {
        body: {
          amount: 20,
          authorization_challenge_id: "challenge-group-transfer-1",
          destination_wallet_id: "group-wallet-2",
          source_wallet_id: "group-wallet-1",
        },
        idempotencyKey: "00000000-0000-4000-8000-000000000106",
        method: "POST",
        url: "https://api.example.com/api/wallets/group/transfer/group-1",
      },
      {
        body: { reason: "Duplicate counter posting" },
        idempotencyKey: "00000000-0000-4000-8000-000000000107",
        method: "POST",
        url: "https://api.example.com/api/wallets/branch/transactions/transaction-1/request-reversal",
      },
      {
        body: undefined,
        idempotencyKey: null,
        method: "GET",
        url: "https://api.example.com/api/wallets/branch/reversal-requests/branch-1/pending",
      },
      {
        body: {
          approver_comment: "Validated duplicate",
          authorization_challenge_id: "challenge-reversal-1",
        },
        idempotencyKey: "00000000-0000-4000-8000-000000000108",
        method: "POST",
        url: "https://api.example.com/api/wallets/branch/reversal-requests/branch-1/reversal-1/approve",
      },
      {
        body: { rejection_reason: "Original transaction is valid" },
        idempotencyKey: null,
        method: "POST",
        url: "https://api.example.com/api/wallets/branch/reversal-requests/branch-1/reversal-2/reject",
      },
    ]);
  });

  it("calls action challenge and operation status endpoints", async () => {
    const requests: Array<{ body?: unknown; method: string; url: string }> = [];
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        requests.push({
          body:
            typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
          method: init?.method ?? "GET",
          url: String(input),
        });

        return Response.json({ ok: true });
      },
    );
    const api = createUnduguApi(
      createApiClient({
        baseUrl: "https://api.example.com",
        fetchImpl: fetchMock,
      }),
    );

    await api.createActionChallenge({
      intent: {
        amount: "100.00",
        currency: "KES",
        description: "Counter deposit",
        payment_gateway: "cash",
      },
      operation: "wallets.profile.deposit",
    });
    await api.verifyActionChallenge("challenge-1", { pin: "1234" });
    await api.cancelActionChallenge("challenge-1");
    await api.getOperationStatus(
      "00000000-0000-4000-8000-000000000001",
      "wallets.profile.deposit",
    );

    expect(requests).toEqual([
      {
        body: {
          intent: {
            amount: "100.00",
            currency: "KES",
            description: "Counter deposit",
            payment_gateway: "cash",
          },
          operation: "wallets.profile.deposit",
        },
        method: "POST",
        url: "https://api.example.com/api/security/action-challenges",
      },
      {
        body: { pin: "1234" },
        method: "POST",
        url: "https://api.example.com/api/security/action-challenges/challenge-1/verify",
      },
      {
        body: undefined,
        method: "DELETE",
        url: "https://api.example.com/api/security/action-challenges/challenge-1",
      },
      {
        body: undefined,
        method: "GET",
        url: "https://api.example.com/api/operations/00000000-0000-4000-8000-000000000001?operation=wallets.profile.deposit",
      },
    ]);
  });

  it("calls Client-audience wallet top-up and action challenge endpoints", async () => {
    const requests: Array<{
      body?: unknown;
      idempotencyKey: string | null;
      method: string;
      url: string;
    }> = [];
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        requests.push({
          body:
            typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
          idempotencyKey: new Headers(init?.headers).get("Idempotency-Key"),
          method: init?.method ?? "GET",
          url: String(input),
        });
        return Response.json({ ok: true });
      },
    );
    const api = createUnduguApi(
      createApiClient({
        baseUrl: "https://api.example.com",
        fetchImpl: fetchMock,
      }),
    );
    const idempotencyKey = "00000000-0000-4000-8000-000000000201";

    await api.createClientActionChallenge({
      device_fingerprint: "",
      intent: {
        amount: "250.00",
        currency: "KES",
        phone_number: "0712345678",
      },
      operation: "wallets.profile.daraja_top_up",
    });
    await api.verifyClientActionChallenge("challenge/1", { pin: "1234" });
    await api.cancelClientActionChallenge("challenge/1");
    await api.createDarajaWalletTopUp(
      {
        amount: "250.00",
        authorization_challenge_id: "challenge-1",
        phone_number: "0712345678",
      },
      { idempotencyKey },
    );
    await api.getPendingDarajaWalletTopUp();
    await api.getDarajaWalletTopUpStatus("intent/1");

    expect(requests).toEqual([
      {
        body: {
          device_fingerprint: "",
          intent: {
            amount: "250.00",
            currency: "KES",
            phone_number: "0712345678",
          },
          operation: "wallets.profile.daraja_top_up",
        },
        idempotencyKey: null,
        method: "POST",
        url: "https://api.example.com/api/client/member/action-challenges",
      },
      {
        body: { pin: "1234" },
        idempotencyKey: null,
        method: "POST",
        url: "https://api.example.com/api/client/member/action-challenges/challenge%2F1/verify",
      },
      {
        body: undefined,
        idempotencyKey: null,
        method: "DELETE",
        url: "https://api.example.com/api/client/member/action-challenges/challenge%2F1",
      },
      {
        body: {
          amount: "250.00",
          authorization_challenge_id: "challenge-1",
          phone_number: "0712345678",
        },
        idempotencyKey,
        method: "POST",
        url: "https://api.example.com/api/client/member/wallets/daraja/top-ups",
      },
      {
        body: undefined,
        idempotencyKey: null,
        method: "GET",
        url: "https://api.example.com/api/client/member/wallets/daraja/top-ups/pending",
      },
      {
        body: undefined,
        idempotencyKey: null,
        method: "GET",
        url: "https://api.example.com/api/client/member/wallets/daraja/top-ups/intent%2F1",
      },
    ]);
  });

  it("calls authenticated session management endpoints", async () => {
    const requests: Array<{ body?: unknown; method: string; url: string }> = [];
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        requests.push({
          body:
            typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
          method: init?.method ?? "GET",
          url: String(input),
        });

        return Response.json({ ok: true });
      },
    );
    const api = createUnduguApi(
      createApiClient({
        baseUrl: "https://api.example.com",
        fetchImpl: fetchMock,
      }),
    );

    await api.listAuthSessions();
    await api.logout({ refresh: "refresh-token" });
    await api.logoutAll({ refresh: "refresh-token" });

    expect(requests).toEqual([
      {
        body: undefined,
        method: "GET",
        url: "https://api.example.com/api/users/auth/sessions",
      },
      {
        body: { refresh: "refresh-token" },
        method: "POST",
        url: "https://api.example.com/api/users/auth/logout",
      },
      {
        body: { all_sessions: true, refresh: "refresh-token" },
        method: "POST",
        url: "https://api.example.com/api/users/auth/logout",
      },
    ]);
  });

  it("calls communications inbox, announcement, message, and preference endpoints", async () => {
    const requests: Array<{ body?: unknown; method: string; url: string }> = [];
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        requests.push({
          body:
            typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
          method: init?.method ?? "GET",
          url: String(input),
        });

        return Response.json({ ok: true });
      },
    );
    const api = createUnduguApi(
      createApiClient({
        baseUrl: "https://api.example.com",
        fetchImpl: fetchMock,
      }),
    );

    await api.getAnnouncements();
    await api.markAnnouncementRead("announcement 1");
    await api.markAllAnnouncementsRead();
    await api.getInboxMessages();
    await api.sendMessage({
      content: "Please review the contribution report.",
      parent_message_id: "message-1",
      recipient_profile_id: "profile-1",
      subject: "Contribution report",
    });
    await api.getNotificationPreferences();
    await api.updateNotificationPreferences({
      preferences: [
        {
          delivery_method: "email",
          is_enabled: false,
          notification_type: "messages",
        },
      ],
    });

    expect(requests).toEqual([
      {
        body: undefined,
        method: "GET",
        url: "https://api.example.com/api/communications/announcements",
      },
      {
        body: undefined,
        method: "POST",
        url: "https://api.example.com/api/communications/announcements/announcement%201/read",
      },
      {
        body: undefined,
        method: "POST",
        url: "https://api.example.com/api/communications/announcements/mark-all-as-read",
      },
      {
        body: undefined,
        method: "GET",
        url: "https://api.example.com/api/communications/messages/inbox",
      },
      {
        body: {
          content: "Please review the contribution report.",
          parent_message_id: "message-1",
          recipient_profile_id: "profile-1",
          subject: "Contribution report",
        },
        method: "POST",
        url: "https://api.example.com/api/communications/messages",
      },
      {
        body: undefined,
        method: "GET",
        url: "https://api.example.com/api/communications/preferences",
      },
      {
        body: {
          preferences: [
            {
              delivery_method: "email",
              is_enabled: false,
              notification_type: "messages",
            },
          ],
        },
        method: "PUT",
        url: "https://api.example.com/api/communications/preferences",
      },
    ]);
  });
});
