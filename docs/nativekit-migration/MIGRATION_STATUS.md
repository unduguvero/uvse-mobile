# NativeKit Route Migration Status

**Updated:** 2026-11-24 (Africa/Nairobi). This is current-source status, not
release acceptance. `CODE_COMPLETE` means presentation and existing client
behavior are represented in source and automated tests. It does not mean the
route passed on a device or that every backend capability exists.

## Finance and Community follow-up — 2026-11-24

- Transfer and Branch-wallet selectors use NativeKit person cards/directories,
  separate member from organization wallets, default to the personal source
  when available, and do not show other wallets' balances. The finance overview
  masks its own wallet figures while a financial action sheet is open.
- NativeKit bottom sheets pin their footer outside the scroll region and keep a
  16-unit spacing after the device safe-area inset. Samsung SM-A165F inspection
  showed the transfer Back/Continue controls fully visible above system
  navigation.
- A posted transfer now closes its sheet and leaves a success notice on the
  Finance screen. A regression test covers a route-opened sheet, posted API
  response, and closed state. The earlier physical transfer preceded this fix
  and required a manual close; no additional device transaction was submitted.
- The account screen can edit personal names and phone in a bottom sheet. The
  workspace switcher uses NativeKit person cards and still requires fresh TOTP.
  Client Community Updates reads organization notifications and supports
  marking them read.
- Latest mobile verification passed: Client 173 tests, Admin 162, shared runtime
  74, API client 86, auth 64, contracts 4, plus 22 NativeKit boundary checks;
  workspace lint, typecheck and generated-contract checks passed. The reusable
  test database was left intact. Provider deposits/withdrawals, Admin finance
  writes, MGR payout device acceptance and production release remain open.

### Admin role recheck — 2026-11-24

- Foundation and Branch Admin password/TOTP sign-in and scoped Home, Finance
  and People routes opened on the Samsung. Finance displayed wallet names
  without wallet balances; no writes were submitted.
- A CBO sign-in attempt after restarting the local API with the same E2E
  environment returned `login denied`. The follow-up stopped there; Group
  Leader and Platform Admin were not rechecked. The successful five-role
  device run documented below on 23 November remains historical evidence, not
  a pass for this recheck. The seeded E2E database was not reset or reseeded.

## Samsung withdrawal stepper and Admin role acceptance — 2026-11-23

- The Client withdrawal sheet is now a four-step flow: source wallet,
  withdrawal details, fee review, and secure confirmation. Six-digit
  authenticator entry uses NativeKit `TOTPInput`; Wallet PIN remains a
  password field. On Samsung SM-A165F, each step's controls and fixed actions
  were visible together. One synthetic quote preview was created; no
  withdrawal request, ledger movement, Wallet PIN proof, or provider call was
  submitted.
- Current-source Client Home, Finance, Grow, Community and Settings routes
  opened on the Samsung. The profile editor opened with its inputs and Save
  action visible; it was closed without saving.
- All five seeded Admin roles completed password/TOTP sign-in on the device.
  Foundation showed the expected Grow scope denial; Branch opened the escrow
  cycle portfolio; CBO opened Contributions; Group Leader opened Grow and
  Contributions; Platform Admin opened its scoped home. The seeded HTTP
  verifier also passed for all eight Client/Admin accounts.
- Current mobile verification passed: 22 NativeKit boundary checks; Client
  16 suites/167 tests; Admin 14 suites/156 tests; shared runtime 10 suites/74
  tests; API client 86 tests; auth 64 tests; contracts 4 tests; `pnpm lint`,
  `pnpm typecheck`, `pnpm contracts:check` and `pnpm build`.
- Screenshots are local-only under
  `../../../_local/evidence/screenshots/mobile/2026-11-23-production-e2e/`.
  They are synthetic debug-app evidence, not release or production
  certification. The reusable database was neither reset nor reseeded.
  Production remains **NO-GO**.

## Contribution cycle statements — 2026-11-21

- Client Grow can open paginated cycle statements showing its own assigned,
  paid, refunded, remaining and overdue amounts. Admin Grow shows exact-scope
  participant statements with a bounded roster page per cycle and a
  continuation control when more members exist.
