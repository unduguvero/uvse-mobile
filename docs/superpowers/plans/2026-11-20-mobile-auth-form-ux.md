# Mobile Auth and Form UX Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove avoidable email re-entry and make the shared six-digit, onboarding, and form patterns consistent for Client and Admin.

**Architecture:** Keep authentication state and route orchestration in `packages/mobile-runtime`. Carry the login email across the pending-account resume transition in a short-lived in-memory draft; direct resume entry still allows email input. Define a six-digit `TOTPInput` adapter over NativeKit's public `OTPInput`, then use it for all numeric verification challenges while Wallet PINs stay masked with `PasswordField`.

**Tech Stack:** Expo, React Native, TypeScript, NativeKit public components, Jest, Testing Library.

**Spec:** User request dated 2026-11-20 in this Codex thread.

## Scope and decisions

- Use the email already entered at sign-in when the user chooses “Resume setup”; never persist it to device storage. Clear the draft after a successful resume, and keep manual email entry available when resume is opened directly.
- On the handoff path, show the carried address as a read-only account detail; retain editable email entry for direct resume. The user has already supplied the address during sign-in, while direct resume remains the route for correcting or supplying an address.
- Keep password reset on the credentials step and “Lost your authenticator?” on the MFA check step. Neither follow-up screen asks for the email again.
- Standardize six-digit code entry with an app-owned `TOTPInput` adapter over NativeKit `OTPInput`; keep Wallet PIN entry masked. Account passwords remain password fields.
- Keep recovery codes in their existing expandable accordion. Initial enrollment issues one bundle; a replacement is an explicit action that invalidates earlier codes. Preserve the duplicate-submit guard and test.
- Keep onboarding errors immediately below the progress header and help in a pinned footer. Add the same pinned help footer to the resume screen.
- Preserve the existing paired Back/Next rows and icons, profile edit sheet, linked-account sheet, and BottomSheet-based business forms. Audit these behaviors and document any existing coverage rather than duplicating them.
- Password creation and reset use an eight-character minimum, matching API contracts; retain the API's 128-character maximum.

## File map

- `packages/mobile-runtime/src/resume-setup-draft.ts` — transient email handoff between login and resume.
- `packages/mobile-runtime/src/totp-input.tsx` — fixed six-digit semantic adapter for NativeKit's public OTP input.
- `packages/mobile-runtime/src/returning-login-screen.tsx` and `onboarding-screens.tsx` — set/consume the email draft and pin the resume help footer.
- Existing shared auth, onboarding, security, settings, finance, community, grow, and invitation tests — assert email handoff, six-digit input behavior, error placement, and the requested UX invariants.
- `docs/readiness/mobile-auth-form-ux-2026-11-20.md` — audit of requested behavior and test evidence.

## Tasks

### 1. Add regression tests

- [ ] Extend the login/resume journey to confirm the email entered at sign-in is available on Resume setup without a second email field, and that direct resume entry still accepts an email.
- [ ] Assert password reset remains available from credentials, while authenticator recovery appears only after the MFA challenge.
- [ ] Assert onboarding feedback renders below progress and above the active step, and resume help is present in its fixed footer.
- [ ] Confirm six-digit challenge fields render through `TOTPInput`; keep Wallet PIN fields masked and length-limited.
- [ ] Keep coverage that recovery codes expand/collapse and double-confirm does not request a second initial recovery bundle.

### 2. Implement the shared inputs and resume handoff

- [ ] Add the memory-only resume email draft and clear it after successful resume.
- [ ] Render the known email as a non-editable account detail on the handoff path; preserve an editable field for direct entry.
- [ ] Add `TOTPInput` over NativeKit `OTPInput` and migrate every six-digit challenge field.
- [ ] Preserve Wallet PIN `PasswordField` behavior and existing eight-character password validation.

### 3. Complete UX audit and documentation

- [ ] Verify help remains pinned, feedback stays compact below the stepper, and Back/Next actions remain paired with icons where a prior step exists.
- [ ] Verify profile editing, linked UVSE account actions, and non-auth business forms use BottomSheets; longer finance/KYC flows keep their steppers and fixed CTA footers.
- [ ] Record which requested behaviors already existed, the code changes made, focused tests, and any outstanding limits in the readiness note.

### 4. Verify and deliver

- [ ] Run focused runtime journeys, then the repository's lint, typecheck, and test commands.
- [ ] Inspect the diff, update the code-review graph, and run the device route checks available on the unlocked Samsung.
- [ ] Commit and push the completed mobile change to the authorized feature branch; do not merge or deploy as part of this increment.

## Self-review

- The email handoff is memory-only and contains no credential, challenge, or token.
- Both app audiences consume the shared runtime, so one test journey must cover Client and Admin.
- NativeKit itself is unchanged; the adapter imports only its public `components/inputs` export.
- Recovery replacement remains an explicit security action, not a second automatic issue.
- This increment does not claim full production readiness or completion of the broader master prompt.
