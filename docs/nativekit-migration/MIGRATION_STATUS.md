# NativeKit Route Migration Status

**Updated:** 2026-11-19 (Africa/Nairobi). This is current-source status, not
release acceptance. `CODE_COMPLETE` means presentation and existing client
behavior are represented in source and automated tests. It does not mean the
route passed on a device or that every backend capability exists.

## Requested HTML visual parity — IN_PROGRESS (2026-11-19)

The source reference is `../implementation/uvse_mobile_complete_onboarding.html`.
Its 139 interactive captures (Client/Admin, light/dark, onboarding steps, tabs
and dialogs) and SHA-256 manifest are linked from `QA_EVIDENCE.md`. Those images
are prototype evidence only. The existing mobile route matrix below continues
to describe API-backed application behavior; this parity track does not replace
or relax its scope, audience, consent, KYC, PIN or finance requirements.

Current implementation now uses the compact shared NativeKit workspace header,
notification and full-name profile avatar, and the five Client destinations in
the reference order. Home/Finance cards use the current authorized wallet and
activity reads with NativeKit gradients and patterns. Client Deposit, Send and
Withdraw open read-only NativeKit stepper sheets. Client Grow uses four
icon-over-label destinations; Investments opens an explicit unavailable state
until an authorized API contract exists. Admin Grow keeps Programs,
Participation and Escrow surfaces remain capability-gated; the current device
capture uses the seeded Athena Branch workspace. Other scope behavior remains
covered by automated tests. Live money, invitation, security and scope
transitions remain FastAPI-authoritative.

NativeKit alpha.8 adds a semantic featured tone. Client Grow uses the accent
circle and a readable foreground label in both themes; Admin Action retains the
primary circle. Current-source Samsung screenshots cover Client Home, Finance,
Grow, Community and Settings, and Admin Home, Finance, Community, Grow,
Settings and Action menu in Light and Dark. Client Deposit, Send and Withdraw
stepper sheets were opened and canceled at their initial step. Screenshots and
the HTML reference manifest are described in `QA_EVIDENCE.md`; local PNGs
remain ignored under `_local`.

**Stage: IN_PROGRESS.** This is visual and route progress, not a pixel-level
acceptance claim. On-device onboarding and recovery were not submitted because
they require real invitation, consent, KYC, authenticator or Wallet PIN state;
their current journey tests remain the app evidence. Typography/spacing have
not been quantitatively compared across device sizes, the Admin device used a
Foundation workspace rather than a Branch example, and TalkBack, dynamic type,
tablet/iOS and production release checks remain open. The HTML's people,
balances, activity and success messages remain illustrative.

## Current route matrix

