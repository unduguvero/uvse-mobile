# Client Featured Navigation Parity Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Match the shared Client Grow feature tab and shared workspace header/navigation behavior to the interactive UVSE mobile HTML while preserving NativeKit ownership and route authority.

**Architecture:** NativeKit exposes a semantic featured-tab tone and renders the Client dock feature as an accented circle; the mobile runtime selects accent for Client Grow and primary for Admin Action. Existing screens and API/business behavior stay in the mobile host, and both packages continue to communicate through an immutable NativeKit archive.

**Tech Stack:** React Native 0.88, TypeScript, NativeKit, Expo SDK 58, pnpm, Samsung Android device QA.

**Spec:** `docs/implementation/UVSE_NATIVEKIT_FULL_UI_AND_PRODUCTION_READINESS_CODEX_MASTER_PROMPT.md` and `docs/implementation/uvse_mobile_complete_onboarding.html`.

## Global Constraints

- Reusable visual primitives and semantic colors belong in the public `@uvse/nativekit` package.
- The mobile host owns route decisions, audience checks, domain state, and API interactions.
- Keep every navigation touch target at least 44x44 logical points and expose selected state accessibly.
- Use a new immutable NativeKit package version and verify its SHA-256 before mobile integration.
- Financial actions open the existing read-only stepper sheets; do not submit financial or provider operations.
- Preserve current route inventory, unsupported-capability states, and production NO-GO gates.

## Review Focus

- Client Grow remains accent-colored in both themes with readable icon contrast.
- Admin Action remains primary-colored and does not inherit Client accent semantics.
- The featured tab remains at least 44x44 points, is announced as selected, and does not hide selection on other routes.
- Header and dock remain shared across Home, Finance, Grow, Community, and Settings routes.
- Refreshing the package leaves the two apps and runtime pinned to identical immutable bytes.

---

### Task 1: NativeKit featured navigation tone

**Files:**

- Modify: `packages/nativekit/src/components/navigation/navigation.tsx`
- Test: `packages/nativekit/test/navigation-icon-contract.test.ts`
- Modify: `packages/nativekit/package.json` and package release verification references.

**Interface:** `NavigationBar` adds optional `featuredTone?: "primary" | "accent"`, defaulting to `"primary"`. Dock featured tabs use a circular, bordered icon surface; selected state remains on the tab control and its accessible `selected` state is retained.

- [x] Add contract assertions for the default primary tone, explicit accent token, circular dock feature surface, and selected state.
- [x] Run the focused NativeKit navigation test and confirm the new assertions fail.
- [x] Implement the optional tone without changing standard/vertical navigation defaults or route selection.
- [x] Run the focused test, core typecheck, and NativeKit verification suite.
- [x] Advance the NativeKit package to the next immutable alpha version and build/verify the archive and Android packed consumer.

### Task 2: Mobile audience mapping and route coverage

**Files:**

- Modify: `packages/mobile-runtime/src/business-shell.tsx`
- Test: `packages/mobile-runtime/test/business-navigation.tsx`
- Modify: `apps/client`/`apps/admin` shared-consumer contracts only if required by the public prop type.

**Interface:** Client shell passes `featuredTone="accent"` and uses `onAccent` for the Grow icon. Admin passes `featuredTone="primary"` and uses `onPrimary` for Action. Both retain the shared dock and header.

- [x] Add failing Client/Admin regression assertions for the audience-specific tone and icon color.
- [x] Run the focused mobile navigation test and confirm failure against the old integration.
- [x] Implement audience mapping using the NativeKit public export only.
- [x] Sync the verified archive, update the mobile package manifests/lockfile, and verify all apps/runtime use the same immutable tarball.
- [x] Run contracts, focused tests, full tests, lint, typecheck, web builds, and `git diff --check`.

### Task 3: Route and physical-device evidence

**Files:**

- Modify: `docs/nativekit-migration/MIGRATION_STATUS.md`
- Modify: `docs/nativekit-migration/SCREEN_INVENTORY.md`
- Modify: `docs/nativekit-migration/QA_EVIDENCE.md`
- Modify: `docs/nativekit-migration/COMPONENT_MAP.md` and `docs/CONSUMER_INTEGRATION_UVSE.md` as needed for the new immutable artifact.
- Evidence: ignored `_local` device screenshots and manifest.

- [x] Confirm every prototype capture is listed in the HTML manifest and every prototype surface maps to the Client/Admin route inventory, keeping unavailable and backend-gated workflows explicit.
- [x] Build and install fresh Client and Admin Android APKs sequentially on Samsung SM-A165F.
- [x] Capture and inspect Client Home/Grow and Admin Home plus shared Finance/Community/Settings navigation in light and dark modes; open and cancel the existing finance entry sheets without submitting.
- [x] Record device, route, theme, APK hash, screenshot hash, and verification limits in QA docs.
- [x] Commit and push both tested feature branches; fast-forward and push Mobile and NativeKit `main`, then verify local/remote synchronization.
