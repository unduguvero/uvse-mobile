# UVSE — Full NativeKit UI Migration, Mobile Verification & Production Readiness

**Codex execution master prompt**  
**Prepared:** 17 November 2026 (Africa/Nairobi)  
**Workspace:** `/home/mianni/Projects/undugu-vero`  
**Primary repositories:** `uvse-mobile`, `uvse-nativekit`, `uvse-api`  
**Target:** NativeKit-only presentation in **both** UVSE Client and Admin apps, with independently evidenced FastAPI readiness.  
**Release posture:** **NO-GO** until the P0 safety/operational gates below are closed.

> **Assignment to Codex:** Execute the following engineering plan against the *real local checked-out repositories*. This is an implementation assignment, not a request merely to restate a plan. Inspect, implement, test, capture evidence, update documents, and deliver reviewable PR-sized results. Preserve existing work, do not merge/push `main` without explicit instruction, and do not invent evidence.

---

## 0. Read these local documents before touching code

Read the *full contents*, not their titles or status summaries:

1. `/home/mianni/Projects/undugu-vero/uvse-api/docs/implementation/uvse-production-readiness-audit.md`
2. `/home/mianni/Projects/undugu-vero/uvse-api/docs/implementation/uvse-production-readiness-inputs-needed.md`
3. `/home/mianni/Projects/undugu-vero/uvse-mobile/docs/implementation/uvse_mobile_complete_onboarding.html`
4. `/home/mianni/Projects/undugu-vero/uvse-mobile/docs/implementation/UVSE_MOBILE_RECOMMENDED_FILE_FOLDER_STRUCTURE.md`
5. `/home/mianni/Projects/undugu-vero/uvse-mobile/docs/implementation/UVSE_NATIVEKIT_CODEX_MIGRATION_MASTER_PLAN.md`

If a filename differs, **locate by basename** and record the resolved path; do not infer content from a missing file. Also inspect the freshest `README.md`, `STATUS.md`, `AGENTS.md`, Makefiles, lockfiles, progress trackers, API OpenAPI contract, recent commits, actual screenshot manifests under `_local/evidence/screenshots/mobile`, and the NativeKit packaging/consumer documentation. Documents are evidence or design references, **not proof that current code or runtime has passed**. Date every observation and reconcile stale assertions with source and test evidence.

**Design reference:** The HTML is an interactive visual prototype, **not an implementation or an authoritative source of wallet balances, capabilities, invitations or completed transactions**. Translate its patterns to React Native/Expo/NativeKit rather than embedding HTML/WebView or copying its fictional data into production screens.

## 1. Product direction and hard decisions

1. **FULL NativeKit migration is the chosen destination.** Do not continue designing, extending, maintaining, or styling the old `@undugu/ui-kit`. Do **not** plan a permanent coexistence or put new screens behind a legacy UI-kit adapter. Existing legacy consumers may survive *temporarily and unchanged* while individually migrated; remove them as soon as their screens pass regression. The end state removes all UI-kit visual imports, the package dependency, any unused old styles, the redundant app-local visual components, and unnecessary legacy token wiring. Report actual remaining imports until zero; no false “fully integrated” claim.
2. **Keep `uvse-nativekit` a separate Git repository** containing every reusable NativeKit visual primitive/composition/semantic token/theme, navigation, animation, icons, patterns, charts, accessibility behavior, and shared visual states. No copied NativeKit source under `uvse-mobile`. A missing generic primitive is implemented and tested **upstream**, then released as a **new immutable, checksummed artifact** and consumed by both apps.
3. **Keep `uvse-mobile` as the business application**: typed FastAPI transport, auth/session, screen flows, capability gating, domain-specific compositions and orchestration. Expo app directories are thin route hosts. Do not transfer UVSE business logic or authority to NativeKit.
4. **Keep `uvse-api` (FastAPI) authoritative** for identity, legal consent, memberships, organization scope, money movement, ledger, approvals, KYC, session/recovery, audit, notification routing and persistent state. If a required API capability is missing, implement it in the API in a separate audited backend slice—not as a UI approximation.
5. **Do not reactivate `undugufcms` (Django)** for endpoints, authentication, persistence, sessions, models, fallback code, migration dependencies, or web parity. Historical source may inform requirements only.
6. Preserve **Client Member** versus **Admin staff** account audiences. An Executive (Chairperson, Secretary, Treasurer) is a separately appointed **Client member**, not an Admin role. Staff needing Member services must have their own properly invited Client identity. No cross-audience bypass.
7. Respect the existing backend financial rules until actual code and approved policies are reconciled. Existing product decisions: currency KES; internal transfers are fee-free; initial withdrawal policy is 0–200 KES free and configurable 2% above 200 KES; role/amount-based approvals can vary; M-Pesa/Daraja is the default external provider with future provider abstraction. Never calculate authoritative fees, ledger balances, successful transfers or approvals in UI only. Confirm precise effective policy from current API tests/contracts.
8. **Do not claim production ready merely because the UI looks good or debug APKs compile.** The latest supplied audit says **NO-GO** for financial and operational release. Only independently evidenced exit criteria may change this.
9. Preserve Git history and user changes. Begin each repo with `git status`, branch/HEAD/upstream, staged/unstaged/untracked inventory, and base comparison. Do not force-reset, delete unknown files, auto-merge or push. Work in correctly scoped feature branches after preserving existing work. Avoid destructive cleanup and unnecessary `expo prebuild --clean`.
10. The implementation should be **progressive, but not indefinite**. Every slice includes visual migration + functionality + tests + evidence + removal of that slice's legacy UI. Work through all routes; do not stop at a demo screen unless an actual blocker is recorded.

### Explicit evidence hierarchy

Classify each claim as: `source exists`, `automated test verified this commit`, `physical device verified this APK`, `external provider sandbox verified`, `production operationally verified`, or `not verified`. A prototype, mocked state, screenshot, local fixture, compiled APK, and real provider settlement are **different kinds of proof**.

## 2. Starting facts and gaps that must be revalidated

These observations guide the baseline; they are **not a substitute for inspecting today's local repositories**:

