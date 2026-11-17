# NativeKit Route Migration Status

**Updated:** 2026-11-17 (Africa/Nairobi). This is current-source status, not
release acceptance. `CODE_COMPLETE` means presentation and existing client
behavior are represented in source and automated tests. It does not mean the
route passed on a device or that every backend capability exists.

## Current route matrix

| App | Route family | NativeKit presentation | API contract / authority | Stage | Visual light/dark | Automated evidence | Physical device | Legacy imports removed | Owner / evidence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Client | `/`, `/welcome`, `/login`, `/factor-recovery` | `LoadingScreen`, `WelcomeScreen`, NativeKit inputs/buttons/feedback and brand | Client audience login, TOTP, session and recovery contracts remain FastAPI-owned | CODE_COMPLETE | Saved Light preference; Android system night mode enabled; aligned-build dark visual not verified | Client route, login, factor-recovery and session tests; reusable E2E verifier covers synthetic auth and scoped reads | PARTIAL — aligned SDK-patch APK completed seeded password/TOTP login | YES | Current JavaScript served by Metro; no onboarding, consent or recovery mutation was submitted. |
| Admin | `/`, `/welcome`, `/login`, `/factor-recovery` | `LoadingScreen`, `WelcomeScreen`, NativeKit inputs/buttons/feedback and brand | Admin staff audience and scoped session/recovery contracts remain FastAPI-owned | CODE_COMPLETE | Saved Light preference; Android system night mode enabled; aligned-build dark visual not verified | Admin route, login, factor-recovery and session tests; reusable E2E verifier covers synthetic auth and scoped reads | PARTIAL — aligned SDK-patch APK completed seeded password/TOTP/workspace login | YES | Current JavaScript served by Metro; the historical AssetRegistry error was not observed. |
| Client | `/join`, `/invitation-code`, `/onboarding`, `/kyc-setup`, `/security-setup`, `/onboarding-summary`, `/resume-setup` | NativeKit forms, consent accordion, progress, KYC, TOTP, recovery acknowledgement and confirmation surfaces | Invitation, exact legal tuple, profile revision, optional private KYC, TOTP, Wallet PIN and server activation remain API-authoritative | CODE_COMPLETE | NOT_RUN on current source | Invitation consent, onboarding steps, KYC, security and completion journeys | NOT_VERIFIED | YES | No consent, activation or recovery authority moved to the UI. |
| Admin | `/join`, `/invitation-code`, `/staff-onboarding`, `/kyc-setup`, `/security-setup`, `/onboarding-summary`, `/resume-setup` | Same shared NativeKit onboarding components with Admin copy and audience | Admin invitation proof, legal tuple, staff profile, KYC, TOTP, Wallet PIN and activation remain API-authoritative | CODE_COMPLETE | NOT_RUN on current source | Admin invitation consent, onboarding steps, KYC, security and completion journeys | NOT_VERIFIED | YES | No Client/Admin audience fallback was introduced. |
| Client | `/member`, `/finance`, `/grow`, `/community`, `/notifications`, `/settings`, `/account`, `/security`, `/wallet-pin`, `/workspace-switcher` | NativeKit shell, Home/Finance/Grow/Community compositions, accessible Grow action menu, forms, inbox, settings and security controls | Existing Client wallet, activity, Grow, community, invitation, inbox, profile, session and Wallet PIN contracts remain API-authoritative | CODE_COMPLETE | Saved Light preference; Android system night mode enabled; aligned-build dark visual not verified | Client `business-navigation`, workspace, consent, PIN and Grow journeys | PARTIAL — aligned SDK-patch APK opened Home, Finance, Grow, Community and Settings | YES | Current JavaScript served by Metro; Home/Finance/Grow/Community used fixture-backed reads. Investments remains disabled where unavailable. |
| Admin | `/workspace`, `/finance`, `/grow`, `/community`, `/invite-member`, `/kyc-review`, `/audit`, `/approvals`, `/notifications`, `/settings`, `/account`, `/security`, `/wallet-pin`, `/workspace-switcher` | NativeKit shell, organization/community, finance/grow, invitation, KYC, audit, inbox, settings and security compositions | Existing FastAPI scope, capability, revision and finance contracts remain authoritative | CODE_COMPLETE presentation | Saved Light preference; Android system night mode enabled; aligned-build dark visual not verified | Admin `business-navigation`, workspace choices, invitation, session, KYC and Wallet PIN journeys; E2E verifier confirms scoped reads and expected Group Leader denial | PARTIAL — aligned SDK-patch APK opened Workspace, Finance, Grow, Community and Settings | YES | Current JavaScript served by Metro; Foundation Grow displays unsupported-scope state without calling release endpoints; `/approvals` remains unavailable. |
| Client and Admin | `/password-reset`, `/security-reentry`, `/push-approval`, `/account-deletion/cancel` | NativeKit unavailable-state presentation | These workflows are not implemented as active mobile/API journeys | CODE_COMPLETE fallback only | NOT_RUN | Route boundary and existing feature-state coverage; no workflow acceptance claimed | NOT_VERIFIED | YES | Product capability remains unavailable; the screen must not imply a completed recovery, approval or deletion action. |
| Client and Admin | `/nativekit-probe` | Development-only NativeKit integration probe | No business contract | PROBE ONLY | NOT_RUN on current source | NativeKit boundary and packed-consumer smoke | NOT_VERIFIED | YES | Hidden outside development; not part of user route acceptance. |

