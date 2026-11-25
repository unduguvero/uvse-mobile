# UVSE Mobile × UVSE NativeKit — Codex Migration Master Plan

> **Purpose:** Give Codex a self-contained, executable plan to integrate `unduguvero/uvse-nativekit` into `unduguvero/uvse-mobile`, replace the inconsistent legacy mobile presentation layer, and prevent duplicated or hardcoded UI in the future—**without rebuilding the UVSE application or disturbing its FastAPI-backed business flows**.
>
> **Prepared:** 2026-11-16. The repository observations below are a snapshot of the GitHub `main` branch reviewed for this planning exercise. **Recheck the currently checked-out local branches and installed toolchain before changing anything.** No code change, passing test, or device acceptance is claimed by this document.
>
> **Current workspace/toolchain update (25 November 2026):** the seven repositories are checked out under `/home/mianni/Projects/unduguvero`; compatible JavaScript repositories use Node 24.22.3 and pnpm 12.21.0. The package-manager table below is a 16 November historical comparison, not a current pin source.
>
> **Execution model:** Separate Git repositories, not one combined monorepo. `uvse-api` is the authoritative backend. `undugufcms` is deprecated reference material only: **do not import, connect to, or reactivate it**.

---

## 0. Codex directive — read this before making changes

**Role:** You are the senior React Native/Expo design-system migration engineer for Undugu Vero. Your objective is to achieve an explicit, verifiable, maintainable integration of `@uvse/nativekit` into **both** `uvse-mobile/apps/client` and `uvse-mobile/apps/admin`. Be methodical and provide evidence. Do not assume a successful kit showcase proves consumer integration.

- **Non-negotiable requirements**

1. **Do not rebuild the whole application.** Preserve the current FastAPI-authenticated signup/onboarding, security, finance, community/organization, KYC, notification, and role/permission workflows and the associated contract types. Replace presentation infrastructure and migrate screen visuals incrementally.
2. **Do not copy NativeKit components into `uvse-mobile`.** Install real, versioned, packaged `@uvse/nativekit` artifacts and consume their documented public exports. Any reusable missing primitive, visual composition, token, pattern, or navigation control belongs upstream in `uvse-nativekit`.
3. **Do not maintain two styling engines in the final product.** The current NativeWind v4/Tailwind v3 system must not coexist indefinitely with NativeKit's NativeWind v5/Tailwind v4/`react-native-css` system. Investigate and prove Android compatibility before migration.
4. **Do not make cosmetic changes to financial or security policy.** The UVSE API owns verification, roles, wallet state, transfer/withdrawal authorization, transactions, approvals, consent records, and audit requirements. Client-side visual states cannot grant permissions or fabricate successful transactions.
5. **Do not introduce arbitrary design constants in screens.** Centralize semantic palette, typography, spacing, elevation, radii, responsive behavior, states and navigation in NativeKit; exception cases must be explicit and reviewed.
6. **Preserve every working flow while migrating.** Use a feature-flagged or route-by-route strangler approach; test each vertical slice on an actual Android device, including light/dark mode and interrupted sessions.
7. **Work on feature branches** in each modified repository. Do not force-push, reset history, delete uncommitted user changes, rewrite `main`, merge automatically, or silently mutate `uvse-api`/other repos. Stop and report if the worktree is dirty or branch history is unexpected; preserve user changes.
8. **Never claim tests, CI, native builds, or screenshots passed without actual execution and recorded evidence.** JS bundling is not the same as Android APK/runtime acceptance.
9. **Use official package exports and current documentation.** Do not bypass type errors with `any`, globally disable linting, suppress styling warnings, or hide exceptions behind generic fallback screens.
10. **Deliver PR-sized commits, updated docs, migration manifests, test evidence, and a precise remaining-work report.** Progress should be reproducible by another engineer.

**Definition of success:** A design-system change in `uvse-nativekit` flows into both mobile apps through a single approved, versioned package update; all migrated screens consistently use the shared provider/components/tokens; the old visual implementation can be retired; and all business/security flows continue to work.

---

## 1. Workspace, scope, and authoritative projects