- The 17 Nov audit addendum records NativeKit **P0 consumer integration** in both apps using packaged `@uvse/nativekit` **`0.2.0-alpha.1`**, SHA-256 **`eb89d74ab939799769b98ba7d8469ae430998b647fd73f3f421c829a4ac23608`**, with NativeWind v5 / Tailwind v4 / `react-native-css`, NativeKit provider, native/web CSS entrypoints, Metro integration and dev probes.
- The audited stage still has **0 completed product-screen migrations**; the existing `@undugu/ui-kit` and `@undugu/design-tokens` remain active in product routes. The user now explicitly requests **complete cutover**, not a forwarding-adapter end state.
- Earlier Samsung SM-A165F Client probe rendered NativeKit UI in light/dark and signed in through real API-backed fixture flows. The Admin installed binary had an **Ionicons / Expo Font `AssetRegistry.getAssetByID`** runtime error. A fresh installed binary/device acceptance is necessary before declaring this fixed.
- Metro emitted native CSS warnings about **18 dropped declarations** and a `className 'undefined' added or removed a variable` remount warning. Investigate origins; do not suppress or ignore them as “just cosmetic.”
- The audit's native-build interruption occurred with **4 GiB swap**, before the workstation tuning. **That historical limitation has changed**: the user's HP OMEN now has 16 GiB installed physical RAM (approximately 14 GiB reported usable), **4 GiB + 12 GiB active disk swap** on ext4, and global Gradle settings described below. The user subsequently reported **all four debug APK builds PASSED**: Mianni Admin, Mianni Workflow, UVSE Admin and UVSE Client. This establishes build success, not current UVSE font/runtime acceptance or release readiness.
- Accessible GitHub commit `13f5741ff07b825a2f3134d14c5be16437abcdcc` in `miannilisso/uvse-mobile` contains pinned NativeKit dependencies and `scripts/sync-nativekit.sh` but still includes `@undugu/ui-kit` imports/dependencies. Some default-branch READMEs still describe deferred integration and old recovery status. **Reconcile local branch, remote branch, main, docs and installed APK**; never presume they match.
- The audit's historical API suite recorded **874 passed, zero skips** and mobile checks were recorded passing on 16 Nov. These are dated documented results, **not** fresh test execution or financial readiness proof.
- Open release areas: Daraja STK/B2C/status/reversal/callback settlement, contribution/escrow/MGR payout/refund, operational workers, Resend live delivery, full audit/notification policy, complete organization CRUD, Support, legal/compliance ownership, security assurance, production hosting/backups/monitoring.

Record anything that differs in `docs/nativekit-migration/BASELINE.md` and the shared readiness register before changing code.

## 3. Repo inventory, dependency boundaries and route inventory

Discover actual absolute paths; expected starting point:

```text
/home/mianni/Projects/undugu-vero/
├── uvse-api/             # FastAPI + SQLAlchemy + Alembic + API-owned contracts
├── uvse-mobile/          # Two apps: Client + Admin
├── uvse-nativekit/       # Separate NativeKit source/package producer (verify path)
├── uvse-design-tokens/   # Independent tokens; inspect, do not assume active ownership
├── uvse-web/             # Future web parity only
└── _local/               # Evidence tree; not itself a Git repository
```

Inspect relevant repositories independently. `mianni-mobile` and `mianni-nativekit` may be read-only packaging/native-provider references; **do not copy Mianni-specific UI copy, business rules or brands**.

### Expected target in `uvse-mobile` (evolve, do not mass-relocate)

```text
uvse-mobile/
├── apps/
│   ├── client/
│   │   ├── app/               # Thin Expo Router route files, existing paths intact
│   │   ├── assets/            # Native launcher/splash assets
│   │   ├── global.css
│   │   ├── global.native.css   # Only if native-specific CSS remains necessary
│   │   ├── metro.config.js
│   │   ├── app.json           # Native fonts, icons, package ID, permissions
│   │   └── package.json
│   └── admin/
│       ├── app/
│       ├── assets/
│       ├── global.css
│       ├── global.native.css
│       ├── metro.config.js
│       ├── app.json
│       └── package.json
├── packages/
│   ├── api/src/               # Typed HTTP, API endpoint adapters, errors
│   ├── auth/src/              # Sessions, SecureStore, MFA and continuation
│   ├── contracts/src/generated/ # Generated API schema; never edit by hand
│   ├── config/                # Shared lint/typecheck/test configuration
│   └── mobile-runtime/src/
│       ├── application-shell/  # App providers and composed NativeKit shells
│       │   ├── navigation/     # Client tabs + admin capability navigation
│       │   └── route-gates.tsx
│       ├── features/
│       │   ├── entry/         # Welcome, login, recovery
│       │   ├── onboarding/    # Invite, consent, profile, KYC, security, summary
│       │   ├── home/          # Client/Admin role-specific dashboards
│       │   ├── finance/       # Wallet, deposits, transfers, withdrawals, approvals
│       │   ├── grow/          # Programs, Goals, Rotations/MGR, Investments
│       │   ├── community/     # Organizations, people, members, invitations, offices
│       │   ├── approvals/     # Scoped business approval journeys
│       │   ├── notifications/ # API-backed inbox and settings
│       │   ├── security/      # TOTP, PIN, sessions, recovery
│       │   └── settings/      # Profile, workspaces, appearance, preferences
│       ├── permissions/      # API-derived capability and scope selectors
│       └── hooks/            # Shared app hooks only
├── vendor/
│   ├── uvse-nativekit-<version>.tgz
│   └── SHA256SUMS
├── scripts/
│   ├── sync-nativekit.sh
│   ├── verify-nativekit-architecture.mjs
│   ├── verify-ui-boundaries.mjs
│   ├── verify-route-parity.mjs
│   ├── audit-hardcoded-styles.mjs
│   └── android-build-sequential.sh
├── tests/{integration,e2e,visual}/
└── docs/
    ├── nativekit-migration/
    └── implementation/
```

**Final-state difference from older folder-structure document:** **no `packages/ui-kit` or `packages/design-tokens` is retained as a second runtime UI system.** Remove these once all consumers, required asset ownership and migration compatibility are resolved and verified. If non-visual assets or fonts are still needed, move them to their rightful owner (NativeKit source, app assets, or approved shared asset package), preserving Expo asset paths and app identifiers. Do not create empty directories just to match the diagram.

### Mandatory inventory outputs

Create `SCREEN_INVENTORY.md` and `DIRECTORY_MIGRATION_MAP.md`, including **every** Expo Router file in both apps, feature name, audience, required permissions, API endpoint/contract, old UI imports, verified NativeKit exports, theme/responsiveness, old behavior and test state. Record route parity before any move; preserve deep-link schemes and existing route URLs. Map all legacy UI components, tokens and local hardcoded styles in `COMPONENT_MAP.md`.

## 4. NativeKit full-cutover engineering rules

### 4.1 Package and styling foundation (P0)

