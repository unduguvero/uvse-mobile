# NativeKit Migration QA Evidence

**Updated:** 2026-11-17. Screenshots are evidence only for the route/theme/state shown. Never infer provider settlement or production readiness from a visual.

## Baseline checks

| Check | Environment | Result | Evidence boundary |
| --- | --- | --- | --- |
| Mobile install, contracts, lint, typecheck, tests, web build | Current Node 24.22.1 / pnpm 11.18.0 | PASS at baseline, before this branch's code changes | See `BASELINE.md`; the fresh run below is post-change verification. |
| NativeKit install and `pnpm verify` | Current NativeKit package manager pnpm 12.9.1 | PASS at baseline | Does not prove consumer APK. |
| Android arm64 debug build/install | SM-A165F, Client and Admin | Both APKs built and installed; Client launched, Admin runtime NOT VERIFIED | Per-app build logs and hashes are under `../../_local/builds/logs/`; screenshot manifest is in the shared `_local/evidence` tree. |
| Client native font/CSS runtime | Fresh installed Client debug APK + Metro | Client welcome/login rendered; native CSS dropped-declaration and className-variable remount warnings reproduced | Exact observations and open attribution are in `ROOT_CAUSE.md`; Admin remains unverified. |
| Guarded PostgreSQL pytest suite | `UVSE_TEST_DATABASE_URL` unset | 212 passed, 662 skipped | The reusable E2E database was not used by pytest. |
| Reusable local E2E fixture | `uvse_e2e` on localhost:5546; API on 127.0.0.1:8100 | PASS: verifier covered 8 synthetic accounts, password/TOTP, workspace, refresh, inbox and scoped reads; expected Group Leader wrong-scope 403 | Session/refresh exercise only; no finance/provider mutation. See `uvse-api/scripts/e2e/README.md`. |
| Provider sandbox and production ops | External | NOT RUN | Requires named owners and approved test session. |

## Fresh verification — 2026-11-17