| Repository | Responsibility | What may be changed |
| --- | --- | --- |
| [`unduguvero/uvse-nativekit`](https://github.com/unduguvero/uvse-nativekit) | Native reusable design system, Gluestack source-first primitives, theme, fonts, layouts, charts, animations, patterns, feedback and navigation | Fix package compatibility, fill **generic** visual gaps, test/publish versioned artifacts |
| [`unduguvero/uvse-mobile`](https://github.com/unduguvero/uvse-mobile) | Two Expo apps and their mobile application/runtime, API integration, auth/session, role-based feature screens | Install and consume kit, migrate UI, preserve workflows and contracts, remove legacy visual duplication |
| `unduguvero/uvse-api` | FastAPI authoritative business, identity, finance, invitations, consent, KYC, notifications and permissions | Read contracts and test behavior only unless a separately approved backend change is indispensable |
| [`miannilisso/mianni-mobile`](https://github.com/miannilisso/mianni-mobile) | Successful package-consumer implementation reference | **Read-only comparison**: do not copy Mianni company data, permissions, branding, or business logic |
| [`miannilisso/mianni-nativekit`](https://github.com/miannilisso/mianni-nativekit) | Proven analogous NativeKit distribution and provider implementation | **Read-only comparison**: port a generally applicable compatibility fix upstream only after adapting and testing it |
| `uvse-design-tokens` (if present locally) | Legacy/upstream UVSE palette source | Preserve brand primitives as required; resolve mobile *semantic token ownership* deliberately |
| `undugufcms` | Deprecated Django reference | **Not a runtime dependency or fallback** |

**Expected local layout (discover actual paths; do not assume):**

```text
~/Projects/undugu-vero/      # illustrative only
  uvse-mobile/
  uvse-nativekit/
  uvse-api/

~/Projects/mianni/           # illustrative read-only references
  mianni-mobile/
  mianni-nativekit/
```

**Two apps already exist** in `uvse-mobile`: `apps/client` (`@undugu/client-mobile`) and `apps/admin` (`@undugu/admin-mobile`). Preserve Expo Router routes and app identifiers; do not create a replacement app just to prove the kit.

---

## 2. Evidence-backed diagnosis (as observed on GitHub `main`)

### 2.1 Why Mianni's integration is comparatively successful

- `mianni-mobile/apps/admin/package.json` and `apps/workflow/package.json` explicitly depend on **`@mianni/nativekit` as an immutable `file:../../vendor/...tgz` archive** and its optional brand package.
- Both apps target Expo SDK 58, React Native 0.88.1, React 19.3, **NativeWind 5.0.0-rc.1**, **`react-native-css` 3.1.0-rc.1** and Tailwind 4.
- The app's shared `packages/mobile-runtime/src/providers.tsx` mounts `NativeKitUIProvider` centrally, integrates persisted appearance mode, defines shared typography and uses platform-appropriate font handling.
- Its application stylesheet imports the packaged `@mianni/nativekit/styles.css` and its Metro configuration integrates `withNativewind`.
- `scripts/sync-nativekit.sh` packages/pins the library, verifies checksum archives and stages them in `vendor/`.
- `scripts/verify-architecture.mjs` enforces important integration constraints (kit dependency, CSS import, Metro config, fonts, route presence, component usage, package consistency).

References: [Mianni mobile manifest](https://github.com/miannilisso/mianni-mobile/blob/main/apps/admin/package.json), [providers](https://github.com/miannilisso/mianni-mobile/blob/main/packages/mobile-runtime/src/providers.tsx), [sync script](https://github.com/miannilisso/mianni-mobile/blob/main/scripts/sync-nativekit.sh), [architecture verification](https://github.com/miannilisso/mianni-mobile/blob/main/scripts/verify-architecture.mjs).

### 2.2 Why UVSE has struggled

| Concern | `uvse-mobile` observed | `uvse-nativekit` expects | Why it matters |
| --- | --- | --- | --- |
| UI dependency | Apps import internal `@undugu/ui-kit`, `@undugu/design-tokens` | `@uvse/nativekit`, and relevant extension packages | Kit cannot govern app visuals if the app doesn't consume it |
| NativeWind | `nativewind` **4.2.7** | **5.0.0-rc.1** | Different CSS runtime/transformation pipeline |
| Native style implementation | `react-native-css-interop` **0.2.7** (patched) | `react-native-css` **3.1.0-rc.1** | Parallel/conflicting runtimes and bundling resolution risks |
| Native Tailwind | **3.4.17** from native pnpm catalog | Tailwind **4** | Token, utility and PostCSS setup differ |
| Babel | `nativewind/babel` and `jsxImportSource: "nativewind"` | v5 configuration should not use those v4 transforms | Potential source of runtime/transformation breakage |
| Metro | v4 `withNativeWind(config,{ input:"./global.css" })` | v5 Expo Metro integration | Must migrate rather than simply adding a new CSS file |
| Theme | `MobileAppearanceProvider` and internal UI tokens | `NativeKitUIProvider`, semantic `vars()`, one palette state | Themes can diverge unless bridged/migrated |
| Fonts | Current Client root loads assets via `useFonts` and hard-fails on errors | Embedded/controlled fonts and safe fallback are preferable | Display and auth access can be blocked by asset failure |
| Package managers | `uvse-mobile`: pnpm **11.18.0** | `uvse-nativekit`: pnpm **12.9.1** | Reproducibility requires deliberate packaging/lockfile discipline; **not automatically the root cause** |
| Documentation | `uvse-mobile/README.md` states NativeKit integration **deferred after a reproduced Android React Native runtime incompatibility** | NativeKit docs describe package consumer support with open acceptance gates | Fix the actual incompatibility before UI rewrite |

References: [UVSE workspace catalog](https://github.com/unduguvero/uvse-mobile/blob/main/pnpm-workspace.yaml), [Client package](https://github.com/unduguvero/uvse-mobile/blob/main/apps/client/package.json), [Client Babel](https://github.com/unduguvero/uvse-mobile/blob/main/apps/client/babel.config.js), [Client Metro](https://github.com/unduguvero/uvse-mobile/blob/main/apps/client/metro.config.js), [Client Tailwind](https://github.com/unduguvero/uvse-mobile/blob/main/apps/client/tailwind.config.js), [Client root](https://github.com/unduguvero/uvse-mobile/blob/main/apps/client/app/_layout.tsx), [UVSE mobile README](https://github.com/unduguvero/uvse-mobile/blob/main/README.md), [NativeKit manifest](https://github.com/unduguvero/uvse-nativekit/blob/main/packages/nativekit/package.json), [NativeKit integration guide](https://github.com/unduguvero/uvse-nativekit/blob/main/docs/GLUESTACK-NATIVEWIND-V5.md).

**Evidence limits:** This plan inspected manifests, source/docs and a previous repository comparison. It did **not** reproduce the current crash from the user's local working tree, nor run new install/typecheck/build/device tests. **Codex must obtain current stack traces and verify local status before assigning a final root cause.**

### 2.3 NativeKit release limitations to respect

`uvse-nativekit` is `0.2.0-alpha.1` on the observed branch; its docs describe 38 Gluestack UI primitive families, higher-level compositions, theme, and nine supporting packages. It has a working showcase and reports packed Expo exports, but **production certification, CI job scheduling, accessibility, iOS/tablet and optional native integration acceptance remain open**. Its NativeWind 5 RC1 / Expo SDK 58 combination is prerelease. Treat Android physical-device acceptance as a blocking gate, not a formality.

References: [UVSE NativeKit README](https://github.com/unduguvero/uvse-nativekit/blob/main/README.md), [STATUS](https://github.com/unduguvero/uvse-nativekit/blob/main/STATUS.md), [distribution](https://github.com/unduguvero/uvse-nativekit/blob/main/docs/distribution.md).

---

## 3. Target architecture and ownership

```text
                       uvse-api (FastAPI)
             IAM / authority / data / policies / audit
                                |
                  API adapters + typed contracts
                                |
               uvse-mobile application/runtime
          ┌─────────────────────┴─────────────────────┐
          │                                           │
    apps/client (Expo)                         apps/admin (Expo)
          │                                           │
          └────────── shared app shell ───────────────┘
                      │   feature screens
                      │   data hooks & role guards
                      v
             @uvse/nativekit (PACKAGED)
             NativeKitUIProvider + semantic theme
             │ primitives   │ compositions   │ assets
             │ navigation   │ forms          │ feedback
             │ files        │ charts         │ patterns
             └──────────────┬─────────────────┘
                            v
             NativeWind v5 / Tailwind v4 /
             React Native / React / Expo SDK
```

- **Canonical ownership rules**

- **NativeKit:** accessible button, icon button, text, heading, label, input, password input, OTP/PIN display, select, checkbox, radio, switch, card, stat tile, balance-card presentation, tabs, list, table, sheet, drawer, modal, snackbar/toast, loading/empty/error/success, avatars, navigation bar/dock, FAB/menu, adaptive scaffold, onboarding stepper and themed visualization *components*. Specialized generic files/graphs/icons/patterns belong to the kit's extension packages.
- **UVSE mobile:** session and API hooks, role/capability guards, invite/signup process orchestration, wallet data, approval state machine, KYC workflow state, Grow program definitions, form validation bound to server contracts, navigation destinations, screen composition, error handling and analytics.
- **UVSE API:** real login/MFA/consent proof, invitations, KYC acceptance, financial balances and transactions, request/approval controls, authorization and audit trails. No copying authoritative policy into widgets.
- **Screen-specific layout:** composition of NativeKit primitives is allowed; a new reusable visual abstraction must be added to NativeKit (not to a feature folder). Temporary local adapters are allowed **only** when tracked with an owner, rationale, removal date/phase and tests.
- **Theme:** NativeKit semantic tokens are the **single mobile runtime styling authority**. Preserve source UVSE brand swatches and reconcile `@undugu/design-tokens` or the standalone design-token repo through a one-way mapping; do not maintain two independently adjustable sets of card/bg/text values.

### Design-token contract

Define/verify semantic roles for `canvas`, `surface`, `surfaceRaised`, `surfaceInset`, `text`, `textMuted`, `primary`, `onPrimary`, `accent`, `onAccent`, `border`, `divider`, `focusRing`, `danger`, `warning`, `success`, `disabled`, `skeleton`, `scrim`, and chart palette. Define typography `heading`, `display`, `body`, `label`, `numeric`, `mono`; spacing and radii in scale, elevation, breakpoints (phone/tablet), motion duration, safe areas, touch targets and accessible dynamic type.

Fonts: **IBM Plex Sans** for headings, **Inter** for body/labels, **Fira Code** for numerical, receipt-like and OTP displays where appropriate. Verify actual font appearance on Samsung; use nonblocking fallback when asset loading fails. Do not hard-fail the entire login screen because of fonts.

### Supported palettes

- Preserve **UVSE Refined** (green/mint, cream/white, restrained gold) as primary.
- Preserve existing approved palette choices and light/dark/system behavior.
- Retain contrast-driven semantic mapping; avoid manually specifying literal gold/green in each component.
- Theme switch must cause **every** surface, border, icon, graph and overlay to update, not only accent colors.

---

## 4. Workstream A — baseline and forensic failure analysis (P0)

**Do this before any UI refactor.**

1. Discover actual repo paths, active refs, `git status --short`, branch and latest commit; record versions of Node/Corepack/pnpm/Expo, target Android SDK and device. Do not change the user's dirty files.
2. Read `uvse-mobile/README.md`, `uvse-nativekit/README.md`, `STATUS.md`, `docs/GLUESTACK-NATIVEWIND-V5.md`, `docs/distribution.md`, `AGENTS.md`, root and app package manifests, lockfiles, native Metro/Babel/PostCSS/CSS config, app `_layout.tsx`, UI exports, `uvse-mobile` architecture tests.
3. Enumerate every existing Expo Router route, role, critical flow, internal UI component and hardcoded styling location. Save an inventory in `docs/nativekit-migration/SCREEN_INVENTORY.md` and a machine-readable `screen-inventory.json` or CSV.
4. Establish **baseline outcomes** from current `uvse-mobile` before any dependency update: frozen install (where feasible), lint, typecheck, unit tests, web export, Android startup, screenshots, Metro logs and ADB logcat. Mark `PASS`, `FAIL`, `BLOCKED`, `NOT RUN` with exact command/log, not optimistic checkboxes.
5. Reproduce the documented Android NativeKit runtime incompatibility in a clean, minimal **packed package** consumer. Do not rely on sibling direct source imports. Capture exact exception class, first failing module, JS stack, native log, dependency tree, package lock and device OS.
6. Compare minimal consumer with Mianni's working config **file-by-file**: package versions/peer singletons, `withNativewind`, v5 CSS pipeline, PostCSS, Metro exports, React/native module dedupe, font loading, `SafeAreaProvider`, provider mount, asset paths and optional native modules.
7. Identify actual cause or smallest bounded set of causes. Fix underlying issue **in NativeKit where appropriate**, not by introducing app-local hacks. Keep a `ROOT_CAUSE.md` with reproduction and corrective patch references.
8. Re-run the same repro on a physical Android device. If device testing is impossible, leave P0 gate **BLOCKED** and do not proceed to a wholesale UI replacement.

**Useful initial local commands** (adapt for actual paths and package managers):

```bash
# Record the state before modifying anything.
for repo in uvse-mobile uvse-nativekit mianni-mobile mianni-nativekit; do
  echo "===== $repo ====="
  git -C "$repo" status -sb
  git -C "$repo" log -1 --oneline
  git -C "$repo" branch --show-current
done

# Install from each repository's OWN packageManager field.
cd uvse-nativekit
corepack pnpm install --frozen-lockfile
corepack pnpm verify
corepack pnpm pack:local
(cd artifacts && sha256sum -c SHA256SUMS)
corepack pnpm smoke:packed:android

cd ../uvse-mobile
corepack pnpm install --frozen-lockfile
corepack pnpm contracts:check
corepack pnpm lint
corepack pnpm typecheck
corepack pnpm test
corepack pnpm build

# Physical device; requires a connected, authorized device and correct Android environment.
adb devices -l
# Launch via existing Make targets only after inspecting their behavior.
```

**Do not run all commands blindly:** pnpm versions, repo paths and CI state may differ, test commands may be expensive, and `expo prebuild --clean` deletes generated native directories. Check for uncommitted native changes before cleaning.

**P0 exit:** The packaged NativeKit can render a provider, text, button, input, card, SVG and theme toggle in an isolated Expo SDK 58 Android build on the physical target device; root cause is documented; no unresolved dependency/runtime duplication.

---

## 5. Workstream B — versioned NativeKit distribution (P0)

**Model Mianni's proven archive-consumption pattern, adapted to UVSE.**

1. In `uvse-nativekit`, run full package build/typecheck/test/export verification. Confirm all package exports, `.d.ts`, `lib/` JS, CSS, SVG/pattern assets and side effects are actually in tarballs.
2. Pack the **smallest required set** first: `@uvse/nativekit` (and `@uvse/nativekit-brand-uvse` if branding is needed). Add workflows/charts/icons/files/tree/patterns progressively as a screen requires them, rather than installing all native optional adapters immediately.
3. Create an **immutable archive version and checksum manifest**. Never publish different bytes under the same version identifier; bump semver prerelease/release as required.
4. Add a dedicated `uvse-mobile/scripts/sync-nativekit.sh`, modeled conceptually on Mianni's script, to verify source `artifacts/SHA256SUMS`, copy exact archives to `uvse-mobile/vendor/`, verify destination SHA and fail with precise instructions if missing.
5. Install dependencies as `file:../../vendor/uvse-nativekit-<version>.tgz` from **both** Expo app manifests, plus `mobile-runtime` if its code imports NativeKit directly. Ensure the package manager resolves **one** React, React Native, SVG, Worklets, Reanimated, NativeWind styling runtime, and other native peer dependencies.
6. Update and commit lockfile and vendor package/checksum changes together. Check that clean CI can install with `--frozen-lockfile` without access to the sibling source checkout. Avoid `link:`/`workspace:` across independent repos.
7. Add automated `pnpm why`/dependency-tree and public export checks. Preserve licence/attribution files.

**Target examples** (illustrative; use the actual approved archive versions):

```json
{
  "dependencies": {
    "@uvse/nativekit": "file:../../vendor/uvse-nativekit-0.2.0-alpha.1.tgz",
    "@uvse/nativekit-brand-uvse": "file:../../vendor/uvse-nativekit-brand-uvse-0.2.0-alpha.1.tgz"
  }
}
```

**P0 exit:** Fresh checkout of `uvse-mobile` can install the real packed NativeKit with pinned checksums and no cross-repo source import, and both apps can resolve the intended exports.

---

## 6. Workstream C — adopt one compatible styling runtime (P0)

This work must happen as **one coherent, reversible compatibility migration**, not a series of random package upgrades.

1. Inventory and classify current v4 NativeWind classes, custom CSS, Tailwind 3 `tailwind.config.js`, NativeWind Babel transform, CSS interop patch and Metro transformer customizations in **both** Expo apps and shared packages.
2. Prepare an upgrade branch: align the apps' package dependencies with the **verified** NativeKit peer set (`nativewind` v5 RC1 + `react-native-css` RC1 + Tailwind v4; Expo 58/RN 0.88/React 19.3), subject to P0 native acceptance. Keep Node/pnpm lockfiles deterministic. Upgrade pnpm 11→12 only if technically justified and done atomically across the UVSE mobile repository; the separate NativeKit repo may keep its own manager version.
3. Remove v4-specific Babel settings (`nativewind/babel`, `jsxImportSource: nativewind`) **only as part of the tested v5 switch**. Rebuild Metro config around `withNativewind` v5. Retain SVG transformer behavior only if actually needed and compatible.
4. Add PostCSS/Tailwind v4 entrypoints and a single `@uvse/nativekit/styles.css` import per app. Inspect NativeKit's version-specific integration guide; distinguish native CSS (without browser-only Preflight) from web CSS. The kit examples use `App.tsx`/`App.web.tsx`, but UVSE uses **Expo Router**: adapt platform-specific style entrypoints safely rather than replacing routing architecture.
5. Mount `NativeKitUIProvider` in both app roots, inside the required `SafeAreaProvider`, while retaining existing session and navigation authority. Connect appearance preference to a **single** mode/palette value; do not mount conflicting independent UI providers.
6. Validate asset/fonts embedding. Consider Mianni's `expo-font` plugin approach on Android, but adapt file names and test real installed fonts; provide a safe fallback if fonts are unavailable. Do not introduce app-wide blocking font error views.
7. Add a minimal `NativeKitIntegrationProbe` route behind a development-only guard with imports directly from the installed package. Verify Button, TextField/Input, Card, Modal, toast, scroll, portal overlay, SVG, theme swap, text scale and hardware back behavior.
8. Remove `react-native-css-interop` v4 runtime and its patch **only after** no required component references remain and regression tests pass. Do not install v4 and v5 simultaneously as a purported final workaround.
9. Run clean Android native build/launch and capture ADB logs. Assess iOS and tablet once Android is stable.

**Illustrative package usage; verify the installed kit's actual exports before adopting:**

```tsx
import { NativeKitUIProvider } from "@uvse/nativekit";
import { Button, ButtonText } from "@uvse/nativekit/ui/button";
import { Card } from "@uvse/nativekit/ui/card";
import { Input, InputField } from "@uvse/nativekit/ui/input";

// Wrap at the app root; real provider nesting must respect the
// existing SafeAreaProvider, session authority and Expo Router setup.
```

**Illustrative native CSS pattern from kit docs (adapted per host and version):**

```css
@import "tailwindcss/theme.css" layer(theme);
@import "tailwindcss/utilities.css";
@import "nativewind/theme";
@import "@uvse/nativekit/styles.css";
```

**Decision rule if v5 fails:** Reproduce and repair the smallest supported failing integration first. If no safe, verified compatibility path exists, **stop and document a blocking architecture decision**. Do not mask warnings, copy NativeKit source into the application, or silently downgrade/replace the user-approved kit. Evaluate a stable alternative only in a separately reviewed ADR with compatibility evidence.

**P0 exit:** Both UVSE apps render packaged NativeKit primitives under one provider and one styling engine on a physical Android device; light/dark/system and typography function; legacy business routes remain usable.

---

## 7. Workstream D — enforce visual ownership and de-duplicate (P1)

### 7.1 Component inventory and replacement matrix

Create `docs/nativekit-migration/COMPONENT_MAP.md` with one row for **every** reusable UI element in `packages/ui-kit`, `packages/mobile-runtime`, and app-local screens:

| Field | Meaning |
| --- | --- |
| Existing component/path | Actual file and export in the current code |
| NativeKit equivalent | Verified `@uvse/nativekit` import (or supporting package) |
| Classification | `direct-replace`, `compose`, `missing-kit-component`, `business-only`, `temporary-adapter` |
| Consumer screens | Routes actually importing it |
| Visual ownership | NativeKit package/path |
| API/business dependency | Hook, service, contract and role policy that must stay in UVSE |
| Migration/test owner | Who/what verifies it |
| Removal status | Pending, migrated, retained for nonvisual logic, removed |

### 7.2 Migration strategy

- **Do not perform a destructive mass rename.** Start with a forwarding compatibility adapter only where required for low-risk route conversion; every adapter must import NativeKit, not reimplement styles.
- **Prefer public compositions** such as NativeKit's own surface, text field, responsive layout and navigation before assembling new wrappers from primitives.
- **Do not duplicate** generic `Button`, `Card`, `TextField`, `NavigationBar`, `Toast`, `Tabs`, `Modal`, `Progress` or theme provider under new names (`UvseButton`, `BetterCard`, `ModernInput`, etc.).
- **Create generic missing capabilities in NativeKit first** (e.g. centered Grow dock FAB, styled wallet balance composition, role-aware navigation presentation, sectioned data list, onboarding progress, KYC uploader visuals). Keep orchestration and policy in the app.
- **Keep domain compositions in app screens only when their reuse is business-specific**: e.g. a wallet transfer review layout assembled from NativeKit Card, AmountText, Button and StatusBadge with API data, but no duplicate generic primitives.
- Delete old `@undugu/ui-kit` visual families only after code search confirms no consumers, tests pass, and branch review approves removal. Remove redundant tokens only after mapping and snapshot verification.

### 7.3 Enforce the rules in CI

Introduce:

1. `scripts/verify-nativekit-architecture.mjs`: parses app manifests, checks installed `@uvse/nativekit`, compatible styles, provider mount, only-one runtime, stylesheet imports and absence of prohibited local generic component exports. Use AST or ESLint for TSX rather than brittle regex where feasible.
2. ESLint `no-restricted-imports` for **UI imports** from deprecated `@undugu/ui-kit` once migrated; allow a tightly scoped, expiring compatibility adapter during transition. Do not globally block `react-native`'s View/Text/Pressable when access or platform code legitimately requires them.
3. A no-hardcoded-visual-values rule/check (e.g. prohibited arbitrary hex, raw typography, radius/shadow/palette inline style in feature screens). Allow explicit exceptions for calculated layout or third-party charts, with annotation and review.
4. Component inventory contract tests from NativeKit (`verify:component-inventory`) and a consumer import/smoke test for public exports.
5. Visual regression snapshots for all main shells and migrated screens, each theme, error/empty/loading/success state, phone/tablet and 200% font scale.
6. A “dependency singleton” check: no duplicate React/native modules or simultaneous NativeWind v4/v5 and CSS runtimes in runtime dependency graph.
7. CI failure when `@uvse/nativekit` version/hash is changed without manifest/checksum evidence and migration/visual tests.

**Desired invariant:** A global style change touches NativeKit and perhaps one consumer version pin—not 30+ screen files.

---

## 8. Workstream E — shared Admin/Client app shell (P1)

Implement a single reusable, responsive NativeKit shell and configure destinations from **role-safe application state**, not hardcoded UI.

### 8.1 Client navigation — exact order

**Bottom navigation must contain exactly five destinations in this order:**

1. **Home** (house icon)
2. **Finance** (wallet icon)
3. **Grow** (dominant center icon)
4. **Community** (people/group icon)
5. **Settings** (settings/gear icon)

- Grow remains visually dominant, with a separate central **floating `+` action button** or expandable FAB, using NativeKit's shared navigation/FAB components rather than a one-off app implementation.
- Grow organizes **Programs, Goals, Rotations and Investments** in tabs/sections. FAB actions are contextual (e.g. explore/create/join as authorized), with disabled/loading/errors explained and actual actions guarded by API capabilities.
- The dock respects Android navigation inset, cutouts, safe areas, keyboard, scroll, 48dp-ish minimum touch targets where applicable, labels, accessibility hints, active/inactive states and theme contrast. Do not duplicate a Grow navigation destination or add a sixth tab.
- On larger tablets, adapt the same destinations into an approved persistent sidebar or responsive rail; **preserve item order and naming**.

### 8.2 Admin shell

- Reuse the same NativeKit layout and navigation primitives, but derive the menu from the authenticated admin role and API-authorized scope.
- Distinguish Branch Admin/CBO Admin/Group Leader/executive capabilities as actually defined by backend contracts. Do not expose buttons that can bypass permissions; hide/disable consistently but always rely on backend authorization.
- Include organization switcher, notifications, profile/settings and appearance without duplicating cross-screen chrome.
- Admin should see scoped management of CBOs, groups, memberships, invitations, role assignments, permissions, organizations, finance and approvals where authorized.

### 8.3 Required shared pieces

`AppScaffold`, `PageHeader`, `RoleContextHeader`, `ProfileAction`, `NotificationAction`, `BottomNavigation`, `GrowActionMenu`, `TabletNavigation`, `ScreenContainer`, `SectionHeader`, `EmptyState`, `ErrorState`, `LoadingSkeleton`, `SuccessFeedback`, `ConfirmAction`, `ContextTabs`, `ActionSheet`, `ResponsiveForm`, `DataList`, `DataSummary`, `BalanceCard` presentation, `ThemeSettings` and safe-area/keyboard/inset handling. **First check whether NativeKit already exports each; only add missing generic visual pieces upstream.**

**P1 exit:** Both apps have coherent shells and global changes (header, theme, typography, dock, elevation) are made once through NativeKit.

---

## 9. Workstream F — full onboarding and security UI migration (P1)

**Required navigable UX sequence:**

`Welcome → Join/Signup → Verify invite → Create password & consent → Profile → KYC/document upload → Security onboarding → Summary → Success → Home/Workspace`.

> The above is the **desired presentation order**. Existing `uvse-api` contracts and state machine remain authoritative. If the API requires an additional PIN, account-confirmation, or verification step—or restricts when a step may occur—express it transparently in the UI. Never fake a completed onboarding state merely to match the visual mockup.

### Required behavior

- Welcome: clear Join/Login/Resume setup destinations, light/dark design, brand artwork, no legacy login flow.
- Invite/signup: support exact invitation token/proof and correct audience/client-vs-admin, handle expired/invalid/revoked invites, no public self-registration if prohibited by API.
- Verification: actual API-backed challenge, resend/expiry/cooldown, paste/autofill handling, robust errors and verification state; avoid logging proof or codes.
- Password and consent: secure password controls, confirmation and strength guidance; separate explicit legal consent checkboxes and API-provided legal IDs/versions/hashes. Never precheck consent or infer acceptance from navigation.
- Profile: typed field validation, accessible labels, county/phone inputs where needed; dynamic forms based on API-required data.
- KYC: reusable NativeKit document/file picker UI; verify permissions, progress, preview, retry, upload integrity and privacy; private KYC optional/required strictly according to API policy. No permanent logging of private file paths or secrets.
- Security: real TOTP setup/verify, recovery code reveal/acknowledgment, mandatory wallet PIN where required, secure handling on device, nonblocking UI feedback; preserve step-up rules and account activation gates.
- Summary: fetch/reflect authoritative latest state, show only safe facts, enable edit/back navigation without corrupting idempotency or continuing with stale consent.
- Success: show only following server-confirmed activation/authorization, not local button press; transition to proper Admin or Client route based on server-provided session/role.
- Resume/recovery: preserve existing secure continuation model, interrupted setup handling, token/consent state, password recovery, MFA recovery and authorized workspace switching.

**Do not move these flows into NativeKit.** NativeKit provides stepper, forms, code-input presentation, cards, legal-checkbox presentation, file presentation, toasts, errors, loading and success primitives. `uvse-mobile` orchestrates actual API requests and state transitions; `uvse-api` validates results.

### Security regression criteria

- Verify no invitation proof, TOTP secret, recovery code, wallet PIN, password, KYC document URI or bearer token appears in logs, screenshots, analytics, persisted UI cache or plain AsyncStorage.
- Preserve exact consent semantics, idempotency/retry handling, server challenge expirations and recovery flows described in the existing `uvse-mobile/README.md`.
- Ensure a failed API request cannot visually advance to Success/Workspace.
- Use real secure storage and authorized session records; avoid mock auth and local-generated approvals.

**P1 exit:** Complete onboarding is fully navigable and API-correct for Client and Admin, across both themes, including validation, interruption/resume, denial and recovery states.

---

## 10. Workstream G — migrate feature areas in sensible order (P1)

Follow this order to minimize risk while maximizing visible improvement:

| Sequence | Area | Visual deliverables | Preserve |
| --- | --- | --- | --- |
| 1 | Welcome/Login/Onboarding | Hero, stepper, inputs, OTP, consent, KYC, security, review, success | Existing API auth & legal contracts |
| 2 | Client Home | Compact welcome; membership identity; wallet summary; useful quick actions; activity/community cards | Actual user and finance state; unavailable actions clearly disabled |
| 3 | Finance | Prominent themed balance card, amount visibility, Deposit/Send/Withdraw, inflow/outflow, transaction tabs, history, pending states | M-Pesa callback authority, wallet PIN, transfer/withdrawal approval, currency KES |
| 4 | Grow | Four tabs: Programs/Goals/Rotations/Investments; dominant center Grow nav and contextual FAB | Server product availability, membership rights, no invented investment/loan states |
| 5 | Community/People | Searchable members/groups, avatars, role badges, CBO/group hierarchy, invitation states | Scope-specific CBO/Group permissions and membership APIs |
| 6 | Admin dashboards | Role-scoped summary cards, approvals, activity, tasks, reports | Server roles/capabilities and organization scope |
| 7 | Admin finance/approvals | Wallet summaries, requests, threshold status, review/approval UI, audit views | No financial policy changes or local-authorized payouts |
| 8 | Notifications and Settings | Top actions, unread state, account/profile, MFA/security, workspace switch, theme toggle | Actual notification persistence, secure auth & API responses |
| 9 | Remaining routes | Screen completeness, form states, responsive layouts | Every pre-existing user action |

**Finance policy must remain the API's responsibility.** Existing project intent includes internal transfers at 0 KES fees; withdrawals 0–200 KES free and a configurable 2% fee above that threshold; configurable approval thresholds; default M-Pesa with future providers. If current API rules differ, **do not encode assumptions into UI**; inspect contracts and report deviations separately. Never silently create new finance endpoints or change fees during a UI migration.

**Accessibility and layout:** Phone + tablet, portrait/landscape, small screens, 200% font size, TalkBack labels/order, readable text contrast, safe areas, keyboard avoidance, focus and modal close, reduced motion, loading skeletons, error retry, success confirmation, clear disabled states.

---

## 11. Workstream H — visual design specification (P1)

The redesign must follow the user's approved UVSE green/cream/gold design direction and provided HTML/screenshots as **visual references**, not copy HTML into React Native. When available locally, inspect the user's downloaded prototype and reference imagery; if missing, proceed from the requirements below and **record that visual references were not available**. Do not invent precise pixel parity without seeing the assets.

- **Typography**

- IBM Plex Sans — headings, totals and hierarchy.
- Inter — body copy, forms, navigation labels, long lists.
- Fira Code — important numeric readouts, OTP and aligned finance values as appropriate.

- **Surfaces**

- Airy mint/cream canvas and white/subtle raised cards in light mode; dark forest layered surfaces with sufficient contrast in dark mode.
- Soft gradients and restrained SVG/vector patterns on hero/wallet/special surfaces; do not use noisy textures or excessive borders.
- Gold for intentional highlights/selection/actions, never as a generic status color.
- Compact information density on phones without giant empty regions or excessively long stacks.
- Use tabs for crowded grouped data, contextual actions for dense management screens, and multi-column layouts on tablets.

- **Wallet composition**

- One prominent wallet card with masked/unmasked balance toggle, currency KES, status and meaningful at-a-glance flow data.
- Deposit / Send / Withdraw actions where the relevant capability is available; disabled state clearly explains why the action is unavailable.
- Inflow and outflow summaries below the primary amount, not disconnected random cards.

- **People/Community**

- Avatar rows or compact community cards, name, membership status, group/CBO labels, secondary metadata, search and filter.
- Inline actions only for appropriate roles; otherwise use a detail screen/actionsheet.

- **Onboarding**

- Clear step indicators, one dominant next action, optional secondary back/skip only when permitted, success/error feedback, form fields with helpful inline explanation; minimize unnecessary scrolling.

- **Navigation**

- Client exact order: Home, Finance, Grow, Community, Settings.
- Visually dominant Grow center and a distinct, accessible contextual action FAB.
- Central theme and nav configurations, no duplicated tab markup per screen.

---

## 12. Tests and acceptance gates

### 12.1 Minimum local commands

```bash
# uvse-nativekit (from its root, after confirming current packageManager)
corepack pnpm install --frozen-lockfile
corepack pnpm verify
corepack pnpm pack:local
(cd artifacts && sha256sum -c SHA256SUMS)
corepack pnpm smoke:packed:android
# Run native smoke/Android APK tests if supported by the current repo config.

# uvse-mobile (from its root, after vendor staging & lockfile update)
corepack pnpm install --frozen-lockfile
corepack pnpm contracts:check
corepack pnpm lint
corepack pnpm typecheck
corepack pnpm test
corepack pnpm build
# New: pnpm verify:nativekit (add in this migration)
```

Consult app-specific `expo install --check` and Makefile targets. For both Expo apps, build debug APKs and launch on the authorized Samsung/Android device; capture ADB logcat and visual acceptance. Never call a web export an Android runtime pass. Prefer Android development builds over Expo Go when native modules require them.

### 12.2 Mandatory acceptance matrix

| Category | Test | Gate |
| --- | --- | --- |
| Packaging | Clean checkout installs pinned `@uvse/nativekit` `.tgz` and verifies hash | P0 |
| Dependency graph | One React, RN, SVG/Reanimated/Worklets/CSS runtime; no v4/v5 clash | P0 |
| Native runtime | Real Android app opens; provider renders; no Metro/ADB red screen | P0 |
| Theme | Light, dark and system change all surfaces/icons/graphs/overlays | P0/P1 |
| Typography | IBM Plex Sans / Inter / Fira Code are actually rendered; safe fallback | P0/P1 |
| Navigation | Client five exact tabs in order; dominant Grow; FAB actions accessible | P1 |
| Role authorization | Admin/Client route availability and API denials unchanged | P1 |
| Onboarding | Valid, invalid, expired, interrupted/resumed invite + consent cases | P1 |
| Security | Real TOTP/PIN/recovery; no secret leaks; failure cannot activate | P1 |
| Finance | Balances not faked; transfers/withdrawals/approval/MPesa flows preserved | P1 |
| Community | Group/CBO/member CRUD and invitations as authorized | P1 |
| UX states | Loading, empty, success, offline, error/retry, pending, disabled | P1 |
| Responsiveness | Small Android + normal phone + 820px+ tablet + rotation | P1/P2 |
| Accessibility | Touch targets, dynamic type, TalkBack, contrast, keyboard/focus | P2 |
| CI/visual tests | Real scheduled jobs pass; snapshot baseline tracked | P2 |
| Legacy cleanup | No unused generic UI copies or hardcoded design system | P2 |

For every migrated route, capture at least: light phone, dark phone, loading/error state; for major management/data screens also tablet. Store paths and hashes in `docs/nativekit-migration/QA_EVIDENCE.md`, not just screenshots in a chat. Prioritize real device evidence.

---

## 13. Branching, commit sequence, and rollback

**Suggested branches (choose current date/naming convention after inspection):**

```text
uvse-nativekit: fix/packed-consumer-android-compat
uvse-mobile:    refactor/nativekit-consumer-foundation
uvse-mobile:    refactor/nativekit-client-onboarding
uvse-mobile:    refactor/nativekit-client-shell-finance-grow
uvse-mobile:    refactor/nativekit-admin-shell-community
uvse-mobile:    chore/retire-legacy-ui-guards
```

**Recommended PR units:**

1. Repro + root cause + NativeKit compatibility fix and isolated device proof.
2. NativeKit packaging/sync script + consumer dependency alignment + root providers.
3. Shared design-token map + shell + Client five-tab navigation/Grow FAB.
4. Onboarding/login/security presentation migration, with API regressions.
5. Client finance/Grow/community visual migrations.
6. Admin dashboards/finance/people/organization migrations.
7. Remaining screens, visual regressions, architecture lints, legacy removal.

Maintain a **working rollback checkpoint** after each vertical slice. Avoid mixing mass business logic refactors into UI commits. Where a route has an old/new implementation for transition, use a clearly documented temporary selection with expiration; never leave both implementations indefinitely. Remove stale adapters after tests pass.

**No automatic merge or main push.** Codex may stage scoped changes and prepare commits/PR documentation, but should show evidence and leave irreversible publication/merge to explicit user direction.

---

## 14. Documentation to generate in the local repositories

Create/update the following files as progress occurs, with actual state and file links:

```text
uvse-mobile/docs/nativekit-migration/
  PLAN.md                     # This plan or tracked pointer to it
  BASELINE.md                 # Current worktree, deps, test outcomes
  SCREEN_INVENTORY.md         # All routes/roles/components + owner
  screen-inventory.json       # Optional machine-readable source of truth
  COMPONENT_MAP.md            # Legacy → canonical NativeKit export
  ROOT_CAUSE.md               # Android incompatibility repro/fix
  DESIGN_SYSTEM_CONTRACT.md   # Tokens, providers, styles, font, breakpoints
  MIGRATION_STATUS.md         # Per-screen PENDING/IN PROGRESS/DONE/BLOCKED
  QA_EVIDENCE.md              # Commands, SHA, logs and screenshot artifacts
  RISKS_AND_DECISIONS.md      # ADRs, blockers, allowed deviations
  RELEASE_CHECKLIST.md        # Final CI/native/accessibility gates

uvse-nativekit/docs/
  CONSUMER_INTEGRATION_UVSE.md # Real package install, exports, hosts, QA
```

Update existing architecture/contributing docs and `AGENTS.md`/Codex guidance to require NativeKit components and explicit exceptions. If `AGENTS.md` already exists, merge rules carefully instead of replacing its content. Ensure new documents link to each other and reflect tested evidence.

---

## 15. Progress and reporting format for Codex

### Implementation update — 17 November 2026

- **Branch snapshot:** when this progress entry was first recorded, `uvse-mobile` was at `0317f5c` and `uvse-api` at `a5c9156` on `feat/mobile-welcome-readiness`; NativeKit consumer changes were uncommitted then. This is a dated state snapshot; use current repository history for later integration status. NativeKit was at `main` `afe9a19`.
- **Initial worktree state:** mobile already contained unrelated ongoing work from the same feature branch; it was preserved. The API worktree contains an unrelated untracked `.playwright-mcp/` directory, which was left untouched.
- **What changed:** the mobile workspace now installs the checksum-pinned `@uvse/nativekit` 0.2.0-alpha.1 package, uses NativeWind v5 / Tailwind v4 / `react-native-css`, has app-level native/web CSS entrypoints and Metro integration, mounts the shared NativeKit provider in Client and Admin, and exposes a dev-only probe in each app. Expo font configuration embeds custom fonts and Ionicons for native builds. Product screens have not been migrated; they still use `@undugu/ui-kit` and the existing UVSE token package.
- **NativeKit package:** `vendor/uvse-nativekit-0.2.0-alpha.1.tgz`; SHA-256 `eb89d74ab939799769b98ba7d8469ae430998b647fd73f3f421c829a4ac23608`.
- **Screens migrated vs total:** 0 product screens migrated. The Client/Admin integration probes are development-only acceptance routes and do not count as product-screen migrations.
- **Duplicated components removed vs outstanding:** no product components removed. The old CSS interop patch and Tailwind v3 app configs were removed; existing UI-kit consumers remain pending their approved migration slices.
- **Provider/CSS/runtime status:** the Client NativeKit probe passed on Samsung SM_A165F in light and dark. The Admin probe and API-backed screens render, but the installed Admin native binary raises an Expo Font `AssetRegistry.getAssetByID` error for Ionicons. Current source config is corrected to the lowercase `ionicons` family; a fresh APK was not produced. Metro also reports 18 unsupported native CSS declarations dropped and a `className 'undefined'` remount warning; investigate before broader usage.
- **Automated checks:** frozen pnpm install passed; NativeKit consumer contract 5/5 passed; Client Jest 108/108 passed; Admin Jest 98/98 passed; mobile-runtime Vitest 67/67 passed; design-token Vitest 7/7 passed. On 17 November, workspace `pnpm typecheck`, `pnpm lint`, and `pnpm test` all passed (16 test tasks); the standalone NativeKit consumer contract passed 5/5 again. `git diff --check` passed. A resource-capped Admin Gradle build was stopped before APK output when swap reached 3.7/4 GiB.
- **Physical Android evidence:** Client probe light/dark and API-backed Home, Finance, Grow, Community, Settings and Notifications were captured. Client login used the existing `persephone.member` fixture; Admin login used `artemis.group`, a Group Leader identity, in the Admin app. Admin Home, Community, Finance, Grow, Settings and NativeKit probe were captured. The Admin probe/screens show the Ionicons runtime error from the stale installed native binary. Evidence and screenshot hashes: [`2026-11-17-nativekit-p0`](../../../_local/evidence/screenshots/mobile/2026-11-17-nativekit-p0/README.md).
- **API/security/finance regression assessment:** the local, guarded Greek E2E database served both audiences through ordinary password/TOTP login and scoped workspace selection. Client wallet and Admin Group wallet views reflected existing fixture ledgers. Only login/session/audit/security-notification writes occurred; no financial action, wallet posting, read-status change, seed creation or provider request was made during screen review. The persistent fixture's KES 1,000 test funding was already present; the restart seed reported zero newly funded wallets.
- **Actual outstanding blockers:** clean Admin native font installation/device runtime; Expo web export and fresh native packaging checks; native CSS warning review; accessibility acceptance; business-screen migration remains unstarted; iOS/tablet remain unverified.
- **Next smallest safe PR:** complete the Admin native font build/device smoke under a safe resource window, then run final mobile checks. Only after clean P0 acceptance, plan a single product-screen migration slice with its API behavior and accessibility tests.
- **Assumptions/decisions:** the user's direction to use NativeKit resolves the prior adoption question. Alpha package support remains a risk; P0 integration does not imply release approval or permission to replace every existing screen.

At the end of each work session or PR-sized increment, produce:

```markdown
## UVSE NativeKit migration progress
- Repositories/branches/commit SHA:
- Initial worktree state:
- What changed (file paths and why):
- NativeKit package versions and SHA256:
- Screens migrated vs total:
- Duplicated components removed vs outstanding:
- Provider/CSS/runtime status:
- Tests executed (PASS/FAIL/BLOCKED/NOT RUN, commands and logs):
- Physical Android device verification and screenshot paths:
- API/security/finance regression assessment:
- Actual outstanding blockers:
- Next smallest safe PR:
- Explicit assumptions/decisions requiring user approval:
```

Never write “completed” for a screen that was only restyled visually without confirming its original working API behaviors. Never mark CI passed when zero jobs were scheduled.

---

## 16. Exact Codex execution order — first assignment

**Start now with Phase 0/P0 only.** Avoid an all-screens rewrite until the integration is proven.

1. Open/read both UVSE local repos and compare the current branch to the snapshot in Section 2; document discrepancies.
2. Record baseline and preserve all uncommitted changes. Inventory current screens/UI/tokens/style stack.
3. Reproduce the known Android failure with a packed NativeKit consumer, diagnose and fix it; compare with Mianni as **read-only reference**.
4. Verify the fixed package on a physical Android device and capture logs/screenshots.
5. Implement versioned package sync + pinned imports in a **small UVSE consumer branch**, including `NativeKitUIProvider`, Expo Router-compatible CSS configuration and theme in **one test route** for Client, then Admin.
6. Run typecheck, lint, relevant tests, Expo export and native Android launch; record exactly what passed.
7. Stop at a verified **foundation milestone**, document remaining routes and ask for approval only if there is an actual design/policy decision or blocker, not merely to continue ordinary engineering work.

**Do not begin mass screen restyling, backend changes, or legacy kit deletion before the P0 gates pass.** Once integration is proven, proceed through the P1/P2 workstreams in small end-to-end slices, continuously validating auth, KYC, finance, approvals and organization permissions.

---

## 17. Success metrics and definition of done

| Metric | Goal | Measurement |
| --- | --- | --- |
| NativeKit consumption | Both Admin and Client install the **real** versioned kit | Manifest, installed export test, archive SHA, clean install |
| Shared theme | One provider/semantic token authority | Runtime checks across light/dark/system and both apps |
| Duplicate generic UI | **Zero new** duplicates; all old reusable visual copies retired or narrowly documented | AST/component inventory and CI |
| Hardcoded screen styling | No unapproved arbitrary palette/font/shadow/radius values | Custom ESLint/architecture check |
| Client navigation | Exactly Home / Finance / Grow / Community / Settings | Snapshot/device test |
| Grow experience | Four domains + accessible contextual FAB | Route and interaction tests |
| Onboarding | Full API-backed flow to authorized workspace | Happy/negative/interrupted E2E cases |
| Finance and roles | No regressions in API authorization or transactions | Existing tests + device smoke |
| Device quality | Android phone fully accepted; tablet and iOS tracked separately | Evidence matrix, not guesses |
| Future redesign | Change semantic token/component once and see all dependent screens update | Before/after multi-screen acceptance test |

**Final cutover occurs only when:** all remaining legacy visual package consumers are eliminated; both apps use the shared NativeKit styling/provider/navigation system; required tests and Android acceptance pass; financial/security workflows remain authoritative; and migration artifacts/rollback guidance are complete. Open iOS/tablet/accessibility/release gaps must be clearly tracked rather than represented as passing.

---

## Appendix A. Examples of prohibited and approved patterns

**Prohibited:** recreating a generic UI primitive in each screen:

```tsx
// apps/client/app/finance.tsx — NOT ALLOWED as a new generic primitive
function BetterCard({ children }) {
  return <View style={{ backgroundColor: "#FFFFFF", borderRadius: 24, padding: 18 }}>{children}</View>;
}
```

**Approved:** consume a verified NativeKit export and assemble business-specific content:

```tsx
import { Card } from "@uvse/nativekit/ui/card";
import { Button, ButtonText } from "@uvse/nativekit/ui/button";

// Illustrative only: verify exact NativeKit/Card props, API fields and hooks.
export function WalletSummary({ amountLabel, canDeposit, onDeposit }) {
  return (
    <Card className="bg-card rounded-2xl p-4">
      {/* Use canonical NativeKit Text/AmountText instead of raw styled text. */}
      {/* Permission and amount come from UVSE application / API state. */}
      {canDeposit && (
        <Button onPress={onDeposit}>
          <ButtonText>Deposit</ButtonText>
        </Button>
      )}
    </Card>
  );
}
```

**Prohibited:** fake API result or secret log:

```ts
// NOT ALLOWED
console.log("TOTP", code, "wallet PIN", pin);
setOnboardingComplete(true); // after a locally pressed Next button only
```

**Approved:** UI progresses only after API-authoritative result; errors rendered through a NativeKit feedback component, with sensitive data redacted.

---

## Appendix B. Initial check list for missing imports and class ownership

Run a *scoped* search; review findings rather than deleting lines automatically:

```bash
cd uvse-mobile
rg -n '(@undugu/ui-kit|@undugu/design-tokens|nativewind/babel|nativewind/preset|jsxImportSource)' \
  apps packages --glob '*.{ts,tsx,js,jsx,json}'
rg -n '(#[0-9a-fA-F]{3,8}|backgroundColor:|borderRadius:|fontFamily:|shadowColor:)' \
  apps packages --glob '*.{ts,tsx}'
rg -n '(function|const) (Button|Card|Tabs|Modal|Toast|BottomNav|NavigationBar|TextField|Input)\\b' \
  apps packages --glob '*.{ts,tsx}'
rg -n '(@uvse/nativekit|NativeKitUIProvider|withNativewind|react-native-css)' \
  apps packages --glob '*.{ts,tsx,js,jsx,json,css}'

# Also inspect the actual installed dependency tree and project-specific configs.
corepack pnpm why react react-native nativewind react-native-css react-native-css-interop
```

Search matches are **inventory candidates, not proof of violations**. Generated code, business-status colors, SVGs, native compatibility code and temporary migration adapters may have valid reasons for exceptions. Document those reasons.

---

## Appendix C. Non-goals for this migration

- Rewriting `uvse-api`, the finance engine, M-Pesa callback handling or authorization policies.
- Replacing secure session storage or recreating onboarding APIs.
- Migrating back to legacy Django/`undugufcms`.
- Building a new UVSE mobile app or merging UVSE and Mianni repositories.
- Publishing NativeKit to a public registry as a prerequisite; checked-in private tarballs are acceptable until a secure package registry is configured.
- Embedding mock wallets, sample investment results, or locally approved withdrawals into production UI.
- Copying HTML/CSS prototypes as production React Native screens; the HTML is visual/interaction reference only.
- Removing valid domain-specific UX simply to achieve a superficial “100% NativeKit” statistic.

**Principle to protect throughout:** `uvse-nativekit` is the **single reusable visual system**; `uvse-mobile` is the **real application**; `uvse-api` is the **source of truth**.