1. Inspect actual `@uvse/nativekit` exports, `packages/nativekit/package.json`, exact installed tarball content, transitive dependencies and support packages. Never invent export names or assume a showcase-only import path is public.
2. Verify **React, React Native, Reanimated, Worklets, NativeWind v5, `react-native-css`, Tailwind v4 and `react-native-svg`** resolve compatibly and without accidental duplicated singleton instances in Client and Admin. Ensure NativeWind v4/Tailwind v3/`react-native-css-interop` legacy paths are gone from the *runtime* graph.
3. Keep native and web CSS distinct where necessary. **Investigate and fix** unsupported native CSS declarations and remount warnings; use valid native token declarations instead of silencing the logger. Do not accidentally load browser resets into native CSS.
4. Mount **one canonical NativeKit provider integration** per app through shared app-level composition; map persisted light/dark/system preference to provider semantics. Avoid two independent palette engines, stacked conflicting providers or app-local reimplementations of NativeKit UI.
5. Verify **Expo font native-binary integration**. The known Admin Ionicons `AssetRegistry.getAssetByID` failure must be retested on a freshly installed APK, not only after `expo start`. Inspect `expo-font` config plugin, actual family names and bundled files; verify both app binaries, not just web and not just the Client probe. Ensure safe failure state and no silent icon fallback hiding a broken native font registration.
6. Implement/normalize **IBM Plex Sans headings**, **Inter body**, **Fira Code numerical/OTP/finance readouts** as the approved visual stack. The old app manifest has Cabinet/Satoshi/JetBrains assets: map deliberately; do not leave competing typography definitions. Verify real native font rendering on device and fallback/accessibility. Do not distribute font binaries inside prompts/reports.
7. Use a fresh immutable `.tgz` package version + `SHA256SUMS` and locked package manifests. `uvse-nativekit` builds/packages; `uvse-mobile/scripts/sync-nativekit.sh` verifies and copies; both apps consume the *same* approved immutable version. Changing a NativeKit primitive requires repack, hash, lockfile update, import smoke and both apps' QA.
8. Make NativeKit upstream the single source of UI components and semantic tokens. UVSE-specific route composition belongs to `mobile-runtime` but should not own generic `Button`, `Card`, `TextField`, `Tabs`, `Modal`, `Toast`, dock, sheet, badge, balance visual, skeleton, table, chart or onboarding stepper implementations.
9. Do **not** solve a missing capability by wrapping old UI-kit widgets or importing internal NativeKit `src/` paths. Implement missing *reusable* capabilities upstream, with component/visual/a11y/packaging tests.
10. Wire architecture checks and ESLint `no-restricted-imports` to prohibit **new** legacy visual imports immediately; add zero-legacy-import CI gate when cutover is complete. Ban new duplicated primitives and unapproved hardcoded colors/shadows/font/radius values in feature screens; allow narrowly documented exceptions for calculated/chart/platform styles.

### 4.2 Full old UI retirement — explicit requirement

Produce a machine-generated removal register containing file path, import, consumer, replacement, test evidence and deletion commit for:

- `@undugu/ui-kit` UI components and app dependencies;
- legacy token runtime/theme providers, standalone CSS and NativeWind v4 patterns;
- old asset/font references whose intended ownership moved to NativeKit or app-only launcher assets;
- duplicate app-local generic visual widgets and style constants;
- stale README/AGENTS/architecture statements asserting NativeKit is deferred.

Do **not** remove auth/finance/scope business code simply because it lives beside legacy UI. Final acceptance means **no app/runtime UI imports or dependencies remain on `@undugu/ui-kit`**, no secondary visual palette provider remains, old package directories are retired only after automated import audits and complete route/device coverage. If removal cannot safely be finished in one increment, document a bounded staged route list and continue with the next slice—do not declare project completion.

## 5. Visual product specification (use the HTML as reference)

### Shared look and feel

- UVSE green/cream/gold direction from the supplied interactive prototype: forest-green gradients, warm off-white/cream canvas, restrained gold accents, subtle background/topographic or vector patterns, soft elevation, delicate borders and high-contrast dark forest surfaces. Compare against current NativeKit palette and deliberately add/update *UVSE brand semantics upstream*; avoid a second app theme. Maintain accessible color contrast.
- IBM Plex Sans headings; Inter interface/body; Fira Code aligned numeric/money/OTP as appropriate. Do not hardcode fonts separately per screen.
- Compact information architecture with **tabs, sections, accordions, bottom sheets and contextual actions** to reduce excessive scrolling. Clear surface hierarchy, good density and readable forms. Prefer the NativeKit showcase's vetted dock/shell behaviors and the supplied interactive prototype's UX hierarchy.
- Meaningful icons, avatars, empty/loading/error/success states, progress, optimistic status only where safe, confirmation dialogs for consequential actions, toast/snackbar feedback, retry and offline handling. Never let a success toast claim unconfirmed provider settlement.
- Responsive on **small phones, ordinary phones and tablets**, both orientations where meaningful; adapt a bottom dock into rail/sidebar on tablets without changing capability/route meaning. Honor keyboard, safe-area insets, dynamic type, TalkBack, 44–48dp touch targets, focus and modal escape, reduced motion.
- Both Client and Admin have a compact top bar with **workspace/organization identity**, notifications entry, profile/settings, current role and appearance/workspace switching as permitted; avoid misleading company/role names in shared chrome.
- The HTML prototype's seeded names, financial figures, notifications and actions are **demonstration only**. Use live authorized API data, explicit fixture labels in tests, and robust empty/unavailable states. Do not fabricate “Deposit successful”, ledger balances, organization counts, approvals or payment histories.

### Client app

**Client bottom navigation, exact order:** **Home → Finance → Grow → Community → Settings**. **Grow** is the visually dominant central destination. Provide a separate accessible/contextual action FAB with menu/actions for **Programs, Goals, Rotations, Investments** as applicable. Never create a sixth duplicate Grow tab or promote an unavailable domain to a functioning financial product.

- **Welcome / Entry:** polished branded welcome, distinct Join, Sign in and Resume setup actions; correct member audience; accessible light/dark; no confusing self-registration if invitation proof is required.
- **Onboarding:** exact server-compatible journey: invitation resolution; current separate legal consents; email proof and retry; password; profile; optional/private KYC; TOTP and recovery acknowledgement; mandatory Wallet PIN; live summary; confirmation and server-authorized activation; resume after interruption. State/order must follow the actual FastAPI contract, not prototype assumptions.
- **Home:** personalized membership/workspace identity, accessible welcome, wallet snapshot, upcoming tasks/activities, recent activity, useful quick actions and community/goal progress—all actual API data.
- **Finance:** prominent NativeKit wallet balance card with show/hide amount, KES, **Deposit / Send / Withdraw** capability-checked actions, **inflow/outflow** immediately beneath balance, recent activity tabs, detailed statements, pending/error reconciliation and responsive review/confirmation flows. Never credit wallet from local STK press; wait for backend settlement.
- **Grow:** Programs, Goals, Rotations/MGR and Investments tabs; participation and invitation workflows; deadline/target progress, partial contributions, approvals, escrow lifecycle, receipts/refunds and empty/unavailable states. Use actual API feature flags and permitted access. Unsupported investments/savings/loans are clearly future/disabled—not fake accounts.
- **Community / People:** CBO and optional Group identity; privacy-filtered members of authorized Group, searchable people/groups, role badges, membership/approval/invitation statuses, scoped member actions and clear no-permission views.
- **Settings / Security / Notifications:** profile and personal details, linked account visibility where permitted, workspaces, appearance, session list/revoke, sign out/all, TOTP/wallet PIN/recovery, verified inbox read/archive, notification preferences where implemented, privacy/legal/help and supported offline/error states.

