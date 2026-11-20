# Mobile Authentication and Settings UX Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Apply the requested onboarding, login recovery, code-entry, profile-editing and form-sheet behavior to Client and Admin while preserving current API authorization and account-security guarantees.

**Architecture:** Keep existing API authorization and transactional boundaries authoritative. Extend the API only where the mobile needs a real capability, then consume generated contracts from the shared mobile runtime. Keep onboarding/authentication as step screens; place account and administration edit forms in NativeKit BottomSheets, with fixed actions and step navigation for long forms.

**Tech Stack:** FastAPI, SQLAlchemy 2.x, Pydantic v2, PostgreSQL, Expo/React Native, TypeScript, NativeKit, Vitest/Jest, pytest.

**Spec:** User request in the conversation dated 2026-11-20; HTML-reference screenshot parity is explicitly out of scope.

## Global Constraints

- Preserve invitation audience, exact recipient binding, single-use proof and transaction rules.
- Recovery and password-reset proofs are short-lived, single-use, rate limited, digest-only at rest, and do not reveal account existence.
- Only Wallet PIN values use masked password-style inputs; every six-digit verification/authenticator code uses NativeKit `OTPInput`.
- Keep Client/Admin audience parity and role/capability checks; do not alter financial side effects.
- Never use the reusable `uvse_e2e` database for tests; use a guarded disposable PostgreSQL database for persistence tests.
- Preserve unrelated working-tree edits and the ignored `_local` directory.

## Review Focus

- Invitation recipient mismatch, replay and cross-audience attempts remain denied while accepted invitation email becomes verified.
- Reset requests for known and unknown emails have the same public response; proof expiry, attempt limits, replay, session revocation and audit/outbox failure are covered.
- TOTP, email OTP and recovery-code inputs are six-digit segmented fields; Wallet PIN remains masked.
- Recovery-code replacement is explicit and invalidates the previous bundle; viewing or closing the accordion does not issue new codes.
- Long BottomSheet forms keep their primary action visible and expose every field through ordered steps.

## Task 1: API invitation verification and password policy

**Files:** `uvse-api/src/uvse_api/api/journeys/application.py`, `contracts.py`, invitation/identity services, and focused invitation/signup/password tests.

- [ ] Add tests showing a recipient-bound invitation sets email verified at registration; mismatched recipient, replay and audience mismatch remain denied.
- [ ] Change new-password minimum to 8 in the API request and password validator; keep max at 128 and existing login compatibility.
- [ ] Run the focused API tests against disposable PostgreSQL.

## Task 2: API password reset

**Files:** Auth journey contracts/routes/workflow, a dedicated reset challenge model/service and migration if needed, email delivery worker template, and reset-focused tests.

- [ ] Add tests for generic start response, delivery for eligible verified identities, email-code proof, setting a new password, one-time use, expiry, throttling and revocation of existing sessions.
- [ ] Implement a short-lived digest-only challenge and transactional email outbox entry, with audit evidence in the same caller-owned transaction.
- [ ] Add a rate-limited, non-enumerating reset start, confirm and complete API; update and validate the OpenAPI artifact.
- [ ] Run PostgreSQL security tests before continuing.

## Task 3: Mobile authentication and onboarding

**Files:** `packages/mobile-runtime/src/returning-login-screen.tsx`, `factor-recovery-screen.tsx`, `onboarding-screens.tsx`, `security-setup.tsx`, `summary-setup.tsx`, session/API client contracts and journey tests.

- [ ] Add failing tests for forgot-password from the login email, lost-authenticator from MFA only, no repeated email entry, compact top feedback, pinned help, same-row icon navigation and recovery-code accordion behavior.
- [ ] Replace every six-digit code text field with `OTPInput`; leave only Wallet PIN masked.
- [ ] Remove post-invitation email verification and update gate/navigation behavior to use the verified invitation recipient.
- [ ] Add reset-password stages using the generated API contract and retain the entered email in transient screen state.

## Task 4: Mobile profile and non-auth forms

**Files:** `packages/mobile-runtime/src/business-screens.tsx`, mobile business tests and any small shared sheet helper.

- [ ] Add tests for editing first/middle/last name and phone through the existing revision-checked profile API.
- [ ] Move Linked UVSE account requests and other non-onboarding/authentication inline edit forms into BottomSheets.
- [ ] Keep short forms fully visible without scrolling; convert longer forms to explicit steps with a persistent footer.
- [ ] Audit Admin routes across all supported roles and Client routes for remaining non-authentication edit forms.

## Task 5: Documentation and verification

**Files:** `docs/nativekit-migration/MIGRATION_STATUS.md`, relevant journey/security documentation, and this plan.

- [ ] Record behavior and verification results without reopening screenshot-parity scope.
- [ ] Run the full API check list in `uvse-api/AGENTS.md`, using guarded disposable PostgreSQL and never the reusable E2E database.
- [ ] Run mobile contract, lint, typecheck, test and build checks; inspect `git diff --check` and both repository statuses.
- [ ] Commit and push the completed API and mobile changes under the user's existing authorization.
