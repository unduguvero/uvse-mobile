import { describe, expect, it } from "vitest";
import type { OpenApiOperations } from "./generated/openapi";
import { openApiOperationIds, openApiPaths } from "./generated/openapi";

describe("generated OpenAPI contracts", () => {
  it("contains backend auth, wallet, helpdesk, and analytics routes", () => {
    expect(openApiPaths).toContain("/api/users/auth/login");
    expect(openApiPaths).toContain("/api/client/onboarding/status");
    expect(openApiPaths).toContain("/api/client/onboarding/profile");
    expect(openApiPaths).toContain("/api/client/onboarding/complete");
    expect(openApiPaths).toContain("/api/client/onboarding/resend-verification");
    expect(openApiPaths).toContain("/api/client/member/me");
    expect(openApiPaths).toContain("/api/client/member/action-challenges");
    expect(openApiPaths).toContain(
      "/api/client/member/action-challenges/{challenge_id}/verify",
    );
    expect(openApiPaths).toContain(
      "/api/client/member/wallets/daraja/top-ups",
    );
    expect(openApiPaths).toContain(
      "/api/client/member/wallets/daraja/top-ups/pending",
    );
    expect(openApiPaths).toContain(
      "/api/client/member/wallets/daraja/top-ups/{intent_id}",
    );
    expect(openApiPaths).toContain("/api/admin/workspaces/current");
    expect(openApiPaths).toContain("/api/admin/workspaces/select");
    expect(openApiPaths).toContain("/api/admin/memberships/cbos/{cbo_id}/eligible-candidates");
    expect(openApiPaths).toContain("/api/admin/memberships/cbos/{cbo_id}/approve");
    expect(openApiPaths).toContain("/api/users/profiles/me");
    expect(openApiPaths).toContain("/api/wallets/profile/wallets");
    expect(openApiPaths).toContain("/api/wallets/profile/deposit");
    expect(openApiPaths).toContain("/api/wallets/profile/send-money");
    expect(openApiPaths).toContain("/api/wallets/profile/request-money");
    expect(openApiPaths).toContain("/api/wallets/profile/pay-reg-fee");
    expect(openApiPaths).toContain("/api/wallets/profile/registration-fee/{intent_id}");
    expect(openApiPaths).toContain("/api/communications/invitations/{invitation_id}/respond");
    expect(openApiPaths).toContain("/api/finance/savings/savings-accounts/{account_id}/statement");
    expect(openApiPaths).toContain("/api/helpdesk/tickets");
    expect(openApiPaths).toContain("/api/analytics/stats");
    expect(openApiOperationIds).toContain("users_api_login_user");
  });

  it("type-checks request and response shapes used by mobile workflows", () => {
    const onboardingCompletionResponse: OpenApiOperations["/api/client/onboarding/complete"]["post"]["responses"]["ok"] = {
      access: "access-token",
      audience: "client",
      refresh: "refresh-token",
      user: {
        date_joined: "2026-10-21T00:00:00Z",
        email: "ada@example.test",
        username: "ada_member",
      },
    };
    const clientMemberSelf: OpenApiOperations["/api/client/member/me"]["get"]["responses"]["ok"] = {
      membership: {
        cbo: { id: "cbo-1", name: "Community Organization" },
        id: "membership-1",
        status: "active",
      },
      profile: { first_name: "Ada", last_name: "Member" },
      profile_id: "profile-1",
    };
    const adminWorkspaceContext: OpenApiOperations["/api/admin/workspaces/current"]["get"]["responses"]["ok"] = {
      assignments: [{
        assignment_id: "assignment-1",
        created_at: "2026-10-21T00:00:00Z",
        role: "cbo_admin",
        scope_id: "cbo-1",
        scope_name: "Community Organization",
        scope_type: "cbo",
        start_date: "2026-10-21",
      }],
      selected_assignment_id: "assignment-1",
    };
    const adminWorkspaceSelection: OpenApiOperations["/api/admin/workspaces/select"]["post"]["requestBody"] = {
      assignment_id: "00000000-0000-4000-8000-000000000006",
    };
    const adminMembershipCandidates: OpenApiOperations["/api/admin/memberships/cbos/{cbo_id}/eligible-candidates"]["get"]["responses"]["ok"] = {
      count: 0,
      page: 1,
      page_size: 20,
      results: [],
    };
    const adminMembershipApprovalRequest: OpenApiOperations["/api/admin/memberships/cbos/{cbo_id}/approve"]["post"]["requestBody"] = {
      profile_id: "profile-1",
    };
    const onboardingResendRequest: OpenApiOperations["/api/client/onboarding/resend-verification"]["post"]["requestBody"] = {
      temp_token: "temporary-onboarding-token",
    };
    const onboardingResendResponse: OpenApiOperations["/api/client/onboarding/resend-verification"]["post"]["responses"]["ok"] = {
      message: "A new verification code has been sent.",
    };
    const onboardingResendRateLimit: OpenApiOperations["/api/client/onboarding/resend-verification"]["post"]["responses"]["tooManyRequests"] = {
      error: "Please wait before requesting another code.",
    };
    const onboardingResendDeliveryFailure: OpenApiOperations["/api/client/onboarding/resend-verification"]["post"]["responses"]["serviceUnavailable"] = {
      error: "Verification email could not be delivered.",
    };
    const depositRequest: OpenApiOperations["/api/wallets/profile/deposit"]["post"]["requestBody"] = {
      amount: 100,
      currency: "KES",
      payment_gateway: "cash",
      pin: "1234",
    };
    const invitationResponse: OpenApiOperations["/api/communications/invitations/{invitation_id}/respond"]["post"]["requestBody"] = {
      accepted: true,
      message: "Joining the group",
    };
    const referralInvitationRequest: OpenApiOperations["/api/users/auth/invitations"]["post"]["requestBody"] = {
      email: "member@example.test",
      referrer_profile_id: "00000000-0000-0000-0000-000000000001",
      scope_id: "group-1",
      scope_type: "group",
      target_role: "member",
    };
    const referralInvitationResponse: OpenApiOperations["/api/users/auth/invitations"]["post"]["responses"]["ok"] = {
      correlation_id: "00000000-0000-0000-0000-000000000002",
      delivery_status: "delivered",
      expires_at: "2026-10-20T00:00:00Z",
      id: "00000000-0000-0000-0000-000000000003",
      recipient_email: "member@example.test",
      referrer_profile_id: "00000000-0000-0000-0000-000000000001",
      scope_object_id: "group-1",
      scope_type: "group",
      status: "pending",
      target_role: "member",
    };
    const documentUploadRequest: OpenApiOperations["/api/users/documents/upload"]["post"]["requestBody"] = {
      doc_number: "12345678",
      doc_type: "national_id",
      front_image: new Blob(["front"], { type: "image/png" }),
    };
    const documentUploadResponse: OpenApiOperations["/api/users/documents/upload"]["post"]["responses"]["ok"] = {
      created_at: "2026-06-30T00:00:00Z",
      doc_number: "12345678",
      doc_type: "national_id",
      updated_at: "2026-06-30T00:00:00Z",
    };
    const mgrRuleRequest: OpenApiOperations["/api/finance/mgr/groups/{group_id}/mgr-rules"]["post"]["requestBody"] = {
      grace_period_days: 3,
      minimum_collection_percent: "80.00",
      partial_payment_policy: "allow_partial",
      reminder_offsets_days: [3, 1],
      shortfall_policy: "leader_exception_required",
    };
    const mgrRuleResponse: OpenApiOperations["/api/finance/mgr/groups/{group_id}/mgr-rules"]["post"]["responses"]["ok"] = {
      created_at: "2026-06-30T00:00:00Z",
      group_id: "group-1",
      minimum_collection_percent: "80.00",
      reminder_offsets_days: [3, 1],
      updated_at: "2026-06-30T00:00:00Z",
      version: 1,
    };
    const mgrViolationResolution: OpenApiOperations["/api/finance/mgr/weekly-cycles/{weekly_cycle_id}/violations/{violation_id}/resolve"]["post"]["requestBody"] = {
      resolution_action: "approved_exception",
      resolution_note: "Leader accepted a documented exception.",
    };
    const leaderMandateRequest: OpenApiOperations["/api/finance/mgr/groups/{group_id}/leader-payment-mandates"]["post"]["requestBody"] = {
      authorization_challenge_id: "00000000-0000-0000-0000-000000000010",
      expires_at: "2026-07-07T00:00:00Z",
      max_amount_per_payment: 100,
      total_amount_limit: 150,
    };
    const leaderMandateResponse: OpenApiOperations["/api/finance/mgr/me/leader-payment-mandates"]["get"]["responses"]["ok"] = [
      {
        created_at: "2026-06-30T00:00:00Z",
        expires_at: "2026-07-07T00:00:00Z",
        group_id: "group-1",
        id: "00000000-0000-0000-0000-000000000011",
        last_used_at: null,
        max_amount_per_payment: { amount: 100, currency: "KES" },
        profile_id: "00000000-0000-0000-0000-000000000012",
        remaining_amount: { amount: 150, currency: "KES" },
        revoked_at: null,
        source_wallet_id: "00000000-0000-0000-0000-000000000013",
        status: "active",
        total_amount_limit: { amount: 150, currency: "KES" },
        updated_at: "2026-06-30T00:00:00Z",
      },
    ];
    const leaderPayRequest: OpenApiOperations["/api/finance/mgr/weekly-contributions/{contribution_id}/leader-pay"]["post"]["requestBody"] = {
      amount: 100,
      authorization_challenge_id: "00000000-0000-0000-0000-000000000014",
      mandate_id: "00000000-0000-0000-0000-000000000011",
    };
    const membershipChangeRequest: OpenApiOperations["/api/org/members/me/membership-change-requests"]["post"]["requestBody"] = {
      reason: "Moving nearer to another group.",
      request_type: "transfer",
      target_group_id: "group-2",
    };
    const membershipChangeReview: OpenApiOperations["/api/org/groups/{group_id}/membership-change-requests/{request_id}/approve"]["post"]["requestBody"] = {
      resolution_note: "Approved by the current group leader.",
    };
    const membershipChangeResponse: OpenApiOperations["/api/org/groups/{group_id}/membership-change-requests"]["get"]["responses"]["ok"] = [
      {
        created_at: "2026-06-30T00:00:00Z",
        current_group_id: "group-1",
        id: "00000000-0000-0000-0000-000000000001",
        profile_id: "00000000-0000-0000-0000-000000000002",
        reason: "Moving nearer to another group.",
        request_type: "transfer",
        resolution_note: "",
        reviewed_at: null,
        status: "pending",
        target_group_id: "group-2",
        updated_at: "2026-06-30T00:00:00Z",
      },
    ];
    const savingsStatementResponse: OpenApiOperations["/api/finance/savings/savings-accounts/{account_id}/statement"]["get"]["responses"]["ok"] = [
      {
        amount: { amount: 100, currency: "KES" },
        balance_after: { amount: 100, currency: "KES" },
        created_at: "2026-06-20T00:00:00Z",
        description: "Deposit to Member Savings",
        id: "00000000-0000-0000-0000-000000000001",
        transaction_type: "deposit",
      },
    ];
    const registrationRequest: OpenApiOperations["/api/wallets/profile/pay-reg-fee"]["post"]["requestBody"] = {
      authorization_challenge_id: "00000000-0000-0000-0000-000000000020",
      phone_number: "0712345678",
    };
    const registrationAccepted: OpenApiOperations["/api/wallets/profile/pay-reg-fee"]["post"]["responses"]["accepted"] = {
      allocation_policy: "registration-300-300-referral-from-registration-v1",
      amount: { amount: 600, currency: "KES" },
      commission_status: "not_applicable",
      completed_at: null,
      expires_at: "2026-07-13T08:15:00Z",
      intent_id: "00000000-0000-0000-0000-000000000021",
      phone_number: "*******5678",
      receipt_last_four: null,
      state: "pending",
    };

    expect(onboardingResendRequest.temp_token).toBeTruthy();
    expect(onboardingResendResponse.message).toContain("verification code");
    expect(onboardingResendRateLimit.error).toContain("wait");
    expect(onboardingResendDeliveryFailure.error).toContain("delivered");
    expect(onboardingCompletionResponse.user.email).toBe("ada@example.test");
    expect(clientMemberSelf.membership.status).toBe("active");
    expect(adminWorkspaceContext.assignments).toHaveLength(1);
    expect(adminWorkspaceSelection.assignment_id).toBeTruthy();
    expect(adminMembershipCandidates.results).toHaveLength(0);
    expect(adminMembershipApprovalRequest.profile_id).toBeTruthy();
    expect(depositRequest.amount).toBe(100);
    expect(invitationResponse.accepted).toBe(true);
    expect(referralInvitationRequest.referrer_profile_id).toBeTruthy();
    expect(referralInvitationResponse.referrer_profile_id).toBe(
      referralInvitationRequest.referrer_profile_id,
    );
    expect(documentUploadRequest.doc_type).toBe("national_id");
    expect(documentUploadResponse.doc_number).toBe("12345678");
    expect(mgrRuleRequest.reminder_offsets_days).toEqual([3, 1]);
    expect(mgrRuleResponse.reminder_offsets_days).toEqual([3, 1]);
    expect(mgrViolationResolution.resolution_action).toBe("approved_exception");
    expect(leaderMandateRequest.total_amount_limit).toBe(150);
    expect(leaderMandateResponse[0]?.status).toBe("active");
    expect(leaderPayRequest.mandate_id).toBe("00000000-0000-0000-0000-000000000011");
    expect(membershipChangeRequest.request_type).toBe("transfer");
    expect(membershipChangeReview.resolution_note).toContain("Approved");
    expect(membershipChangeResponse[0]?.status).toBe("pending");
    expect(savingsStatementResponse[0]?.balance_after.amount).toBe(100);
    expect(registrationRequest.phone_number).toBe("0712345678");
    expect(registrationAccepted.phone_number).toBe("*******5678");
  });
});