## Package and runtime status

| Area | Current state | Evidence | Remaining release condition |
| --- | --- | --- | --- |
| NativeKit package | Both apps and the shared runtime use immutable `@uvse/nativekit@0.2.0-alpha.6`; SHA-256 `54f6ddd718d731bbdffc83e8a36d5e3452dc14170beacc4848e03e1d463c44a2`. | `vendor/SHA256SUMS`, NativeKit artifact checksum, locked manifests, packed Android consumer export | Pre-release dependency review and broad device/runtime acceptance. |
| Legacy UI and tokens | No app/runtime import or dependency remains; `packages/ui-kit` and `packages/design-tokens` are removed. | Generated `IMPORT_REMOVAL_REGISTER.md`; 58 routes, 2 app modules and 16 runtime modules scanned; no legacy visual imports. | Cutover commit `cebc9d4` is pushed on `codex/nativekit-full-cutover-2026-11-17`. |
| Native provider and typography | One NativeKit UI provider per app; approved IBM Plex Sans, Inter and Fira Code assets are host-registered. | App source, app config and current Client/Admin Android debug launches; no AssetRegistry error | Verify exact font family, fallback and dynamic type visually. |
| Native CSS | Native and web CSS entrypoints are separate and old token CSS is gone. | Both Expo web exports and alpha.6 packed Android consumer export pass; device run has no app CSS drop or remount warning. | Light-mode, TalkBack and broader device checks; Expo LogBox third-party CSS warnings remain during Metro compile. |

## Verification recorded on 2026-11-17

