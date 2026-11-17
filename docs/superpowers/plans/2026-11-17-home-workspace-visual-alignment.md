# Home and Workspace Visual Alignment Plan

**Goal:** Bring Client Home and Admin Workspace closer to the onboarding prototype's information hierarchy while keeping every value and action backed by the current workspace response, finance API, and role capabilities.

**Scope:** `packages/mobile-runtime/src/business-home.tsx`, its shared navigation tests, and the NativeKit migration QA evidence. Leave the user-edited HTML prototype untouched.

## Tasks

1. Add regression assertions for data-backed wallet summaries, recent activity, navigable Client quick actions, and capability-scoped Admin actions. Run the focused runtime suite to confirm the new assertions fail against the current layout.
2. Restructure the shared Home composition: prominent current wallet/workspace summary, compact API-backed money in/out metrics, a two-column quick-action grid, recent activity, and the existing community/security/organization content. Keep unavailable and empty states explicit; do not add demo counts, savings progress, or unsupported routes.
3. Run focused and full mobile tests, lint, typecheck, build, and `git diff --check`; perform read-only Samsung route QA if the device remains available.
4. Update `docs/nativekit-migration/QA_EVIDENCE.md`, refresh the code graph, review changed flows, then commit and push only the implementation, tests, plan, and QA record.
