# UVSE Mobile — Recommended File and Folder Structure for Codex

**Companion to:** `UVSE_NATIVEKIT_CODEX_MIGRATION_MASTER_PLAN.md`. This structure is a target, not the current state of the filesystem. Codex must first inventory the local checked-out repositories.

## Recommended `uvse-mobile/` file and folder structure (TARGET)

> **Codex instruction:** This is a **proposed end-state structure**, **not** a claim that these files already exist. First inventory the user's checked-out repository and map existing files to these responsibilities. **Move or split files incrementally** only as their screen/workflow migration is tested. Do not recreate existing packages, alter application identifiers, break deep links, or reorganize the whole tree in the foundation PR.
>
> **Scope:** This tree describes **`uvse-mobile` only**. The reusable implementation of `@uvse/nativekit` remains in the **separate** `uvse-nativekit` Git repository. Do **not** copy that repository's `src/ui`, Gluestack components, theme files, icons, or packages into `uvse-mobile`.

### 1 Target repository tree

```text
uvse-mobile/
├── .github/
│   └── workflows/
│       ├── ci.yml                         # Existing CI: extend, do not blindly overwrite
│       └── nativekit-consumer.yml         # Proposed: packaged-kit, styling and Expo checks
├── AGENTS.md                              # Codex architecture and component-ownership rules
├── README.md
├── Makefile                               # Preserve existing Android/device commands
├── package.json                           # pnpm scripts; repo-wide verification gates
├── pnpm-workspace.yaml                    # apps/* + packages/*; one native dependency graph
├── pnpm-lock.yaml                         # Commit with every vendor/dependency update
├── turbo.json
│
├── apps/                                   # THIN Expo Router hosts — not UI libraries
│   ├── client/                             # @undugu/client-mobile
│   │   ├── app/
│   │   │   ├── _layout.tsx                 # Shared providers + Expo Router Stack
│   │   │   ├── index.tsx                   # Authority-aware entry/redirect
│   │   │   ├── welcome.tsx                 # Route re-exports feature screen
│   │   │   ├── login.tsx
│   │   │   ├── join.tsx
│   │   │   ├── invitation-code.tsx
│   │   │   ├── onboarding.tsx
│   │   │   ├── security-setup.tsx
│   │   │   ├── kyc-setup.tsx
│   │   │   ├── onboarding-summary.tsx
│   │   │   ├── member.tsx                  # Client home (keep existing route)
│   │   │   ├── finance.tsx
│   │   │   ├── grow.tsx
│   │   │   ├── community.tsx
│   │   │   ├── settings.tsx
│   │   │   ├── notifications.tsx
│   │   │   ├── security.tsx
│   │   │   ├── wallet-pin.tsx
│   │   │   └── ...                         # Keep ALL other current routes intact
│   │   ├── assets/                         # Native launcher/splash assets only
│   │   ├── global.css                      # Version-validated NativeKit host CSS
│   │   ├── global.native.css               # Only if validated platform-specific import is used
│   │   ├── metro.config.js                 # Verified NativeWind v5 + any SVG transform
│   │   ├── postcss.config.js               # Tailwind v4 pipeline
│   │   ├── babel.config.js                 # Remove obsolete NativeWind v4 transforms
│   │   ├── app.json                        # Expo native font and icon configuration
│   │   ├── package.json                    # Pinned @uvse/nativekit package dependencies
│   │   └── tsconfig.json
│   │
│   └── admin/                              # @undugu/admin-mobile
│       ├── app/
│       │   ├── _layout.tsx                 # Same design-system provider contract
│       │   ├── index.tsx
│       │   ├── welcome.tsx
│       │   ├── login.tsx
│       │   ├── join.tsx
│       │   ├── invitation-code.tsx
│       │   ├── staff-onboarding.tsx
│       │   ├── security-setup.tsx
│       │   ├── kyc-setup.tsx
│       │   ├── onboarding-summary.tsx
│       │   ├── workspace.tsx               # Admin role-scoped entry
│       │   ├── finance.tsx
│       │   ├── grow.tsx
│       │   ├── community.tsx
│       │   ├── approvals.tsx
│       │   ├── invite-member.tsx
│       │   ├── kyc-review.tsx
│       │   ├── audit.tsx
│       │   ├── settings.tsx
│       │   └── ...                         # Preserve current route paths and deep links
│       ├── assets/
│       ├── global.css
│       ├── global.native.css               # Only if required and tested
│       ├── metro.config.js
│       ├── postcss.config.js
│       ├── babel.config.js
│       ├── app.json
│       ├── package.json
│       └── tsconfig.json
│
├── packages/                               # Existing workspace packages; reuse them
│   ├── api/                                # @undugu/api — transport, typed API clients
│   │   └── src/
│   │       ├── client/                     # HTTP, auth headers, timeout, error adaptation
│   │       ├── endpoints/                  # API-owned endpoint wrappers, not UI
│   │       └── index.ts
│   ├── auth/                               # @undugu/auth — session/auth/storage
│   │   └── src/
│   │       ├── session/
│   │       ├── secure-storage/
│   │       ├── mfa/
│   │       └── index.ts
│   ├── contracts/                          # @undugu/contracts — generated FastAPI types
│   │   └── src/
│   │       ├── generated/                  # Generate; do not hand-edit
│   │       └── index.ts
│   ├── config/                             # @undugu/config — lint/TS/test config
│   │
│   ├── mobile-runtime/                     # @undugu/mobile-runtime — UVSE business UI
│   │   └── src/
│   │       ├── index.ts                    # Public app-runtime exports
│   │       ├── application-shell/
│   │       │   ├── MobileAppProviders.tsx  # Mount ONE NativeKitUIProvider + session
│   │       │   ├── ClientWorkspaceShell.tsx# Client-specific composition, not generic dock
│   │       │   ├── AdminWorkspaceShell.tsx # Role-aware shell composition
│   │       │   ├── route-gates.tsx         # Signed-in/setup/capability routing
│   │       │   └── navigation/
│   │       │       ├── client-tabs.ts      # Home, Finance, Grow, Community, Settings
│   │       │       ├── grow-actions.ts     # Programs/goals/rotations/investments routing
│   │       │       └── admin-nav.ts        # Destinations derived from scope/capabilities
│   │       ├── features/                   # BUSINESS FEATURES; UI imports from NativeKit
│   │       │   ├── entry/
│   │       │   │   ├── WelcomeScreen.tsx
│   │       │   │   ├── LoginScreen.tsx
│   │       │   │   └── PasswordRecoveryScreen.tsx
│   │       │   ├── onboarding/
│   │       │   │   ├── screens/
│   │       │   │   │   ├── JoinScreen.tsx
│   │       │   │   │   ├── InviteVerificationScreen.tsx
│   │       │   │   │   ├── PasswordConsentScreen.tsx
│   │       │   │   │   ├── ProfileScreen.tsx
│   │       │   │   │   ├── KycDocumentsScreen.tsx
│   │       │   │   │   ├── SecurityOnboardingScreen.tsx
│   │       │   │   │   ├── OnboardingSummaryScreen.tsx
│   │       │   │   │   └── OnboardingSuccessScreen.tsx
│   │       │   │   ├── hooks/              # Setup session and continuation logic
│   │       │   │   ├── flow/               # Step orchestration; server authority retained
│   │       │   │   └── tests/
│   │       │   ├── home/
│   │       │   │   ├── ClientHomeScreen.tsx
│   │       │   │   └── AdminHomeScreen.tsx
│   │       │   ├── finance/
│   │       │   │   ├── screens/
│   │       │   │   │   ├── ClientFinanceScreen.tsx
│   │       │   │   │   ├── AdminFinanceScreen.tsx
│   │       │   │   │   ├── WalletDetailsScreen.tsx
│   │       │   │   │   ├── TransferScreen.tsx
│   │       │   │   │   └── WithdrawalApprovalScreen.tsx
│   │       │   │   ├── hooks/              # Queries/mutations calling @undugu/api
│   │       │   │   └── tests/              # Balances, fees, authorization regression
│   │       │   ├── grow/
│   │       │   │   ├── GrowHomeScreen.tsx
│   │       │   │   ├── programs/
│   │       │   │   ├── goals/
│   │       │   │   ├── rotations/
│   │       │   │   └── investments/
│   │       │   ├── community/
│   │       │   │   ├── CommunityHomeScreen.tsx
│   │       │   │   ├── organizations/      # Branch/CBO/Group scope-aware flows
│   │       │   │   ├── people/             # Directory, members, invitations
│   │       │   │   ├── memberships/
│   │       │   │   └── roles/              # Capability-driven administration
│   │       │   ├── approvals/              # Business approval orchestration
│   │       │   ├── notifications/
│   │       │   ├── security/               # MFA, wallet PIN, protected actions
│   │       │   └── settings/               # Profile, app appearance, workspaces
│   │       ├── hooks/                      # Shared *application* hooks only
│   │       ├── permissions/                # Server-derived capability selectors
│   │       └── tests/
│   │
│   ├── ui-kit/                             # TEMPORARY @undugu/ui-kit migration adapter
│   │   └── src/                            # Forward to NativeKit, track removal
│   └── design-tokens/                      # TEMPORARY legacy token compatibility bridge
│       └── src/                            # One-way map into NativeKit semantics
│
├── vendor/                                 # Git-committed APPROVED packed archives
│   ├── uvse-nativekit-<version>.tgz
│   ├── uvse-nativekit-brand-uvse-<version>.tgz
│   ├── uvse-nativekit-workflows-<version>.tgz   # Add only when needed
│   ├── ...                                 # Optional validated packages, not every adapter
│   └── SHA256SUMS
├── scripts/
│   ├── sync-nativekit.sh                   # Copy/verify immutable kit archives
│   ├── verify-nativekit-consumer.mjs       # Exports, CSS, dependency singleton, provider
│   ├── verify-ui-boundaries.mjs            # Forbidden imports/duplicated primitives
│   ├── audit-hardcoded-styles.mjs          # Token compliance with documented exceptions
│   └── verify-route-parity.mjs             # No missing or changed Expo routes
├── tests/
│   ├── integration/                        # Auth/session/API and approval regressions
│   ├── e2e/                                # Device tests, if runner installed/configured
│   └── visual/                             # Light/dark phone/tablet baseline gallery
└── docs/
    └── nativekit-migration/
        ├── PLAN.md                        # Approved migration master plan
        ├── BASELINE.md
        ├── DIRECTORY_MIGRATION_MAP.md     # Old path → target path + PR + test
        ├── SCREEN_INVENTORY.md
        ├── COMPONENT_MAP.md
        ├── ROOT_CAUSE.md
        ├── DESIGN_SYSTEM_CONTRACT.md
        ├── MIGRATION_STATUS.md
        ├── QA_EVIDENCE.md
        ├── RISKS_AND_DECISIONS.md
        └── RELEASE_CHECKLIST.md
```