- The API contract is generated from FastAPI. Client/Admin Grow navigation
  tests cover arrears and cycle paging; Admin coverage also exercises roster
  continuation. The API transport validates program, cycle, cursor and page
  size inputs before sending a request.
- The initial cycle statement slice reported cycle aggregates. Itemized
  payment-allocation history is now available in a separate paginated read.
  Device acceptance remains open; no financial write was submitted.

## Contribution payment histories — 2026-11-21

- Client and Admin Grow expose a separate expandable payment history for
  standard contribution programs. Client pages are limited to the signed-in
  member's own allocations; Admin pages require exact program scope and return
  membership IDs without payer identity details. MGR continues to use its
  dedicated cycle statement endpoints.
- Each page shows cycle, timestamp, gross amount, refunded amount and net paid
  amount. API and mobile cursors are bounded to 50 rows, ordered by timestamp
  and payment ID, and duplicate rows are removed when older pages append.
- The FastAPI OpenAPI contract and TypeScript client are generated and checked.
  Client/Admin Grow navigation tests cover both payment pages and cursor use.
  This slice adds no migration, audit writer, ledger posting or provider call.
- Device acceptance remains `NOT_RUN`; payment history is read-only and no
  financial action was submitted.

## Finance activity pagination — 2026-11-21

- Client and Admin Finance now expose cursor-based loading for activity beyond
  the first 50 ledger entries. Requests preserve the active organization,
  search and direction filters.
- Additional entries append to the current list and are de-duplicated by
  ledger entry ID. Loading state prevents repeat requests; page failures show
  an inline error and leave the cursor available for retry.
- Client and Admin navigation tests verify cursor use, retaining prior
  transactions, de-duplication and hiding the control at the end of the list.
- This closes the mobile pagination gap only. Historical Grow/MGR statements,
  Community Updates, device acceptance and production operations remain open.

## MGR overdue contribution visibility — 2026-11-21

- The API status contract reports `is_overdue` when an active collection cycle
  is past its due time and that participant still has an assigned balance.
  Paid participants are not marked overdue; overdue status does not add fees or
  alter payment eligibility.
- Client Grow Rotations displays a concise warning while retaining the amount
  remaining. Admin Grow marks each overdue roster participant individually.
- Focused Client and Admin mocked navigation tests and the regenerated OpenAPI
  contract check pass. Physical-device capture is `NOT_RUN` because no Android
  device or emulator was connected during this verification.

## Scoped Admin Community member search — 2026-11-21

- Admin People now submits a trimmed name query to the authorized organization
  scope. The API performs case-insensitive matching against display names only,
  bounds queries to 120 characters, and escapes SQL wildcard characters. Email
  and phone remain unavailable to the directory search and response.
- The current query is retained for further pages and retry. Empty results name
  the active search; the API remains responsible for descendant scope and
  privacy enforcement.
- FastAPI and mobile transport/navigation regressions cover query matching,
  email non-match, wildcard/length handling, generated contract parity and the
  Admin search interaction. No database migration was required.
- Verification: guarded API PostgreSQL suite 960 passed/zero skipped; required
  API Ruff, format, mypy, Pyright and architecture checks passed. Mobile
  contract check, 22 NativeKit boundary checks, Client (132), Admin (120),
  runtime (71), API transport (76), auth (64), contracts (4), lint, typecheck
  and both web exports passed. No device test ran.

## Community role access and scoped invitations — 2026-11-21

- Platform Admin can create the first Foundation when no workspace exists.
- CBO Admin has a Staff tab for reviewing and revoking Group Leader
  assignments. Foundation and Branch Admin have an Approvals tab with a
  selector restricted to active CBO and Group organizations returned by the
  scoped Admin Community API; the screen can load additional pages.
- Admin invitation management now loads the Admin Community API's paginated
  assigned scopes, including nested CBOs and Groups, and de-duplicates the
  response scope against listed organizations. Invitation roles remain limited
  by the selected organization kind and the existing role checks.
