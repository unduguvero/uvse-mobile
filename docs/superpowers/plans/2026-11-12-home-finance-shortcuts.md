# Home Finance Summary and Shortcuts Implementation Plan

> **For agentic workers:** implement task-by-task in this session; keep the existing Finance screen as the sole owner of money movement forms.

**Goal:** Show API-backed wallet metrics on Home and make supported finance shortcuts navigate into existing Client/Admin Finance workflows.

**Architecture:** The shared mobile-runtime Home reads the authenticated Finance overview for the Client personal wallet and, for CBO Admin/Group Leader, the current assigned organization wallet. Home displays an accurate summary and recent activity, then routes actions to Finance; all quotes, step-up checks, approvals, idempotency, and posting remain in the existing Finance screen/API. Unsupported top-up/cash-in stays unavailable.

**Tech Stack:** Expo Router, React Native, shared mobile-runtime, generated OpenAPI contracts, Jest/React Native Testing Library.

**Spec:** Current finance policy and API contract; user request on 2026-11-12.

## Global Constraints

- Client and Admin sessions remain separate and API-owned.
- KES values come only from the scoped Finance API; do not calculate or fabricate balances.
- Do not create any new movement path or weaken Wallet PIN, TOTP, approval, idempotency, audit, or scope checks.
- Top-up, cash-in, and other operations without API contracts remain unavailable.
- Daraja credentials remain local secrets; sandbox host only; do not initiate a payout during UI verification.

## Review Focus

- Finance summary fetch failure: Home displays a retry/navigation state and never a fake zero balance.
- Admin role/scope: only the current CBO Admin/Group Leader scope loads an organization wallet; other Admin scopes do not request a guessed wallet.
- Session change/unmount: stale finance responses do not replace the current user's summary.
- Supported shortcuts: Send/Withdraw lead to the existing Finance flow; Admin approvals appear only for eligible Admin roles.
- Unsupported actions: no button appears to initiate a cash-in or other non-existent API operation.

## Verification evidence

- Full mobile contracts, lint, typecheck and test checks pass. Client tests: 93; Admin tests: 87.
- Samsung SM_A165F dark-mode capture: `_local/evidence/screenshots/mobile/2026-11-12-home-finance-summary/client-home-dark-quick-actions.png`.
- A device tap verified Home → Send → Finance. No payment was initiated.
- Daraja sandbox OAuth succeeded with the local credentials. Payout dispatch remains disabled because the required public callback base URL and explicit amount ceiling are not configured.

---

### Task 1: Home finance summary and shortcuts

**Files:**

- Modify: `packages/mobile-runtime/src/business-home.tsx`
- Test: `packages/mobile-runtime/test/business-navigation.tsx`

**Interfaces:**

- Consumes: `session.readFinance(organizationId?, cursor?, limit?)` and `FinanceOverviewResponse`.
- Produces: API-backed Home balance, 30-day flow metrics, recent activity, Client Send/Withdraw shortcuts, and eligible Admin approval shortcut, each navigating through the existing `onNavigate("finance")` callback.

- [x] Write tests for Client balance/metrics/activity and shortcut navigation; Admin approval shortcut by role; unavailable summary on API failure; no Finance request for unrelated Admin scopes.
- [x] Run the focused mobile-runtime test and confirm the expected assertions fail before implementation.
- [x] Implement guarded summary loading and Home cards/actions while retaining all transaction forms on Finance.
- [x] Run focused mobile-runtime tests, package lint/typecheck, then the full mobile checks.
- [x] Run `git diff --check` and inspect the API audience/scope request paths.