**Tree interpretation:** `@undugu/api`, `@undugu/auth`, `@undugu/contracts`, `@undugu/mobile-runtime`, `@undugu/config`, `@undugu/ui-kit`, and `@undugu/design-tokens` are **existing package identities**; the nested directories and proposed script/test names above describe the **target organization**. Codex must discover and respect the current filenames and public exports. The `vendor/` entries use placeholders, not literal installable filenames; use the manifest-derived archive names and versions that the validated packer actually produces. Do not add optional packages without a consuming feature.

### 2 Responsibility boundaries and import direction

| Location | May contain | Must NOT contain |
| --- | --- | --- |
| `apps/*/app/` | Expo Router route entry/re-export, navigation linking, minimal app setup | Duplicated screen implementation, repeated styles, API client code, generic UI widgets |
| `apps/*/{global.css,global.native.css,metro.config.js,...}` | Validated host integration of packaged NativeKit | Shadow token systems, NativeWind v4 and v5 running together, copied kit CSS |
| `packages/mobile-runtime/src/application-shell/` | App-specific provider wiring, role/route configuration, shells *composed from NativeKit* | Homegrown generic tabs/docks/buttons/cards/theme manager |
| `packages/mobile-runtime/src/features/**` | UVSE-specific screens, orchestration, hooks, client-safe validation, role-gated behavior | New cross-feature primitive components, arbitrary color/font/radius values, financial authority |
| `packages/{api,auth,contracts}/` | Backend contracts, typed transport, secure session | Visual components and theme constants |
| `packages/ui-kit/` | **Temporary** forwarding adapter with a deprecation/removal map | A permanent second design system or copied NativeKit source |
| `packages/design-tokens/` | **Temporary** compatibility mapping where needed | Independently selectable duplicate runtime palettes |
| `vendor/` | Immutable checksummed NativeKit `.tgz` package artifacts | Unversioned mutable source copies, plaintext credentials, manually edited tarballs |
| `uvse-nativekit` (separate repo) | All reusable visual primitives, compositions, semantic themes, icons, patterns, charts, modals, forms, navigation and accessible UI states | UVSE business API logic, authorization, fee calculation, real payment or consent enforcement |