- Regression evidence: Admin business navigation 58/58. Root `pnpm test`
  passed: 22 NativeKit boundary checks; Client 15 suites/129 tests; Admin 13
  suites/118 tests; mobile runtime 10 suites/71 tests; 12 Turbo tasks. Root
  `pnpm lint` (7 tasks), `pnpm typecheck` (12 tasks), generated contract check,
  and `git diff --check` passed. These are automated checks; no new
  physical-device acceptance is claimed.
- Broader Community requirements remain open: organization documents,
  suspension/reactivation and transfer/role-change APIs, and expanded all-role
  and device acceptance.

## Grow proposal decline workflow — 2026-11-21

- Scoped CBO Admins and Group Leaders can decline a non-MGR contribution
  proposal from its Grow card. The single-step NativeKit bottom sheet requires
  a 10–500 character reason before enabling the decision button; the request
  carries the current proposal version and a stable idempotency key for retries.
- Client Grow displays the recorded Admin reason on the declined proposal. The
  API remains authoritative for scope, state, version and reason validation;
  MGR review stays on its dedicated roster workflow.
- The API decline contract was regenerated from FastAPI into the mobile
  OpenAPI snapshot and TypeScript types. Admin/Client Grow interactions and
  transport coverage are included in the test suite.
- Current mobile checks passed: `pnpm test` (22 NativeKit boundary checks;
  Client 15 suites/131 tests; Admin 13 suites/119 tests; runtime 10 suites/71
  tests; API 7 suites/76 tests; auth 64 tests; contracts 4 tests), `pnpm lint`
  (7 tasks), `pnpm typecheck` (12 tasks), `pnpm build` (7 tasks),
  `pnpm contracts:check`, and `git diff --check`.
- These automated checks do not include physical-device acceptance. The
  decline sheet and reason display remain for final Samsung E2E after the four
  business priorities are complete.

## HTML reference — INFORMATIONAL / DEFERRED (2026-11-20)

The user confirmed that matching the HTML screenshots is no longer an
acceptance requirement; the current mobile UI is satisfactory for now. Keep the
reference and captures for context only. Screenshot parity is not a blocker for
current authentication, profile or account-form work.

The source reference is `../implementation/uvse_mobile_complete_onboarding.html`.
Its 139 interactive captures (Client/Admin, light/dark, onboarding steps, tabs
and dialogs) and SHA-256 manifest are linked from `QA_EVIDENCE.md`. Those images
are prototype evidence only. The route matrix below continues to describe
API-backed application behavior and its scope, audience, consent, KYC, PIN and
finance requirements.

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

**Historical stage: IN_PROGRESS.** This records earlier visual and route work,
not a pixel-level acceptance claim. On-device onboarding and recovery were not submitted because
they require real invitation, consent, KYC, authenticator or Wallet PIN state;
their current journey tests remain the app evidence. Typography/spacing have
not been quantitatively compared across device sizes, the Admin device used a
Foundation workspace rather than a Branch example, and TalkBack, dynamic type,
tablet/iOS and production release checks remain open. The HTML's people,
balances, activity and success messages remain illustrative.

## Authentication, profile and form UX update — 2026-11-20

- Invitation proof is recipient-bound; onboarding no longer presents a second
  email-verification step. Password setup accepts 8–128 characters.
- Login includes password reset. Lost-authenticator recovery is offered at the
  MFA challenge and carries forward the email already entered at login.
- Every six-digit TOTP, email code and recovery verification uses NativeKit's
  segmented `OTPInput`; Wallet PIN values remain masked in `PasswordField`.
  Recovery codes open and close in an accordion. Setup issues one bundle after
  TOTP confirmation; replacing an unavailable bundle is an explicit action
  that invalidates the previous issuance.
- Onboarding help is fixed in the bottom footer, Back/Next controls share a row
  with directional icons, and compact errors and warnings appear directly below
  the brand/progress header. Personal profile editing and account-link requests
  use BottomSheets. Non-authentication edit forms use sheets with visible fixed
  actions; longer forms navigate through explicit steps.
- Automated and physical-device evidence for this follow-up is recorded below.
  Screenshot parity remains deferred.

## Verification after auth, profile and form UX update — 2026-11-20

