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