### Admin app

- **Admin Welcome / Identity:** Staff invitation is visibly distinct from Member community joining. No staff-as-member masquerading. Reuse NativeKit foundation and onboarding presentation, but keep Admin proof, role, organization scope and TOTP requirements independent.
- **Home / Workspace:** role-specific summary and tasks; scope breadcrumb, branch/CBO/group identity, people/groups/finance/approvals, alerts, pending reviews, audit activity. Use API-returned capability state. Different roles should not see a generic all-powerful dashboard.
- **Community / Organization management:** authorized **Branch/CBO/Group** list/search/create/read/update/archive; contact/documents; memberships; invitations; people, role/grant changes and executive appointments; lifecycle blockers and retry. Add missing API routes where required, with strict server-scope tests.
- **Finance & Approvals:** organization wallet summaries; deposit/withdraw/transfer initiation/review; explicit approvals (including distinct actors and thresholds), escrow dual approval, audit trace, pending/failed/reconciled states. No local fee enforcement or forbidden role shortcut.
- **Grow Admin:** scoped program creation/review, contribution invitations/assignment, partial payments, matching where actually supported, escrow/custody, MGR full round, close/cancel/extension/refund/settlement with audit and notification coverage.
- **Settings / Compliance / Audit / Notifications:** profile, security, role/workspace switching, KYC and lost-factor review where authorized, scoped audit search, notification operations only where supported, theme and correct session boundaries.

### HTML prototype screen coverage to inventory

The prototype presents Client Home, Finance, Community, Grow, Invitations, Notifications, Settings, Security, full onboarding and Sign in; Admin Dashboard, People & Groups, Organization Finance, Grow, Invitations, Escrow Approvals, Notifications, Settings, Security, full onboarding and Sign in. Map these to **actual** routes/API permissions. Also inventory additional real routes absent from the HTML: workspace switching, factor recovery, KYC/review, audit, PIN, approvals, membership actions and session management.

## 6. Role and authorization acceptance matrix

Use the current `uvse-api` domain policy and OpenAPI as final authority; reconcile these intended duties with current implementation and add missing routes/tests rather than granting access in UI:

| Persona | Intended scope and UI actions | Mandatory negative checks |
| --- | --- | --- |
| Client Member | Own profile/finances; own CBO and optional Group; directory only for authorized own group; Grow participation/invitation | No arbitrary Group/CBO directory, cross-member secrets, Admin actions, other wallets |
| Executive (Chairperson / Secretary / Treasurer) | Separate equal Client-member appointments; propose/initiate authorized organization programs/transfers as policy allows | No Admin role, no approval of own proposal, no privilege by job title alone |
| Group Leader (Admin) | Own Group people, invitations, placements, executives, authorized operations | No sibling Group/CBO/Branch management; no unauthorized cross-approval |
| CBO Admin | Own CBO, child Groups, scoped members/invitations/roles/decisions | No unrelated CBO or ancestor Branch bypass |
| Branch Admin | Assigned Branch descendants and custody roles as expressly allowed; Branch-origin transfer policy | No sibling Branch or Foundation override |
| Foundation Admin | Only defined descendant hierarchy, bootstrap/security/operations within approved policy | No global bypass of financial, legal, privacy or role separation |
| Support/audit operators | Least-privilege assigned cases/logs only once implemented | No arbitrary KYC content, funds transfer or global account access |

Test **allow + deny + revoked + stale session + changed scope + wrong audience + concurrency** across every impacted route family. A hidden/disabled button is not security; negative FastAPI tests must prove denial.

## 7. Parallel readiness lane — API, operations and evidence

Do **UI engineering and readiness engineering together**, but protect financial/security changes behind independent acceptance gates. Do not let a frontend release claim that a backend domain is ready merely because its screen renders. Maintain one cross-repo traceability table per journey: **screen → API contract → actor/scope → persisted state → audit action → inbox/email recipient → automated test → device evidence → sandbox/production evidence → owner → status**.

### P0 — production money/account launch blockers (must close before GO)

1. **Owner/legal/product decisions.** Fill the non-secret `uvse-production-readiness-inputs-needed.md` register. Identify production host/region, ops owner, managed PostgreSQL and backup/PITR/restore owner, secret manager, public HTTPS ingress owner, Daraja sandbox test owner, Resend sender/domain owner, worker scheduling/alerts, support coverage and legal Kenyan funds/custody/compliance reviewer. Record undecided items with owner/date. Never paste credentials, recovery codes, KYC documents, callback capability URLs, personal numbers or raw transactions into docs/chat.
2. **Production infrastructure and security.** Define separated service identities and DB migration/runtime roles, managed encrypted backups and recovery drills, TLS/ingress/WAF, secrets rotation/KMS, observability/alerts, redacted logs, availability/incident response and one-shot first-admin operator ceremony with dual control. Production config must not reuse local Greek fixtures/secrets.
3. **Daraja real sandbox journeys.** Confirm test host/provider configuration and public callback ingress; verify actual STK prompt → callback → balanced wallet credit; B2C withdrawal request/status/callback/fees; reversal requested by owner and full original debit restoration only after confirmed provider success; duplicate/mismatched/late/corrupt callbacks, reconciliation and retry. Capture sanitized provider/ledger/journal/audit/outbox evidence tied to commit and test session. **Never initiate real-money flows without explicit owner authorization**.
4. **Finance correctness and escrow.** Disposable PostgreSQL integration/fault-injection tests: member/member, organization/internal, Branch subtree transfers, split/bulk exact allocation, wallet holds, insufficient funds, idempotency/replay, changing payload, simultaneous approvals, partial Grow payments, dual custody + owner approval for escrow release/refund, payer-source refunds, full MGR round and cancellation. No self-approval and no ledger mutation from UI guesses.
5. **Audit and notifications coverage.** The audit recorded **82 literal actions, 95 literal call sites, 32 dynamic call sites** but recipient/channel policy **incomplete**. Resolve dynamic actions and map actor/audience/scope/resource/outcome, safe metadata, transactional boundary, recipient(s), in-app/email behavior, opt-out/critical overrides, language, escalation, failures, rollback and tests for all IAM, org, KYC, Finance, Grow, provider, workers and Support. Prove audit append-only and privacy isolation.
6. **Resend and workers.** Confirm verified domain/sender and approved test recipients; bounded encrypted email outbox delivery, bounced/complained/suppressed recipient handling, retry/dead letter, webhook validation. Install and monitor appropriate contribution/reminder/email worker/timer only on approved host; test lease, duplicate idempotency, shutdown/restart/retry/disable, queue-age alerting. In-app uses PostgreSQL. Do not imply “read” merely because email provider says delivered.
7. **Support.** Record accountable external staffed support process with urgent finance/recovery escalation, privacy, SLA and languages **or** implement audited, scoped FastAPI cases, assignment, safe evidence, escalation, replies and notification policy. A decorative “Help” screen is not Support capability.
8. **Independent security assurance.** Complete permitted deep scanner or equivalent independent code/security review and negative tests for scope, session/replay, idempotency, provider callbacks, KYC/recovery access, audit/secret leakage and DB role limits. Previous scanner failure was **not a pass**.

