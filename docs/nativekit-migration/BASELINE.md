# NativeKit Migration Baseline

**Observed:** 2026-11-17 (Africa/Nairobi). This records local facts at the start of the implementation branch; earlier docs/screenshots are dated evidence, not current runtime proof.

## Repositories

| Repository | Path | Branch | HEAD | Upstream relation | Initial state |
| --- | --- | --- | --- | --- | --- |
| Mobile | `/home/mianni/Projects/undugu-vero/uvse-mobile` | `codex/nativekit-full-cutover-2026-11-17` | `13f5741ff07b825a2f3134d14c5be16437abcdcc` | `main` aligned 0 ahead / 0 behind before branch creation | User edits preserved in two implementation docs; requested master prompt is untracked user input. |
| NativeKit | `/home/mianni/Projects/undugu-vero/uvse-nativekit` | `codex/nativekit-consumer-uvse-2026-11-17` | `afe9a195ecc55c1672d93378fb5cc151092f7da1` | `main` aligned 0 / 0 before branch creation | Clean at baseline. |
| API | `/home/mianni/Projects/undugu-vero/uvse-api` | `codex/readiness-traceability-2026-11-17` | `9bfffcc892a0ef18b9cded4d9f6b346ccbf5b0be` | `main` aligned 0 / 0 before branch creation | Clean at baseline. |

The mobile working-tree edits are in `docs/implementation/UVSE_MOBILE_RECOMMENDED_FILE_FOLDER_STRUCTURE.md` and `docs/implementation/UVSE_NATIVEKIT_CODEX_MIGRATION_MASTER_PLAN.md`; preserve their content. The master prompt itself is user-supplied and remains untracked unless the user later stages it.

## Toolchains and device

- Mobile `packageManager`: pnpm 11.18.0; Node was `v24.22.1`; `.nvmrc` requests `24.16.0`. `nvm` was unavailable in the current shell.
- NativeKit `packageManager`: pnpm 12.9.1.
- Android target: connected Samsung SM-A165F; ADB transport available. Device ABI and exact selected serial are recorded in local command output, not repeated here.
- Gradle user settings: `org.gradle.jvmargs=-Xmx3g -XX:MaxMetaspaceSize=768m`; `org.gradle.workers.max=2`; `org.gradle.parallel=false`; Kotlin daemon heap 1536m; caching enabled. Both 4 GiB `/swap.img` and 12 GiB `/swapfile-android` were active at observation.
- No root `Makefile` exists in `uvse-mobile`; use the new sequential build runner once implemented.
- `uvse-api` has no `UVSE_TEST_DATABASE_URL` configured. No DB-backed test has been represented as passing.

## Package and source facts

- Mobile consumes `@uvse/nativekit` `0.2.0-alpha.1` from `vendor/uvse-nativekit-0.2.0-alpha.1.tgz`; SHA-256: `eb89d74ab939799769b98ba7d8469ae430998b647fd73f3f421c829a4ac23608`.
- The verified package exposes public wildcard subpaths under `@uvse/nativekit/components/*`, along with `/providers`, `/theme`, `/ui-provider` and `styles.css`.
- Both apps and `@undugu/mobile-runtime` still depend on `@undugu/ui-kit` and `@undugu/design-tokens`; many product routes still import legacy visual components. The entry routes use `MobileWelcome` from the old UI kit at baseline.
- `MobileReturningLogin` already owns the API-backed challenge/TOTP/workspace/session flow and has automated audience-specific test coverage. Migration must preserve its endpoint order and “no session token stored before business session” invariant.
- NativeKit P0 probe code exists, but its presence does not prove a fresh binary/device pass. Earlier evidence reports an Admin Ionicons/Expo Font AssetRegistry error and native CSS warnings; reproduce before claiming remediation.
- Existing app web CSS includes Tailwind preflight while native CSS uses NativeWind/Tailwind utilities, legacy token CSS and NativeKit CSS. Root-cause each runtime warning; do not suppress it.
- Actual route list and product/UI owners are recorded in `SCREEN_INVENTORY.md` and `COMPONENT_MAP.md`.

## Fresh baseline checks

The following were run before product changes:

| Repository / check | Result |
| --- | --- |
| Mobile `corepack pnpm install --frozen-lockfile` | PASS |
| Mobile `corepack pnpm contracts:check` | PASS; deterministic generated OpenAPI type check. |
| Mobile `corepack pnpm lint` | PASS, 9/9 Turbo tasks. |
| Mobile `corepack pnpm typecheck` | PASS, 16/16 tasks. |
| Mobile `corepack pnpm test` | PASS, 16 tasks; Client 108, Admin 98, runtime 67, API client 71, contracts 4, tokens 7, auth 64. |
| Mobile `corepack pnpm build` | PASS, 9/9 tasks; web export only, not Android/device evidence. |
| NativeKit `corepack pnpm install --frozen-lockfile` | PASS. |
| NativeKit `corepack pnpm verify` | PASS; inventory, deprecation guard, builds, typecheck, tests, exports and extension style checks. |
| Fresh Android build/install/device acceptance | NOT RUN at baseline. |
| API DB integration tests | BLOCKED / NOT RUN; no guarded `UVSE_TEST_DATABASE_URL`. |

## Initial current-source checkpoint (superseded) — 2026-11-17

This earlier checkpoint records the state before the full NativeKit cutover and device follow-ups below. The initial clean-state and toolchain record above remains historical.

| Repository | Branch | HEAD at verification | Working-tree note |
| --- | --- | --- | --- |
| `uvse-mobile` | `codex/nativekit-full-cutover-2026-11-17` | `0e01d893b32f5a169e46afd998db1b0e35e5e959` | Dirty implementation; two pre-existing user-edited implementation docs and the user-supplied prompt remain preserved. No commit was created. |
| `uvse-nativekit` | `codex/nativekit-consumer-uvse-2026-11-17` | `01a22fdd408cebab498393357f988f31cf4bcd7a` | Dirty package/docs work; no commit was created. |
| `uvse-api` | `codex/readiness-traceability-2026-11-17` | `5a308ec343553329dd1241d62c32d9cc47217cac` | Readiness documentation only; no API source, schema or migration change. |

- The mobile inventory covers 58 Expo routes, 2 app modules and 16 shared-runtime modules; it reports zero legacy `@undugu/ui-kit` / `@undugu/design-tokens` visual imports and dependencies. All routes have source-level NativeKit or explicit unavailable-state presentation, but none is accepted on a current-source physical device.
- Client/Admin contracts, lint, typecheck, full tests and Expo web exports passed. The generated route/import inventory reports 4 app-root NativeKit-only entries and 54 route hosts with no direct visual imports; shared runtime owns route presentation.
- NativeKit `@uvse/nativekit@0.2.0-alpha.3` SHA-256 is `9b14b9aac9d1e81349b09d2cba22018ddd7bbd7990022d88c00ac2e2e290fb4c`; artifact checksums and the packed Android consumer smoke pass. The smoke still reports 17 native CSS declarations dropped by `react-native-css`.
- Sequential current-source Client/Admin arm64 debug APK builds passed: Client `5e1d37554f7028f408af684699d283e2b0cb738bf4da6afcb03ee7993cc7bdeb`, Admin `681788423884c92cc23226073efbc696c6e1d1d5993f1840ed4a0ddb4eefa132`. `adb devices -l` had no connected device; no current-source APK was installed, launched, screenshotted or inspected with logcat.
- The API README-documented reusable E2E database was used only by its guarded local verifier: password/TOTP, workspace, refresh, inbox and scoped-read flows passed for 8 synthetic accounts, including the expected Group Leader wrong-scope `403`. It rotated ordinary test sessions/refresh tokens. No finance/provider operation was performed. This fixture is separate from pytest's guarded disposable DB; `UVSE_TEST_DATABASE_URL` remained unset.
- API required checks passed after the current documentation edits: lock, Ruff check/format, mypy (209 files), Pyright, architecture, diff and pytest. Pytest reported 212 passed / 662 skipped with `UVSE_TEST_DATABASE_URL` unset. The production decision remains **NO-GO**.

## Alpha.6 implementation checkpoint — 2026-11-17

The initial rows above are dated starting-state observations. The current
working tree now consumes NativeKit alpha.6 (`54f6ddd718d731bbdffc83e8a36d5e3452dc14170beacc4848e03e1d463c44a2`), has zero legacy UI-kit/design-token imports/dependencies across 58 routes, 2 app modules and 16 shared runtime modules, and passes the current mobile frozen install/contracts/lint/typecheck/tests/web exports.