- `corepack pnpm contracts:check` — PASS.
- `corepack pnpm test` — PASS: 22 NativeKit boundary checks; Client 15 suites /
  119 tests; Admin 13 suites / 109 tests; mobile runtime 10 suites / 67 tests;
  API client 71 tests; auth 64 tests; contracts 4 tests; 12 Turbo tasks.
- `corepack pnpm typecheck` — PASS, 12 tasks; `corepack pnpm lint` — PASS, 7
  tasks; `corepack pnpm build` — PASS, 7 tasks including Client and Admin
  Expo web exports.
- The local `uvse_e2e` verifier passed password/TOTP sign-in, selected
  workspaces, refresh, inbox reads and scoped audit/KYC checks for 8 synthetic
  accounts, including all 5 Admin roles. This fixture is separate from the
  disposable PostgreSQL used by API pytest.
- On Samsung SM-A165F, the Client completed seeded sign-in; its profile editor
  showed all name/phone inputs and Save in one sheet. The profile KYC sheet
  moved from document selection to upload/status actions and Back returned to
  step one without closing the sheet. Nothing was saved or uploaded.
- The Admin app completed seeded foundation-admin sign-in and loaded the
  selected Olympus Foundation workspace. Its Linked UVSE accounts sheet showed
  email, six-cell authenticator input and CTA together. No link was requested.
- No financial, KYC, consent, profile, recovery or Wallet PIN mutation was
  submitted on device. Onboarding completion, other Admin roles on device,
  dark-theme form inspection, TalkBack, dynamic type and production signing
  remain open. Screenshot parity is not an acceptance requirement.
- API `uv lock --check`, Ruff, formatting, mypy, Pyright and architecture checks
  — PASS. The full warning-strict API suite passed: 885 tests against disposable
  PostgreSQL at `127.0.0.1:32768/uvse_foundation_test`; the reusable 8-account
  E2E verification used the separate `uvse_e2e` fixture. Alembic upgrade and
  `alembic check` also passed in a temporary schema on the disposable database.

## Transfer stepper and current-source auth smoke — 2026-11-20

- Client Send money now uses a fixed-action BottomSheet stepper for source,
  destination, transfer details, one allocation per step for split transfers,
  and review/confirmation. Quote creation remains before the final Wallet PIN
  request. The review only submits when the user confirms; no device transfer
  or quote was submitted during QA.
- Returning to choose a different source clears selected destinations,
  allocations and the prior Wallet PIN, so a quote cannot retain details from
  the previous source wallet.
- Fixed client-side quote validation so a single-member internal transfer is
  accepted while an internal destination on a withdrawal is rejected. The
  FastAPI service still owns authorization, quote freshness, idempotency and
  execution.
- Password reset success feedback stays visible after the sign-in screen
  returns to credentials. Authenticator confirmation now ignores rapid
  duplicate taps, preventing duplicate confirmation/recovery-code requests.
  Compact onboarding errors remain beneath the brand/progress header.
- Fresh full mobile checks passed: 22 NativeKit boundary checks; Client 15
  suites/123 tests; Admin 13 suites/112 tests; mobile runtime 10 suites/67
  tests; API client 72 tests; auth 64 tests; contracts 4 tests; 12 Turbo test
  tasks. Contracts, lint (7 tasks), typecheck (12 tasks), build (7 tasks) and
  `git diff --check` passed.
- Client and Admin arm64 debug development-client APKs built and installed on
  Samsung SM-A165F. Current Metro source rendered Welcome and Sign in for both
  apps in Light and Dark. On-device login, password reset, onboarding, KYC,
  profile, Wallet PIN and financial submissions were not performed.
- The documented E2E start script refused to reseed because its saved file has
  8 accounts while the database has 12 active identities. I preserved the
  fixture and did not reset or reseed it. Device screen inspection used the
  already-migrated local `uvse_e2e` schema through a manually launched API
  process guarded to `127.0.0.1:5546/uvse_e2e`; production data was not involved.
  Screenshots are ignored under
  `../../../_local/device-qa/2026-11-20-auth-settings/`.
- Screenshot parity remains deferred. Full onboarding completion on device,
  TalkBack, dynamic type, tablet/iOS, production signing and independent P0
  readiness evidence remain open; production is **NO-GO**.