**Allowed dependency direction:**

```text
apps/client, apps/admin
    → @undugu/mobile-runtime (application screens and flows)
    → @undugu/auth / @undugu/api / @undugu/contracts (where needed)
    → packaged @uvse/nativekit (host provider + visual primitives)

@undugu/mobile-runtime
    → @undugu/api + @undugu/auth + @undugu/contracts
    → packaged @uvse/nativekit and required extension packages

@undugu/ui-kit (temporary compatibility only)
    → packaged @uvse/nativekit

@uvse/nativekit
    ✗ MUST NOT import @undugu/mobile-runtime, @undugu/api, @undugu/auth
    ✗ MUST NOT import UVSE backend schemas or permissions
```

Do not create import cycles. Ensure `react`, `react-native`, `react-native-svg`, NativeWind and the styling runtime resolve as one compatible instance from the actual consuming Expo app. Do not source-link the kit into either app.

### 3 Preserve route and URL parity — thin entry example

The current **Client** root declares `welcome`, `login`, `join`, `invitation-code`, `onboarding`, `security-setup`, `kyc-setup`, `onboarding-summary`, `member`, `finance`, `grow`, `community`, `settings`, and additional security/account routes. The **Admin** root declares `staff-onboarding`, `workspace`, `approvals`, `invite-member`, `kyc-review`, `audit`, and additional shared routes. **Keep these route names and invitation deep-link behavior while migrating**; do not move them into route groups in the initial compatibility PR. A later Expo Router group reorganization needs an explicit route/deep-link parity test.