Fresh Client/Admin arm64 debug APKs were installed on Samsung SM-A165F. Current
dark-mode device smokes verified Client Home/Finance and Admin workspace,
Finance, Community, Settings and scoped Grow behavior using the reusable local
E2E API. The Admin password/TOTP/workspace flow completed through normal
authentication. App CSS dropped-declaration and className-variable remount
warnings were not observed; Expo LogBox third-party CSS warnings remain.
Sequential all-ABI Android release-variant builds also passed: Client
`5e11491a7181734ff300b9db11c8adb69bca50baadc4c38aab3077338a2b7708`, Admin
`9349afa058e82819a17f4e9347341b3256f95cf924f48305a61d5b050945c3a3`. They
were not installed and production signing/distribution was not reviewed. The
updated screenshots and artifact hashes are in the shared evidence manifest.
Light mode, TalkBack/dynamic type, tablet/iOS, release signing/distribution and
P0 legal/operations/provider/security gates remain open. The current evidence
manifest is referenced from `QA_EVIDENCE.md`; this baseline update does not
change the production **NO-GO** decision.

## Expo SDK 58 patch-alignment follow-up — 2026-11-17

The current catalog is aligned to Expo `58.0.26`, `expo-dev-client` `58.0.21`
and `expo-router` `58.0.32`. Both apps pass `expo install --check`; the
frozen install, contracts, lint, typecheck, full tests and Expo web exports
also pass. The latest Client/Admin arm64 debug APKs were installed and reached
their Welcome routes after a cold launch. Their hashes are Client
`801d007623051e1a01a01a890e22d3e4bbb64885954089c97e5fee3ee19a72bd` and
Admin `79b59329f7fdb0cfbbc9daff1956d2ae0eee165aff37bf56b4dc6924ab7fe10a`.
Selected signed-in dark product routes were checked on the earlier alpha.6
debug APK set; they have not been repeated on these latest SDK-patch binaries.
The all-ABI release builds are Client
`cbb8466f28ca8373fea77b3369fdbd6d32d4f86f74278de75eb2d0c785b7ebbf` and
Admin `0d929034ebc9ae15acffa32aea30bd1ca7afb9a0d854b16cbd72d986da1a0131`;
they were not installed or production-signing reviewed.

On first Admin startup, warm Metro resolved Expo Router `58.0.31` and showed a
`get NativeModules` stack overflow. Restarting Metro with `--clear` resolved
`58.0.32` and the Admin Welcome screen rendered; the error did not recur in
final logs. A stale Metro cache/version mismatch is the likely cause, not a
confirmed root cause. Both latest Welcome captures were light visual renders
while system night mode was on; the app preference was not inspected at that
checkpoint. The later read-only inspection recorded below confirmed both
saved preferences are `light`. Earlier product-route evidence remains scoped
to the earlier APK set. Aligned-build dark-route, accessibility, tablet/iOS
and production-signing checks remain open; production remains **NO-GO**.

## Latest SDK-patch device route follow-up — 2026-11-17

This follow-up supersedes the Welcome-only route status above. With the
aligned Client/Admin arm64 debug APKs installed on Samsung SM-A165F, current
JavaScript served by Metro, and the README-documented local E2E API available,
both seeded accounts completed password/TOTP authentication; Admin selected
its Foundation workspace. Client Home, Finance, Grow, Community and Settings
and Admin Workspace, Finance, Grow, Community and Settings were opened. Their
screenshots show a light visual surface while system night mode was enabled;
read-only inspection confirmed both saved app appearance preferences are
`light`. The observed post-auth requests were scoped GET reads; no
app finance/provider mutation was submitted. Foundation Admin Grow showed the
unsupported-scope state without requesting Branch/CBO/Group releases.

The documented fixture startup seed funded one synthetic test wallet during
this follow-up. It was fixture setup state, not an app action or provider
transaction. The guarded pytest database URL remained unset and the reusable
fixture was not supplied to pytest. The Admin process log contains no fatal
exception, `AssetRegistry.getAssetByID` or `get NativeModules`; Metro continues
to emit third-party Expo LogBox CSS declaration warnings. Current screenshots,
hashes and route-level limits are in `QA_EVIDENCE.md` and the shared manifest.
The saved `light` preferences explain the current appearance; dark behavior
on the aligned SDK-patch builds, TalkBack/dynamic type, tablet/iOS, release
signing and production operations/provider/legal/security gates remain open.