## Current route matrix

| App | Route family | NativeKit presentation | API contract / authority | Stage | Visual light/dark | Automated evidence | Physical device | Legacy imports removed | Owner / evidence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Client | `/`, `/welcome`, `/login`, `/factor-recovery` | `LoadingScreen`, `WelcomeScreen`, NativeKit inputs/buttons/feedback and brand | Client audience login, TOTP, session and recovery contracts remain FastAPI-owned | CODE_COMPLETE | Entry routes: prior Light evidence; current dark appearance captured on product shell only | Client route, login, factor-recovery and session tests; reusable E2E verifier covers synthetic auth and scoped reads | PARTIAL — seeded password/TOTP login; current product shell checked in Light and Dark | YES | Onboarding/recovery mutation was not submitted; product screenshots use current Metro source. |
| Admin | `/`, `/welcome`, `/login`, `/factor-recovery` | `LoadingScreen`, `WelcomeScreen`, NativeKit inputs/buttons/feedback and brand | Admin staff audience and scoped session/recovery contracts remain FastAPI-owned | CODE_COMPLETE | Entry routes: prior Light evidence; current dark appearance captured on product shell only | Admin route, login, factor-recovery and session tests; reusable E2E verifier covers synthetic auth and scoped reads | PARTIAL — seeded password/TOTP/workspace login; current product shell checked in Light and Dark | YES | Current source displayed `HF` in the workspace header; no onboarding or recovery mutation was submitted. |
| Client | `/join`, `/invitation-code`, `/onboarding`, `/kyc-setup`, `/security-setup`, `/onboarding-summary`, `/resume-setup` | NativeKit forms, consent accordion, progress, KYC, TOTP, recovery acknowledgement and confirmation surfaces | Invitation, exact legal tuple, profile revision, optional private KYC, TOTP, Wallet PIN and server activation remain API-authoritative | CODE_COMPLETE | NOT_RUN on current source | Invitation consent, onboarding steps, KYC, security and completion journeys | NOT_VERIFIED | YES | No consent, activation or recovery authority moved to the UI. |
| Admin | `/join`, `/invitation-code`, `/staff-onboarding`, `/kyc-setup`, `/security-setup`, `/onboarding-summary`, `/resume-setup` | Same shared NativeKit onboarding components with Admin copy and audience | Admin invitation proof, legal tuple, staff profile, KYC, TOTP, Wallet PIN and activation remain API-authoritative | CODE_COMPLETE | NOT_RUN on current source | Admin invitation consent, onboarding steps, KYC, security and completion journeys | NOT_VERIFIED | YES | No Client/Admin audience fallback was introduced. |
| Client | `/member`, `/finance`, `/grow`, `/community`, `/notifications`, `/settings`, `/account`, `/security`, `/wallet-pin`, `/workspace-switcher` | NativeKit shell, Home/Finance/Grow/Community compositions, accessible Grow action menu, forms, inbox, settings and security controls | Existing Client wallet, activity, Grow, community, invitation, inbox, profile, session and Wallet PIN contracts remain API-authoritative | CODE_COMPLETE | Current-source Home/Finance/Grow/Community/Settings in Light and Dark; Security Center in Light | Client `business-navigation`, workspace, consent, PIN and Grow journeys | PARTIAL — Samsung SM-A165F; one local Client internal transfer posted and ledger-checked | YES | This covers one synthetic ledger movement. Provider deposits/withdrawals, Admin finance writes and full device acceptance remain open. |
| Admin | `/workspace`, `/finance`, `/grow`, `/community`, `/invite-member`, `/kyc-review`, `/audit`, `/approvals`, `/notifications`, `/settings`, `/account`, `/security`, `/wallet-pin`, `/workspace-switcher` | NativeKit shell, organization/community, finance/grow, invitation, KYC, audit, inbox, settings and security compositions | Existing FastAPI scope, capability, revision and finance contracts remain authoritative | CODE_COMPLETE presentation | Current-source Home/Finance/Grow/Community/Settings/Action menu in Light and Dark | Admin `business-navigation`, workspace choices, invitation, session, KYC and Wallet PIN journeys; E2E verifier confirms scoped reads and expected Group Leader denial | PARTIAL — Samsung SM-A165F, Athena Branch scope; no app finance write | YES | Branch Escrow now includes an API-scoped descendant cycle portfolio and the existing audited reconciliation action; guarded API and Admin navigation tests cover it. The new portfolio/action was not exercised on-device; `/approvals` remains unavailable. |
| Client and Admin | `/security-reentry`, `/push-approval`, `/account-deletion/cancel` | NativeKit unavailable-state presentation | These workflows are not implemented as active mobile/API journeys | CODE_COMPLETE fallback only | NOT_RUN | Route boundary and existing feature-state coverage; no workflow acceptance claimed | NOT_VERIFIED | YES | Product capability remains unavailable; the screen must not imply a completed recovery, approval or deletion action. Password reset is part of the active login flow; lost-authenticator recovery starts from the MFA challenge. |
| Client and Admin | `/nativekit-probe` | Development-only NativeKit integration probe | No business contract | PROBE ONLY | NOT_RUN on current source | NativeKit boundary and packed-consumer smoke | NOT_VERIFIED | YES | Hidden outside development; not part of user route acceptance. |