| App | Route family | NativeKit presentation | API contract / authority | Stage | Visual light/dark | Automated evidence | Physical device | Legacy imports removed | Owner / evidence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Client | `/`, `/welcome`, `/login`, `/factor-recovery` | `LoadingScreen`, `WelcomeScreen`, NativeKit inputs/buttons/feedback and brand | Client audience login, TOTP, session and recovery contracts remain FastAPI-owned | CODE_COMPLETE | Entry routes: prior Light evidence; current dark appearance captured on product shell only | Client route, login, factor-recovery and session tests; reusable E2E verifier covers synthetic auth and scoped reads | PARTIAL — seeded password/TOTP login; current product shell checked in Light and Dark | YES | Onboarding/recovery mutation was not submitted; product screenshots use current Metro source. |
| Admin | `/`, `/welcome`, `/login`, `/factor-recovery` | `LoadingScreen`, `WelcomeScreen`, NativeKit inputs/buttons/feedback and brand | Admin staff audience and scoped session/recovery contracts remain FastAPI-owned | CODE_COMPLETE | Entry routes: prior Light evidence; current dark appearance captured on product shell only | Admin route, login, factor-recovery and session tests; reusable E2E verifier covers synthetic auth and scoped reads | PARTIAL — seeded password/TOTP/workspace login; current product shell checked in Light and Dark | YES | Current source displayed `HF` in the workspace header; no onboarding or recovery mutation was submitted. |
| Client | `/join`, `/invitation-code`, `/onboarding`, `/kyc-setup`, `/security-setup`, `/onboarding-summary`, `/resume-setup` | NativeKit forms, consent accordion, progress, KYC, TOTP, recovery acknowledgement and confirmation surfaces | Invitation, exact legal tuple, profile revision, optional private KYC, TOTP, Wallet PIN and server activation remain API-authoritative | CODE_COMPLETE | NOT_RUN on current source | Invitation consent, onboarding steps, KYC, security and completion journeys | NOT_VERIFIED | YES | No consent, activation or recovery authority moved to the UI. |
| Admin | `/join`, `/invitation-code`, `/staff-onboarding`, `/kyc-setup`, `/security-setup`, `/onboarding-summary`, `/resume-setup` | Same shared NativeKit onboarding components with Admin copy and audience | Admin invitation proof, legal tuple, staff profile, KYC, TOTP, Wallet PIN and activation remain API-authoritative | CODE_COMPLETE | NOT_RUN on current source | Admin invitation consent, onboarding steps, KYC, security and completion journeys | NOT_VERIFIED | YES | No Client/Admin audience fallback was introduced. |
| Client | `/member`, `/finance`, `/grow`, `/community`, `/notifications`, `/settings`, `/account`, `/security`, `/wallet-pin`, `/workspace-switcher` | NativeKit shell, Home/Finance/Grow/Community compositions, accessible Grow action menu, forms, inbox, settings and security controls | Existing Client wallet, activity, Grow, community, invitation, inbox, profile, session and Wallet PIN contracts remain API-authoritative | CODE_COMPLETE | Current-source Home/Finance/Grow/Community/Settings in Light and Dark; Security Center in Light | Client `business-navigation`, workspace, consent, PIN and Grow journeys | PARTIAL — Samsung SM-A165F; scoped product reads; Finance stepper entry sheets opened then canceled | YES | Investments is selectable but unavailable without a real contract; no financial write was submitted. |
| Admin | `/workspace`, `/finance`, `/grow`, `/community`, `/invite-member`, `/kyc-review`, `/audit`, `/approvals`, `/notifications`, `/settings`, `/account`, `/security`, `/wallet-pin`, `/workspace-switcher` | NativeKit shell, organization/community, finance/grow, invitation, KYC, audit, inbox, settings and security compositions | Existing FastAPI scope, capability, revision and finance contracts remain authoritative | CODE_COMPLETE presentation | Current-source Home/Finance/Grow/Community/Settings/Action menu in Light and Dark | Admin `business-navigation`, workspace choices, invitation, session, KYC and Wallet PIN journeys; E2E verifier confirms scoped reads and expected Group Leader denial | PARTIAL — Samsung SM-A165F, Athena Branch scope; no app finance write | YES | Admin Grow Programs/Participation/Escrow captured on Athena Branch; other scope behavior remains covered by tests; `/approvals` remains unavailable. |
| Client and Admin | `/password-reset`, `/security-reentry`, `/push-approval`, `/account-deletion/cancel` | NativeKit unavailable-state presentation | These workflows are not implemented as active mobile/API journeys | CODE_COMPLETE fallback only | NOT_RUN | Route boundary and existing feature-state coverage; no workflow acceptance claimed | NOT_VERIFIED | YES | Product capability remains unavailable; the screen must not imply a completed recovery, approval or deletion action. |
| Client and Admin | `/nativekit-probe` | Development-only NativeKit integration probe | No business contract | PROBE ONLY | NOT_RUN on current source | NativeKit boundary and packed-consumer smoke | NOT_VERIFIED | YES | Hidden outside development; not part of user route acceptance. |

## Package and runtime status