- `corepack pnpm contracts:check` — PASS.
- `corepack pnpm lint` — PASS, 7 package tasks.
- `corepack pnpm typecheck` — PASS, 12 Turbo tasks.
- `corepack pnpm test` — PASS: 21 boundary checks; 15 Client suites / 111 tests; 13 Admin suites / 102 tests; 10 runtime suites / 67 tests; 12 Turbo tasks. The new Foundation Grow scope regression and existing CBO/Branch Grow checks pass.
- `corepack pnpm build` — PASS, Client and Admin Expo web exports.
- `corepack pnpm install --frozen-lockfile`, contracts, lint, typecheck, full tests and both Expo web exports — PASS on this working tree.
- `uvse-nativekit`: `corepack pnpm verify`, local package/checksum verification and packed Android consumer export — PASS for alpha.6 (`54f6ddd718d731bbdffc83e8a36d5e3452dc14170beacc4848e03e1d463c44a2`).
- Fresh sequential arm64 debug build/install — PASS. Latest Expo-aligned Client SHA-256 `801d007623051e1a01a01a890e22d3e4bbb64885954089c97e5fee3ee19a72bd`; Admin SHA-256 `79b59329f7fdb0cfbbc9daff1956d2ae0eee165aff37bf56b4dc6924ab7fe10a`. Both completed seeded password/TOTP authentication and opened the selected routes recorded below with current JavaScript served by Metro; post-auth requests were scoped reads. Earlier alpha.6 evidence remains a separate checkpoint.
- Sequential local release-variant all-ABI APK builds — PASS, build only. Latest Client SHA-256 `cbb8466f28ca8373fea77b3369fdbd6d32d4f86f74278de75eb2d0c785b7ebbf`; Admin SHA-256 `0d929034ebc9ae15acffa32aea30bd1ca7afb9a0d854b16cbd72d986da1a0131`. Neither artifact was installed; production signing/distribution remains unreviewed.
- The README-documented `uvse_e2e` verifier passed password/TOTP, workspace, refresh, inbox and scoped-read flows for 8 synthetic accounts. On aligned SDK-patch APKs, Client Home/Finance/Grow/Community/Settings and Admin Workspace/Finance/Community reads returned successfully; Foundation Admin Grow displayed its unsupported-scope state without a release request. No app finance/provider mutation was run. The documented fixture startup seed funded one synthetic test wallet during this follow-up; `UVSE_TEST_DATABASE_URL` remained unset for pytest.
- Samsung SM-A165F, Android 16, arm64-v8a: Client and Admin launched while system night mode was enabled; both saved appearance preferences are `light`, matching the light visual screenshots. The preferences were read without modification. Both apps completed seeded password/TOTP authentication; Admin selected its Foundation workspace. Current aligned-binary screenshots and XML plus Admin process logcat are retained under `_local/device-qa/2026-11-17/` and in the shared manifest. Dark-theme behavior, TalkBack, tablet/iOS and production signing remain unverified.

**No route is fully release-accepted.** Selected entry, Home, Finance and Admin workspace routes have current physical-device smoke evidence. Production remains **NO-GO** until the independently owned P0 gates and remaining mobile device/runtime evidence are closed.

## Expo SDK 58 patch-alignment follow-up — 2026-11-17

Client and Admin now use Expo `58.0.26`, `expo-dev-client` `58.0.21` and
`expo-router` `58.0.32`; `expo install --check` passes in both apps. The
frozen install, contracts, lint, typecheck, full mobile tests and both web
exports pass on this aligned working tree. Fresh debug APKs were installed on
Samsung SM-A165F. On these aligned SDK-patch APKs, seeded Client and Admin
password/TOTP authentication completed with current JavaScript served by
Metro. Client Home, Finance, Grow, Community and Settings and Admin Workspace,
Finance, Grow, Community and Settings were opened; observed post-auth API
requests were scoped reads. Earlier Welcome and current product-route captures
show a light visual surface while system night mode was enabled. Read-only
inspection of each app's saved appearance key returned `light`, which matches
the rendered surface. Dark visual behavior remains unverified on these latest
SDK-patch builds.

A warm Metro launch first resolved `expo-router@58.0.31` and displayed a
`RangeError` with repeated `get NativeModules` frames. After restarting with
`--clear`, it resolved `58.0.32` and the error did not recur. Stale cache or
version mismatch is the likely explanation, not a confirmed root cause. Final
per-process logs contain no RangeError, `AssetRegistry.getAssetByID` or fatal
exception. Expo LogBox third-party CSS warnings remain. Exact APK and
screenshot hashes, logs and evidence limits are in the shared screenshot
manifest.