### P1 — complete role/workflow readiness

- **Organizations:** scoped Branch/CBO/Group list/search/create/read/update/archive/decommission/contact/document routes, child hierarchy blockers (`409`), invitation list/resend/revoke, assignment/grant lifecycle, membership approval/suspension/reactivation/ending/transfer and exact role matrix; integrate real Admin Community forms, error recovery and toasts.
- **IAM:** current-device Client/Admin invitation, TOTP, refresh/reuse detection, session list/revoke/all, legal version mismatch, expired proof, setup interruption/resume, audience crossover denial, account-link proof and photo-ID lost-factor recovery under reviewer retention policy.
- **Grow:** reconcile tracker’s conflicting “matched target implemented/open” claims; acceptance examples for fixed/matched targets, cross-organization participation, welfare privacy, late deadline, extension/cancellation, recurrence/MGR rotation, payer-source refunds and beneficiary payouts; preserve pending/failed states.
- **Legacy contribution routes:** inspect nine old `/finance/contributions` operations and client methods; plan versioned deprecation and migration only after all real Grow callers and history implications are resolved. No new UI callers to old endpoints.
- **Notifications, KYC and audit UX:** consent and privacy, authentic inbox state, authorized reviewer and scoped search, dead-letter recovery if operated; real API policies throughout.
- **Documentation:** correct current-facing docs that falsely describe Django ownership, missing recovery routes, old Grow status or deferred NativeKit. Mark historical snapshots as dated; do not rewrite past evidence.

### P2/P3 — tracked, not silently declared done

- Future Web Client/Admin parity only after FastAPI audiences and policy stabilize; no Django gateway. `uvse-surfacekit` remains a separate optional future web UI effort.
- iOS, large tablet, landscape, accessibility, optional push notification lifecycle, optional NativeKit modules and shared design-token convergence each get explicit owner/tests/status. App screenshots on one Samsung do not prove iOS/tablet support.
- NativeKit pre-release status (`0.2.0-alpha.1`, NativeWind v5 prerelease) remains a release risk. Implement consumer verification and explicit approval before production certification.

## 8. Implementation phases — perform work, not just propose it

**Execution rhythm:** After baseline, work in small vertically complete slices, one repo/branch/PR at a time as necessary. A slice is done only after API contract behavior, native UI, tests, screenshot proof and migration cleanup pass. Keep one rolling cross-repo readiness ledger; do not block safe UI work waiting for production-host decisions. Do not perform unapproved financial/provider operations merely to finish a screen.

### Phase 0 — Baseline and no-regression checkpoint

- Inspect all worktrees/branches/SHAs, dirty files, package graph and installed toolchains; report what is on `main`, what is local-only and what is unpushed. Preserve unrelated work.
- Read authoritative docs, update `BASELINE.md`, screen and component inventories, route/deep-link snapshot, native build baseline and known warnings; tag previous claims `dated` vs `reverified`.
- Run non-destructive checks for `uvse-mobile` and `uvse-nativekit`; inspect latest API tests/migrations. Do not run migrations on any non-disposable database by default.
- Inspect fresh Admin/Client APK and device app metadata; reproduce or close font/CSS issue with a **fresh installed binary**, with evidence and root cause.

### Phase 1 — Finish and prove NativeKit P0 integration

- Fix actual native font/Icon asset registration and CSS/remount warnings at the correct upstream/app host boundary.
- Normalize styling/runtime, provider placement, Expo plugins, NativeKit package SHA/version and CSS exports; include native Android and web build/Metro checks.
- Execute both app probes on Samsung, including light/dark/system; test modal, toast, text field, button, card, navigation, fonts and accessibility; log APK sha, install, screenshots and logcat.
- Ensure all new UI imports are NativeKit. Lock in one canonical provider and no duplicate runtime engines.

### Phase 2 — Entry, onboarding, security migration

- Replace old UI kit presentations for Welcome/Login/Join/Invite/Consent/Profile/KYC/TOTP/Recovery/Wallet PIN/Summary/Success/Resume, **both apps**.
- Preserve/extend API contracts; never skip legal proof, PIN, real TOTP, recovery acknowledgement or server activation. Include negative and resume tests.
- Ship tested route-by-route replacements and remove corresponding old UI imports; add component/route parity documentation.

### Phase 3 — Shared shell, navigation and responsive system

- NativeKit-driven top header, bottom navigation, dominant Grow, contextual FAB, tablet rail/sidebar, role-aware Admin shell, notifications, profile/workspace switching, state surfaces and semantic theme. Keep exact Client nav order.
- Use verified public kit exports; implement truly missing reusable compositions upstream, repack/pin in both apps. Role destinations are capability-aware.
- Add responsive/safe-area, large fonts, theme, keyboard and TalkBack tests and screenshots.

### Phase 4 — Client core UI with API behavior

- Client Home, Finance wallet/deposit/send/withdraw, transaction history and states, Grow Programs/Goals/Rotations/Investments, Community directory/invitations, Notifications/Settings/Security.
- For each screen: preserve API integration; validate real authorized state/error/empty/pending, role denials, retry and notification/audit changes; test on Samsung with light/dark.
- Do not enable future unimplemented investments or falsely label a pending callback completed.

### Phase 5 — Admin hierarchy and role-specific UX

- Admin dashboards for Foundation/Branch/CBO/Group, Community/people, hierarchy, invitations, memberships, executive appointments, Finance/approvals/escrow, Grow, audit, KYC/recovery and Settings.
- Where API route is missing, implement in API with schema, migrations if needed, permission/negative tests, audit and notifications; regenerate typed client contracts. Keep backend change in a separate reviewable PR; do not invent API responses.
- Real role-specific device journeys, including wrong-scope denial and revocation behavior.