| Check | Result | Evidence boundary |
| --- | --- | --- |
| `corepack pnpm contracts:check` | PASS | Deterministic generated OpenAPI check; no contract diff. |
| `corepack pnpm lint` | PASS | First run caught `require()` PNG imports; routes now use static imports and app-local PNG module types. |
| `corepack pnpm typecheck` | PASS | 16 Turbo tasks. |
| `corepack pnpm test` | PASS | Seven NativeKit import-boundary tests; Client 14 suites / 109 tests; Admin 12 suites / 99 tests; runtime 10 suites / 67 tests; all 16 Turbo tasks passed. Admin Jest maps public NativeKit component entrypoints to the test mock. |
| `corepack pnpm build` | PASS | Both Expo web exports completed after KYC migration. This is not Android or production release evidence. |
| Security setup NativeKit migration | PASS, focused | Client and Admin `phase4-security.integration.test.tsx`: 13 tests each. |
| Onboarding summary and completion recovery migration | PASS, focused | Client and Admin `phase4-completion.integration.test.tsx`: 3 tests each; checks exact state version, explicit acknowledgement, masked password and lost-response recovery. |
| Full mobile verification after summary/recovery slice | PASS | `corepack pnpm contracts:check`, `corepack pnpm lint` (9 tasks), `corepack pnpm typecheck` (16 tasks), `corepack pnpm test` (boundary 10; Client 14/109; Admin 12/99; runtime 10/67; all 16 tasks), `corepack pnpm build`. |
| Full mobile verification after invitation/consent/profile/onboarding-shell slice | PASS | `corepack pnpm contracts:check`, `corepack pnpm lint` (9 tasks), `corepack pnpm typecheck` (16 tasks), `corepack pnpm test` (boundary 11; Client 15 suites / 110 tests; Admin 13 suites / 100 tests; all 16 Turbo tasks), `corepack pnpm build`. A first test run exposed an OTP label regression; the prior accessible label was restored and the full suite then passed. |
| Legacy runtime UI barrel removal | PASS | No app/runtime caller used `packages/mobile-runtime/src/ui.tsx`; its root re-export and file were removed. Import-boundary check now has 12 passing assertions, the generated inventory records 15 shared-runtime modules with 6 legacy visual consumers, and the full mobile contracts/lint/typecheck/test/web-export suite passes. |
| Manual factor recovery NativeKit migration | PASS, code and automated tests | Client and Admin use public NativeKit exports. Each focused journey covers email proof, encrypted photo-ID submission, manual-review handoff, one-time reset proof, replacement TOTP, recovery-code acknowledgement, no-session behavior and secret clearing. No reusable E2E database or external provider was used. |
| Full mobile verification after factor recovery slice | PASS | `corepack pnpm contracts:check`, `corepack pnpm lint` (9 tasks), `corepack pnpm typecheck` (16 tasks), `corepack pnpm test` (boundary 13; Client 16 suites / 111 tests; Admin 14 suites / 101 tests; all 16 Turbo tasks), `corepack pnpm build` (Client and Admin web exports). |
| Legacy inventory after factor recovery slice | PASS | Generated register covers 58 Expo routes, 2 app modules and 15 shared-runtime modules; 5 shared-runtime modules still import legacy visual packages. |
| Admin invitation-management NativeKit migration | PASS, code and automated tests | `/invite-member` now uses public NativeKit controls, card, and feedback components. The Admin business-navigation journey checks the selected Group scope, exact create payload and key, resend/revoke idempotency headers, proof-free display, and rejection of a Client session. The test uses mocked API responses; the reusable seeded database was not changed. |
| Full mobile verification after invitation-management slice | PASS | `corepack pnpm contracts:check`, `corepack pnpm lint` (9 tasks), `corepack pnpm typecheck` (16 tasks), `corepack pnpm test` (boundary 14; Client 16 suites / 111 tests; Admin 14 suites / 102 tests; all 16 Turbo tasks), `corepack pnpm build` (Client and Admin web exports). |
| Legacy inventory after invitation-management slice | PASS | Generated register covers 58 Expo routes, 2 app modules and 15 shared-runtime modules; 4 shared-runtime modules still import legacy visual packages. |
| Client/Admin Community NativeKit migration | PASS, focused code and automated tests | Shared Community presentation now uses NativeKit public tabs, cards, buttons, forms, switch, feedback and text components. Existing Client/Admin `business-navigation.test.tsx` suites passed (40 Client tests, 45 Admin tests); runtime TypeScript check passed. No API source changed and the reusable E2E fixture was not used or modified. Full workspace verification is pending. |
| Community NativeKit import boundary | PASS | The migration guard now requires public NativeKit components and removes `community-screen.tsx` from the legacy allowlist; 15 boundary assertions passed. |
| Full mobile verification after Community slice | PASS | `corepack pnpm contracts:check`, `corepack pnpm lint` (9 tasks), `corepack pnpm typecheck` (16 tasks), `corepack pnpm test` (boundary 15; Client 16 suites / 111 tests; Admin 14 suites / 102 tests; runtime 10 suites / 67 tests; all 16 Turbo tasks), `corepack pnpm build` (both Client and Admin Expo web exports). |
| Legacy inventory after Community slice | PASS | Generated register covers 58 Expo routes, 2 app modules and 15 shared-runtime modules; 3 shared-runtime modules still import legacy visual packages. |
| Home and Wallet PIN NativeKit migration | PASS, focused | Client/Admin `business-navigation.test.tsx` (40/45); Client/Admin `phase4-completion.integration.test.tsx` (3 each); mobile-runtime, Client and Admin TypeScript checks; 17 NativeKit import-boundary assertions. Existing workspace, wallet scope, PIN proof, secret clearing and session invalidation behavior remains covered. |
| Home legacy import inventory | PASS | Generated register covers 58 Expo routes, 2 app modules and 16 shared-runtime modules; 3 shared-runtime modules still import legacy visual packages. Client/Admin app roots provide their bundled brand assets to the NativeKit provider. |
| Full mobile verification after Home slice | NOT RUN | Contracts, workspace lint/typecheck/tests/web builds will be rerun after the remaining shared business screens migrate. |
| Home light/dark and responsive device review | NOT VERIFIED | No Android device is available for current-source launch. Web export is not a substitute for physical device, dark-mode or accessibility acceptance. |
| `git diff --check` | PASS | Mobile working tree whitespace check. |
| `uvse-nativekit` verify/package | PASS | `pnpm verify`, immutable `0.2.0-alpha.2` pack/hash verification and packed Android consumer smoke passed. |
| Android debug build/install after KYC, before security-setup | PASS, historical | Sequential arm64 debug runner built and installed Client and Admin. APK SHA-256 values are recorded in the screenshot manifest; only Client was launched before ADB disconnected. |
| Fresh arm64 debug APK builds after security-setup | PASS, build only | `scripts/android-build-sequential.sh all` completed Client and Admin `assembleDebug` sequentially. Client SHA-256 `dd3f4c98bff657ccfc1c3c79aa08d76de5324156dbd2e1419b1d9eab2b67ea11`; Admin SHA-256 `80ff455e6231d2dc266431d8214593e2e75dc695d959924be7b617dd32e40111`. Both match the earlier dev-client APKs byte-for-byte; the current JavaScript bundle was not embedded. `adb devices -l` returned no devices, so neither APK was installed or launched in this run. This is native build evidence only, not current-source runtime evidence. |
| Android all-ABI release rehearsal | PASS, BUILD ONLY; stale for current source | Client and Admin `assembleRelease` succeeded sequentially for `armeabi-v7a`, `arm64-v8a`, `x86` and `x86_64` before the security-setup slice. Client SHA-256 `2182aa0624a0d172e6cfe3636a7169206377847b0784e54a18868b6f884e0310`; Admin SHA-256 `f1b09587b6777a7e46d5f5c2f66838356d02f282c08c9d2239e46b78a36d49f2`. Client Gradle succeeded before its runner session exited 143; the existing APK was copied and hashed afterward. These artifacts are not current-branch release evidence, production signing/distribution certification or device acceptance. |