## Package and runtime status

| Area | Current state | Evidence | Remaining release condition |
| --- | --- | --- | --- |
| NativeKit package | Both apps and the shared runtime use immutable `@uvse/nativekit@0.2.0-alpha.11`; SHA-256 `509177ab1dc6d158d3e11ce96857b2c3f0d1d165e9f4c25980912bc96abfb920`. | `vendor/SHA256SUMS`, NativeKit artifact checksum, locked manifests, package verification and packed Android consumer export | Pre-release dependency review and broad device/runtime acceptance. |
| Legacy UI and tokens | No app/runtime import or dependency remains; `packages/ui-kit` and `packages/design-tokens` are removed. | Generated `IMPORT_REMOVAL_REGISTER.md`; 58 routes, 2 app modules and 16 runtime modules scanned; no legacy visual imports. | Cutover commit `cebc9d4` is pushed on `codex/nativekit-full-cutover-2026-11-17`. |
| Native provider and typography | One NativeKit UI provider per app; approved IBM Plex Sans, Inter and Fira Code assets are host-registered. | App source, app config and current Client/Admin Android debug launches; no AssetRegistry error | Verify exact font family, fallback and dynamic type visually. |
| Native CSS | Native and web CSS entrypoints are separate and old token CSS is gone. | Both Expo web exports and alpha.10 packed Android consumer export pass; device run has no app CSS drop or remount warning. | TalkBack and broader device checks; Expo LogBox third-party CSS warnings remain during Metro compile. |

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

## MGR cycle history and participant statements — 2026-11-21

Client and Admin Grow now load paginated cycle history on demand. Client views
show only the signed-in member's own paid, refunded, remaining, overdue and
payout-turn details. Group Leader views show the scoped Group roster's per-
cycle balances. History uses generated OpenAPI types, bounded page requests,
cursor-based loading, duplicate suppression and workspace-generation guards.

Verification passed: OpenAPI contract check; workspace lint; typecheck; tests
(22 NativeKit boundary checks, Client 134, Admin 122, shared runtime 71, API
77, auth 64 and contracts 4); and Client/Admin Expo web exports. This slice
has no new migration. Device history acceptance is `NOT_RUN`; Samsung E2E
remains deferred until the four core business priorities and local checks are
complete. No financial write or provider operation was triggered.

## Membership suspension and reactivation — 2026-11-22

Admin Community People now exposes suspend/reactivate actions to Foundation, Branch and CBO Admin roles; Group Leaders cannot perform either action. The confirmation explains that suspension blocks access and closes current member sessions while existing financial obligations and schedules remain in place. Reactivation restores access eligibility after a fresh sign-in; old sessions remain revoked. The list retains suspended members and updates after a command succeeds.

The generated OpenAPI contract and API client include the revision-checked, idempotent lifecycle endpoints. API migration `0056_membership_suspension` supports the persisted state. Mobile tests cover both commands and the Admin People action flow. Physical-device acceptance for these controls is `NOT_RUN`; production readiness remains **NO-GO**.