| Area | Current state | Evidence | Remaining release condition |
| --- | --- | --- | --- |
| NativeKit package | Both apps and the shared runtime use immutable `@uvse/nativekit@0.2.0-alpha.8`; SHA-256 `b0cbde0304efe43a5fb389548cda077755b41eb485d575a9844a51852a61e5b8`. | `vendor/SHA256SUMS`, NativeKit artifact checksum, locked manifests, full package verification and packed Android consumer export | Pre-release dependency review and broad device/runtime acceptance. |
| Legacy UI and tokens | No app/runtime import or dependency remains; `packages/ui-kit` and `packages/design-tokens` are removed. | Generated `IMPORT_REMOVAL_REGISTER.md`; 58 routes, 2 app modules and 16 runtime modules scanned; no legacy visual imports. | Cutover commit `cebc9d4` is pushed on `codex/nativekit-full-cutover-2026-11-17`. |
| Native provider and typography | One NativeKit UI provider per app; approved IBM Plex Sans, Inter and Fira Code assets are host-registered. | App source, app config and current Client/Admin Android debug launches; no AssetRegistry error | Verify exact font family, fallback and dynamic type visually. |
| Native CSS | Native and web CSS entrypoints are separate and old token CSS is gone. | Both Expo web exports and alpha.8 packed Android consumer export pass; device run has no app CSS drop or remount warning. | TalkBack and broader device checks; Expo LogBox third-party CSS warnings remain during Metro compile. |

## Verification after featured navigation follow-up — 2026-11-19

- NativeKit `corepack pnpm verify` — PASS; `corepack pnpm smoke:packed:android` — PASS. The alpha.8 archive SHA matches the mobile vendor checksum.
- Mobile `corepack pnpm install --frozen-lockfile`, `contracts:check`, `lint`, `typecheck`, `test`, `build`, and `git diff --check` — PASS.
- Client and Admin arm64 debug development-client APKs were built and installed sequentially on Samsung SM-A165F. APK hashes are `258749544afea405523ca108eb4207f8fa6fe604b6afb761286bd51a6dd2da67` (Client) and `c8c80ed99f42631db02d82d2acd5ee19c5bb658ad658ebf0a5dc57c1aa575e99` (Admin). These are development-client shells; the alpha.8 JavaScript was served by Metro and is not embedded as a production bundle.
- Current-source Android captures cover all five Client destinations and Admin Home, Finance, Community, Settings, Action menu, and all three Admin Grow tabs in Light and Dark. The Admin run used the seeded Athena Branch workspace. UI-tree inspection and captures show the shared workspace, notification and profile header across product routes. See the local screenshot manifest documented in `QA_EVIDENCE.md`.
- The interactive HTML reference manifest contains 139 captures; a fresh integrity check found 0 missing PNGs and 0 SHA-256 mismatches.
- Client Deposit, Send and Withdraw entry sheets opened at their initial step and were canceled. Current device requests were scoped reads; no financial/provider write was submitted.
- On-device onboarding, recovery, TalkBack/dynamic type, tablet/iOS, production signing, and independent P0 release evidence remain open. Production remains **NO-GO**.

## Verification after HTML parity changes — 2026-11-18

- `corepack pnpm install --frozen-lockfile` — PASS.
- `corepack pnpm contracts:check` — PASS.
- `corepack pnpm lint` — PASS, 7 tasks.
- `corepack pnpm typecheck` — PASS, 12 tasks.
- `corepack pnpm test` — PASS: 21 NativeKit boundary checks; Client 15 suites / 114 tests; Admin 13 suites / 105 tests; mobile runtime 10 suites / 67 tests; API client 71 tests; auth 64 tests; contracts 4 tests; all 12 Turbo tasks.
- `corepack pnpm build` — PASS, 7 tasks; Client and Admin Expo web exports.
- `git diff --check` — PASS.
- These are source, automated-test and web-build checks. No new native APK was built after the current JavaScript edits, and these checks do not close the remaining device, accessibility, release-signing or P0 readiness gates. Production remains **NO-GO**.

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