## Physical-device evidence

The earlier Client debug APK (`dd3f4c98bff657ccfc1c3c79aa08d76de5324156dbd2e1419b1d9eab2b67ea11`) rendered the fixture-backed signed-in home, NativeKit `/welcome`, and the NativeKit `/login` form in light mode on Samsung SM-A165F (arm64-v8a). The login form was not submitted. The E2E fixture verifier separately proved API authentication and scoped reads; it does not prove an on-device login transaction. The Client home is still on the legacy UI. The same APK hash resulted from the fresh build after security setup because the dev-client debug variant obtains application JavaScript from Metro.

The Admin debug APK (`80ff455e6231d2dc266431d8214593e2e75dc695d959924be7b617dd32e40111`) built and installed, but the paired wireless ADB transport disappeared before launch. Admin font, Ionicons, welcome, login, dark mode and route behavior remain **not verified on device**. Do not claim the historical Admin `AssetRegistry.getAssetByID` issue is fixed yet.

The current Community NativeKit implementation has not been rendered on a physical device in light or dark mode. `adb devices -l` returned no connected devices during this slice, so the route remains `NOT_VERIFIED` on device.

See `../../../_local/evidence/screenshots/mobile/2026-11-17-nativekit-full-ui/manifest.json` for device, route/theme, UTC screenshot times and image hashes. Debug screenshots include the development-menu overlay. No secret values or provider operations were used.

## Evidence hierarchy

Use these exact categories: `source exists`, `automated test verified this commit`, `physical device verified this APK`, `external provider sandbox verified`, `production operationally verified`, or `not verified`. Record commit/branch, package SHA, app/audience, route, theme/state, device/ABI, UTC time, output SHA-256, and reviewer. Do not include access tokens, callback URLs, personal numbers, KYC images or transaction secrets.