### Phase 6 — Legacy UI removal and NativeKit ownership closure

- Verify **zero `@undugu/ui-kit` visual imports**; remove dependency and package (once all assets and nonvisual code are accounted for); remove legacy token runtime and conflicting styles after token/asset audit; retain only one design-system source in NativeKit.
- Move generic visual improvements upstream; publish changed immutable tarball, hash and lockfile. Add AST/import-boundary and no-hardcoded-value checks. Complete migration map with “removed” evidence.
- Full route parity, app identities/deep links, contract checks, native device smoke and accessibility snapshot comparison. No indefinitely retained temporary forwarding adapter.

### Phase 7 — P0/P1 production readiness closure (parallel lane)

- Close P0 owner/ops/legal decisions and backend work independently as readiness allows; implement missing P1 organization and policy contracts; fill audit/notification matrix.
- Run disposable-DB failure/replay/concurrency tests, then approved Daraja/Resend sandbox and worker operational rehearsals with sanitized logs. Capture DB recovery and independent security review evidence.
- Do not mark the launch gate GO without legal, product, finance operations and security approval.

### Phase 8 — Fresh release rehearsal and final review

- Fresh clean/frozen installs and package hash check; lint/type/test/contract/API/DB migration checks; both native Android build variants; install/launch on device; route and light/dark screenshots; selected tablet/iOS checks or mark unverified.
- Reconcile every readiness gate with linked evidence and responsible owner; create explicit `GO` or `NO-GO` signed decision, with open risks and rollback.
- Scope future work honestly. A “successful Android debug APK” is **not** a production release or provider settlement.

## 9. Memory-efficient local Android development — adopt as team instructions

### Verified workstation context (17 November)

- HP OMEN 15-ek0xxx; Intel i7-10750H (6 physical cores / 12 threads); installed 16 GiB RAM (Ubuntu ~14 GiB usable); 512 GB NVMe; Ubuntu 26.04.1 LTS, Wayland.
- Root ext4. Existing `/swap.img` = 4 GiB and `/swapfile-android` = 12 GiB, both active; corresponding `/etc/fstab` entries were confirmed. Ubuntu may display approximately 15 GiB total because of display rounding. No need to alter partitions or add more swap.
- Java 17 and `JAVA_HOME=/usr/lib/jvm/java-17-openjdk-amd64` previously verified; all four Android apps showed Gradle wrapper **9.4.1**. Do not upgrade JDK, AGP, Gradle, Expo or native stack merely to chase the Gradle 10 deprecation notice; verify actual resolved AGP before planning an upgrade.
- The user reported Mianni Admin, Mianni Workflow, UVSE Admin and UVSE Client sequential debug APK builds **PASS** with resource controls. Last reported UVSE Client run: `BUILD SUCCESSFUL in 1m 35s`, 525 actionable tasks (63 executed, 1 from cache, 461 up-to-date). These are user-reported evidence, not new Codex-run checks.

### Global Gradle profile (already established on this workstation)

Inspect `~/.gradle/gradle.properties` before editing. Preserve all unrelated existing settings. The known working profile is:

```properties
org.gradle.jvmargs=-Xmx3g -XX:MaxMetaspaceSize=768m -Dfile.encoding=UTF-8
org.gradle.workers.max=2
org.gradle.parallel=false
kotlin.daemon.jvmargs=-Xmx1536m -XX:MaxMetaspaceSize=512m
org.gradle.caching=true
org.gradle.daemon.idletimeout=600000
```

Project files may still declare `org.gradle.jvmargs=-Xmx2048m` and `org.gradle.parallel=true`; user-level Gradle properties take precedence for duplicate keys. Confirm effective behavior; do not blindly edit all generated Expo `android/gradle.properties` files. Never put machine-specific swap paths into Git. Memory limits cover Gradle/Kotlin heaps, **not** all C++/Ninja subprocesses; inspect actual pressure if native compilation still spikes.

### Daily build practice

- Build **one Android app at a time** on 16 GiB RAM; do not run Gradle, concurrent Metro bundlers, emulators and unnecessary Docker services together if memory becomes tight. Prefer authorized physical Samsung SM-A165F testing.
- Verify device ABI: `adb shell getprop ro.product.cpu.abilist`. For a compatible Samsung, use `-PreactNativeArchitectures=arm64-v8a` **for local debug/device tests** to avoid compiling all four ABIs. Never silently restrict release artifacts to one architecture; verify distribution requirements separately.
- Build without `clean` by default and preserve Gradle cache/incremental tasks. Example from each app's **actual** `android` directory:

```bash
set -o pipefail
./gradlew :app:assembleDebug \
  -PreactNativeArchitectures=arm64-v8a \
  --max-workers=2 --no-parallel --console=plain \
  2>&1 | tee "$HOME/android-build-logs/$(basename "$(dirname "$PWD")")-$(date +%Y%m%d-%H%M%S).log"
```

- For `uvse-mobile` use `make doctor`, `make android-devices`, inspect `make android-apk-client` / `make android-apk-admin` and `make client` / `make admin` before running; preserve Makefile's installed-app/ADB reverse/API port workflow. If Make targets omit `reactNativeArchitectures`, add safe documented override rather than bypassing project environment. Use `ANDROID_SERIAL` if USB and wireless ADB transports both appear; do not target an arbitrary connected device. Prefer dev-client over Expo Go when native modules require it.
- Avoid `expo prebuild --clean` unless config-plugin/native-file changes genuinely require regeneration and the current native tree has been backed up or is reproducible. Native **font** plugin changes require a new native build and install, not merely clearing Metro cache.
- Capture memory while building (separate terminal):

```bash
watch -n 2 'free -h; echo; swapon --show; echo; ps -eo pid,comm,rss,%mem --sort=-rss | head -14'
```

- On failure, preserve `--stacktrace`/build log and inspect `sudo journalctl -k -b` for OOM and `journalctl -b -u systemd-oomd` if appropriate. Differentiate Java heap failure, Kotlin daemon OOM, C++ compile failure, OS OOM and Expo runtime font/bundle errors.
- `./gradlew --status`, `jps -lv` help inspect Gradle daemons; when no builds are running, `./gradlew --stop` may reclaim idle version-matched daemons. Do not stop in-use daemons; do not `swapoff` just to clear used swap.
- `--warning-mode all` helps catalog deprecated plugin APIs. Android `applicationVariants`/`libraryVariants`, `android.newDsl=false` and `android.builtInKotlin=false` warnings are migration debt; do not remove compatibility switches without proof against the installed Expo/AGP set.

### Implement a durable scripted build runner