Example route file in `apps/client/app/finance.tsx`:

```tsx
export { ClientFinanceScreen as default } from "@undugu/mobile-runtime";
```

The **current** `@undugu/mobile-runtime` package exports only its root (`"."`). During migration, add the feature screen to its existing `src/index.ts` public barrel, **or** deliberately introduce and test explicit package subpath exports. Do **not** use a deep `@undugu/mobile-runtime/features/...` import unless that subpath is actually declared and supported in `package.json`.

The feature screen in `packages/mobile-runtime/src/features/finance/screens/ClientFinanceScreen.tsx` **composes** published NativeKit exports and renders API-driven UVSE data. Use **actual exported symbols**, confirmed against the installed artifact, not invented imports:

```tsx
// PSEUDOCODE — verify real export names and hooks before implementation.
import { Card } from "@uvse/nativekit/ui/card";
import { Button, ButtonText } from "@uvse/nativekit/ui/button";
import { useWalletSummary } from "../hooks/useWalletSummary";

export function ClientFinanceScreen() {
  const wallet = useWalletSummary();
  // Compose Card / Button / Text / loading and error states from NativeKit.
  // Business permissions and balances come from the API; no fake success.
  return /* NativeKit-composed, API-backed content */ null;
}
```

The placeholder example above is **not executable screen code**; it illustrates the import and ownership contract. Never leave a stub `return null` in a migrated screen. Preserve all preexisting behavior and tests.

### 4 Suggested route-to-feature migration map