Create or improve `uvse-mobile/scripts/android-build-sequential.sh` and document its CLI. It must: (a) select Client/Admin/all; (b) verify directory and Gradle wrapper; (c) honor `ANDROID_SERIAL` for installation only; (d) default to `arm64-v8a` debug; (e) support an explicit *all-ABI release/verification* mode; (f) use `--max-workers=2 --no-parallel`, caches and per-app logs with timestamps + SHA; (g) stream real exit code using `set -o pipefail`; (h) stop on first failure; (i) record build duration, output APK path and SHA-256; (j) never delete worktrees, credentials or unknown caches; (k) print memory/swap before and after and optionally time-series/peak RSS; (l) avoid claiming a device pass unless actually installed/launched/logcat-checked.

### JS/Expo/FastAPI commands — discover exact package manager first

```bash
# Repository root: uvse-mobile. Respect its packageManager (historically pnpm 11.18.0)
node --version
node -p 'require("./package.json").packageManager'
corepack pnpm install --frozen-lockfile
corepack pnpm contracts:check
corepack pnpm lint
corepack pnpm typecheck
corepack pnpm test
corepack pnpm build

# uvse-nativekit: use its own packageManager (historically pnpm 12.9.1)
corepack pnpm install --frozen-lockfile
corepack pnpm verify
corepack pnpm pack:local
(cd artifacts && sha256sum -c SHA256SUMS)
# Run packed Android smoke only if actual script exists, report exact result.

# uvse-api: inspect pyproject, Makefile and project docs; typical guarded checks
uv sync --frozen
uv run ruff check .
uv run ruff format --check .
uv run mypy .               # If this is the verified configured target
uv run pytest                # Disposable/test DB only, never shared production DB
# Inspect supported Alembic commands/DB target; do not run production migrations by default.
```

Node/pnpm version is **per repository**, not necessarily the HP OMEN's currently active global Node version. Preserve lockfiles, do not run `pnpm add` from the wrong package manager context, and verify Expo peer constraints before upgrades. No CI status may be labeled passed unless the workflow/job actually ran.

## 10. Mandatory test and release evidence matrix

Each implementation slice must include at least:

| Layer | Evidence to produce | Blocks |
| --- | --- | --- |
| Code/source | current commit/branch/dirty state, diff, package SHA, export/architecture scan | Every slice |
| API contracts | regenerated deterministic OpenAPI types + diff; endpoint behavior and explicit scope/deny tests | Every affected business slice |
| NativeKit | packaged-public-export smoke, theme/styles/provider, no duplicate singleton engines, component tests | NativeKit changes |
| Client UI | real route parity, light/dark UI, loading/error/empty/pending, sensitive fields masked | Client screen migration |
| Admin UI | distinct audience, role-specific authorized screens, wrong-scope denial, light/dark | Admin screen migration |
| Android build | native debug APK output, Gradle task result, APK SHA, exact ABI, no OOM, logs | Native modifications |
| Device runtime | fresh installed APK, correct device/ABI, logcat no red screens/Font AssetRegistry error, screenshots/video manifest | P0 NativeKit acceptance |
| Accessibility | TalkBack focus, hit target, dynamic font, contrast, keyboard/sheet safe areas, reduced motion | Visual cutover |
| Money/API | true journal/hold/audit/outbox and concurrent replay/denial tests; no false success | Finance/Grow readiness |
| External provider | approved sandbox STK/B2C/Resend callback/delivery correlated and sanitized | P0 production GO |
| Operations | worker schedule/alerts/dead letter, backup/restore/secret/rollback rehearsal | P0 production GO |
| Governance | owner/legal/support/security signoffs and risk register | Final GO |

Minimum **visual** cases per migrated route: light phone, dark phone, loading or error, empty or unavailable as relevant, failed/denied action, and tablet for principal dashboards/forms/data-heavy screens. Save screenshot manifest with device ID/model, APK hash, API fixture/environment label, app role, route/theme/state, UTC timestamp, filename SHA and reviewer; do not expose secret values in images. Tests should prefer synthetic/approved Greek fixtures and an isolated disposable DB.

**Never claim**: `CI passed` without scheduled jobs; `installed` from an APK compile; `font fixed` from source config only; `money moved` from button tap; `settled` from pending callback; `notified` from queued email; `production-ready` from a beautiful design.

## 11. Readiness input register: do not ask for secrets

Maintain `uvse-api/docs/implementation/uvse-production-readiness-inputs-needed.md` with a matrix of non-secret `decision | owner | target date | status | evidence link`. At minimum capture:

- Production provider/region and API/worker service owner;
- database, PITR/recovery retention/RPO/RTO, migration/runtime role and restore-test owner;
- approved secret manager and production key custodians (**names only**, no secret values);
- TLS ingress / Daraja sandbox callback owner and privacy/redaction policy;
- sandbox STK/B2C operator and approved test session (no PIN or private numbers);
- Resend verified sender/domain/webhook/bounce/complaint/alert owner;
- bounded scheduler/workers owner and monitoring/alert channel;
- legal Kenyan pooled-funds/escrow/fee/reversal/privacy reviewer and review date;
- staffed Support versus API case-management launch strategy and escalation owner;
- first Foundation Admin dual-control operator/backup and secure recovery process;
- policy owners for role matrix, fees/thresholds, notification recipients, KYC retention, Grow matching/welfare;
- mobile-only versus future web launch decision; iOS/tablet/push timing.

Do not stall ordinary local UI work for unresolved hosting/vendor decisions, but visibly mark affected launch actions as **BLOCKED** and prevent unsupported screens from pretending to transact.

## 12. Documentation and outputs expected from Codex

Work with existing files if already present; do not overwrite previous valid evidence. Maintain:

```text
uvse-mobile/docs/nativekit-migration/
  PLAN.md
  BASELINE.md
  SCREEN_INVENTORY.md
  DIRECTORY_MIGRATION_MAP.md
  COMPONENT_MAP.md
  DESIGN_SYSTEM_CONTRACT.md
  ROOT_CAUSE.md                  # Actual Font/CSS runtime investigation
  MIGRATION_STATUS.md
  QA_EVIDENCE.md
  RISKS_AND_DECISIONS.md
  RELEASE_CHECKLIST.md

uvse-nativekit/docs/
  CONSUMER_INTEGRATION_UVSE.md

uvse-api/docs/implementation/
  uvse-production-readiness-audit.md      # Date new addenda; preserve audit history
  uvse-production-readiness-inputs-needed.md
  uvse-readiness-traceability.md          # API/roles/audit/notification/operations
  uvse-production-go-no-go.md             # Remains NO-GO until all P0 verified
```

Recommended `MIGRATION_STATUS.md` columns: `App | Route | Before | NativeKit export(s) | API contract | Stage | Visual light/dark | Functional test | Physical device | Legacy imports removed | Owner | Evidence`. Stages: `NOT_STARTED`, `IN_PROGRESS`, `BLOCKED`, `CODE_COMPLETE`, `DEVICE_VERIFIED`, `ACCEPTED`. **Do not use `ACCEPTED` until API behavior and native evidence pass.**

Recommended readiness register columns: `Domain | P0/P1 | Existing source | Missing contract/ops/policy | Test | Provider/DB evidence | Device evidence | Owner | Due | State | Blocker | Release consequence`. Distinguish `NOT_RUN` from `FAIL` and `NOT_APPLICABLE`. Link to file paths and commit SHAs, not screenshots in chat alone.

Codex must generate project-specific `AGENTS.md` changes/working rules, a migration architecture guard, and verified reproducible local dev instructions. Preserve any existing `AGENTS.md` entries and worktree changes. A change affecting NativeKit must be tested in **both** Client and Admin. A change affecting financial/security policy requires backend denial and audit tests.

## 13. Branching, rollback, and review boundaries

Use existing branch conventions and worktree state. Suggested logical PRs, not instructions to create duplicate branches automatically:

1. NativeKit P0 remaining font/native CSS remediation and packed acceptance;
2. NativeKit-only onboarding/security presentation;
3. Shared app shell / tabs / themes / responsive patterns;
4. Client Home/Finance/Grow/Community/Settings;
5. Admin role/hierarchy/Finance/approvals/notifications;
6. Remove every legacy UI/tokens consumer + architecture guards;
7. API organization CRUD/scope and audit/notifications work, in separately reviewable backend branches;
8. Operational/provider sandbox/Support readiness evidence and release decision.

In every PR: original scope, changed files, migration map entry, before/after capture where relevant, build/test/contract logs, API/financial/regression assessment, rollback steps, open dependencies. Keep API and frontend diffs independently reviewable even when they form one user-visible vertical slice.

No force push, reset, automatic merge or default-branch direct update. Do not execute migrations, money movement, deletion or production secret rotation against non-disposable environments without approved owner action. If current worktree is dirty, preserve it and choose a safe worktree/branch/commit strategy; never overwrite user edits.

## 14. What to report after each work session

Use this format and **fill it with actual data**, not aspirational check marks:

```markdown
## UVSE NativeKit + Readiness Progress — YYYY-MM-DD

### Repository baseline
| Repo | Absolute path | Branch | HEAD | Upstream | Dirty/staged | Notes |
|---|---|---|---|---|---|---|

### What changed
- File paths and reason:
- NativeKit package version / SHA-256:
- Old UI imports removed / remaining:
- Screens migrated / routes remaining:
- Backend contracts/migrations changed (or none):

### Verified checks
| Check | Command/environment | PASS / FAIL / BLOCKED / NOT RUN | Evidence |
|---|---|---|---|

### Device verification
- Samsung model / ADB serial / ABI:
- Client APK SHA and installed result:
- Admin APK SHA and installed result:
- Light/dark, fonts, provider, CSS warning status:
- Screenshot manifest / logcat paths:

### Readiness status
- P0 gates closed with evidence:
- P0 gates still blocked (decision/owner/date):
- P1 org/role/audit/notifications progress:
- Security, legal, Finance and Support assessment:
- GO / NO-GO with exact reason:

### Next increment
- Smallest next end-to-end slice:
- Dependencies / user decisions (non-secret):
- Rollback checkpoint:
```

## 15. Definition of done

**NativeKit UI cutover is complete only when all are true:**

- Client and Admin use a single audited NativeKit provider, compatible style runtime, immutable packaged exports, unified brand semantics, typography and responsive navigation.
- Every screen in both apps has migrated to **real NativeKit visual primitives/compositions**; feature logic remains API-owned and route parity/deep links are intact.
- **Zero `@undugu/ui-kit` imports, visual dependency, duplicate generic component implementations or competing palette providers** remain in the shipped apps; old folders/dependencies removed after proven replacements.
- All relevant light/dark/system, Android physical-device, native-font, className/style warnings, responsive, accessibility and error-state tests pass with evidence.
- Security, onboarding, KYC, sessions, finance, Grow, notifications and organization permission behavior have not regressed.

**Production readiness is complete only when all are true:**

- The **P0** legal/operations/support/security owners have approved policy and hosting/backup/secret/incident procedures.
- Real approved Daraja sandbox and Resend/worker flows demonstrate accurate callback/delivery/reconciliation and alerting; financial ledger/escrow/approval concurrency passes independent verification.
- API audit and notification recipient-channel coverage is complete, including dynamic call sites; no cross-tenant/role/security bypass is found or remains unmitigated.
- Missing organization/role workflows for the declared launch scope are fully implemented and accepted; future/unavailable products are deliberately disabled.
- The release build (not just debug export) has fresh test evidence and independent security review; responsible stakeholders sign a recorded `GO` decision.

**Current default remains NO-GO.** A complete NativeKit visual refresh and four successful Android debug builds are significant engineering progress but do not themselves satisfy the financial production gates.

---

## 16. Immediate execution instruction — start here

**Begin implementation now** in the local workspace:

1. Read the five exact documents and current repo instructions. Print current status and reconcile the uploaded audit/addendum with actual local Git history, installed packages, device and APIs.
2. Record the real import/route/component inventory and baseline checks. Explicitly identify every remaining old UI-kit and token consumer; propose the exact migration sequence that eliminates them all.
3. Verify the already integrated NativeKit package on **fresh installed UVSE Client/Admin APKs**. Close the known Admin Ionicons/Font and CSS runtime warnings with device evidence, using the established 16-GiB-RAM/16-GiB-swap Gradle profile and sequential arm64 builds.
4. Implement the **first complete NativeKit-only vertical slice**: polished Client + Admin entry/onboarding presentation (or, if already migrated, the next unconverted route), including real FastAPI behavior, theme/phone/tablet consideration, loading/error/denied/interrupted/resume tests, screenshot manifest and removal of that slice's old UI components.
5. In parallel, establish the cross-repo readiness traceability register; identify source-proven missing API contracts versus owner-dependent P0 operational gates. Implement safe missing P1 contract work only with scoped tests; do not fabricate external provider or production evidence.
6. Run the full relevant checks, produce PR-sized commits and documentation, give a precise status report, and **continue through the prescribed phases** without asking for routine permission. Stop only for genuine external/owner/security approvals or unsafe irreversible operations. Do not merge or deploy without explicit authorization.

**Do not finish with a new plan only. Produce tested code, tracked migration progress, honest readiness evidence, and reproducible Android development instructions.**