| Current route/owner | Proposed feature module | Retain |
| --- | --- | --- |
| `apps/client/app/member.tsx` | `features/home/ClientHomeScreen.tsx` | Existing authenticated Member home behavior |
| `apps/client/app/finance.tsx` | `features/finance/screens/ClientFinanceScreen.tsx` | Wallet state, deposits, statements, transfers, errors |
| `apps/client/app/grow.tsx` | `features/grow/GrowHomeScreen.tsx` | Programs, goals, rotations and investments; role-appropriate availability |
| `apps/client/app/community.tsx` | `features/community/CommunityHomeScreen.tsx` | Group/CBO access and member visibility |
| `apps/client/app/settings.tsx` | `features/settings/ClientSettingsScreen.tsx` | Security, preferences, profile, workspace selection |
| `apps/client/app/onboarding.tsx` + related routes | `features/onboarding/screens/` + `flow/` | Invite→consent→profile→KYC→security→summary→activation and resume/recovery |
| `apps/admin/app/workspace.tsx` | `features/home/AdminHomeScreen.tsx` + Admin shell | API-authorized branch/CBO/group/admin scope |
| `apps/admin/app/approvals.tsx` | `features/approvals/AdminApprovalsScreen.tsx` | Role-gated approval request/confirm logic |
| `apps/admin/app/invite-member.tsx` | `features/community/people/InviteMemberScreen.tsx` | Permission-scoped member invitation flow |
| `apps/admin/app/kyc-review.tsx` | `features/community/people/KycReviewScreen.tsx` | Server-owned KYC decisions and audit records |
| `apps/admin/app/audit.tsx` | `features/approvals/AuditScreen.tsx` (or dedicated audit feature) | Audit filtering and permission checks |

The map is illustrative rather than exhaustive; Codex must complete `DIRECTORY_MIGRATION_MAP.md` using a real scan of **every** route in both apps, record its original source, target feature, owning API, and test status, and migrate only with a passing route parity check.

### 5 Navigation, theming, and future NativeKit changes

- **Client bottom navigation:** exactly **Home → Finance → Grow → Community → Settings**. Center Grow is dominant, with a separate FAB/action sheet for Programs, Goals, Rotations and Investments. `application-shell/navigation/client-tabs.ts` stores labels, order, target routes and capability visibility; **visual dock, icons, FAB, sheet and responsive behavior are NativeKit components**.
- **Admin navigation:** derive destinations from authenticated API-provided capabilities and organization scope, and use the **same** NativeKit navigation primitives in a role-specific shell. Do not reuse Client navigation destinations blindly.
- **Onboarding:** centralize step state and safe continuation in `features/onboarding/flow`; render NativeKit stepper, inputs, checkboxes, document picker UI, OTP and feedback states. Do not store password, invitation proof or recovery codes in navigation URLs, logs or snapshots.
- **Theme:** keep a single app-owned light/dark/system preference and feed it to `NativeKitUIProvider`. Colors, typography (IBM Plex Sans / Inter / Fira Code), radii, borders, backgrounds and responsive styles come from NativeKit semantic tokens. Do not copy palettes into each feature.
- **Release mechanism:** modify NativeKit once → run NativeKit QA → pack a **new immutable version** → verify SHA256 → update `vendor/`, both package manifests and lockfile → run both app CI/device regression suites. This, rather than editing individual screens, is the intended propagation path for future styling changes.

### 6 Structural acceptance criteria (must be checked before retiring legacy UI)

1. Every existing Client/Admin Expo Router route still resolves, including invite, account recovery, protected screens and deep links; route-parity inventory is checked in.
2. `apps/*/app` does **not** own generic visual widgets or duplicate feature screens. Both app roots mount the approved NativeKit provider exactly as required, and supported palettes propagate across all UI states.
3. `@uvse/nativekit` artifacts are imported through public package exports from **both** apps and `mobile-runtime`, with verified package hash and a compatible singleton dependency graph.
4. UI architecture checks flag new generic components, unauthorized raw color/font/radius styling, duplicate legacy imports and absent shared CSS/provider requirements. Exceptions are documented and narrowly scoped.
5. API/auth/permissions are preserved: no removed endpoint, route, legal consent, setup continuation, wallet PIN, approval gate, or account security path as a byproduct of directory moves.
6. Every migrated screen passes functional and device smoke testing, plus light/dark phone and tablet visual checks appropriate to the feature.
7. `@undugu/ui-kit` and `@undugu/design-tokens` are removed **only after** all callers are migrated and verified; do not delete them as a first step.
8. Any folder listed here but not yet needed should **not** be created empty simply to match a diagram. Add it when the corresponding real code and tests are moved.

**Required Codex deliverable:** create `docs/nativekit-migration/DIRECTORY_MIGRATION_MAP.md` containing `Existing path | Proposed path | Owner | NativeKit export(s) | API dependency | Migration PR | Route parity | Test status`, and report which target directories remain proposed versus implemented. Keep this section aligned with the actual repository after each phase.
