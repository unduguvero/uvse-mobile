# NativeKit Migration QA Evidence

**Updated:** 2026-11-24. Screenshots are evidence only for the route/theme/state shown. Never infer provider settlement or production readiness from a visual. The user deferred screenshot parity on 2026-11-20; the prototype comparison below is historical context, not an acceptance requirement.

## Additional Admin device follow-up — 2026-11-24

- PASS: current-source Admin password/TOTP sign-in reached the scoped
  Foundation and Branch workspaces on Samsung SM-A165F. Their Home, Finance
  and People routes opened; Finance showed wallet labels without exposing
  account balances. No Admin finance or community write was submitted.
- PASS: the later CBO login succeeded after restarting the local API process
  against the existing `scripts/e2e/.env` database. The earlier attempt was a
  connectivity failure while the API process was stopped. The five-role
  acceptance from 23 November remains the evidence for Foundation, Branch,
  CBO, Group Leader and Platform Admin; this follow-up freshly rechecked CBO.
- The Admin role recheck submitted no Admin finance or community action. The
  reusable E2E database was not reset or reseeded. The local Android build
  completed, but this follow-up does not replace the earlier all-role evidence
  or constitute release acceptance.

## Client finance sheet and community follow-up — 2026-11-24

- PASS: the NativeKit bottom-sheet footer reserves the device safe area plus a
  16-unit gap. On the unlocked Samsung SM-A165F, the Client transfer sheet's
  Back and Continue buttons were fully visible above Android's system
  navigation area; neither was clipped. The open step was dismissed without
  submitting another transaction.
- PASS: recipient/source cards separate member and organization wallets,
  auto-select the available personal source wallet, and omit other wallets'
  available/posted balances. Automated Client finance tests cover the default
  selection, wallet-type tabs and hidden balance text. The profile screen has
  an editable name/phone bottom sheet; the workspace switcher uses NativeKit
  person cards and fresh TOTP before switching.
- PASS: Client Community Updates reads the signed-in notification feed,
  filters organization updates and marks an update read. The shared Client and
  Admin navigation suites cover the API-backed state and empty/error paths.
- PASS: an accepted posted transfer closes the sheet and leaves its success
  notice on the Finance screen. A regression test reproduces the route-started
  sheet and a posted API response. A second synthetic Client transfer was
  submitted after the fix; the sheet closed on success and a read-only ledger
  check found one new posted request with a balanced journal and zero fee.
- PASS: a regular Client contribution-payment quote regression now models the
  API's scoped organization wallet with `can_initiate: false`. The mobile
  resolver proceeds to the quote because that flag represents executive
  organization-wallet initiation; the server still validates membership,
  obligation, quote and payment authorization. Before the fix, the request was
  rejected locally without calling the quote API. On-device payment retry is
  deferred until the code-first business milestones reach final acceptance.
- PASS: final mobile test run: 22 NativeKit boundary assertions; Client 16
  suites/174 tests; Admin 14 suites/162 tests; shared runtime 10 suites/74
  tests; API client 86 tests; auth 64 tests; contracts 4 tests; all 12 Turbo
  tasks. `pnpm lint`, `pnpm typecheck`, `pnpm contracts:check`, and `pnpm
  build` passed.
- Both authorized local transfers were verified as posted in the reusable E2E
  database; no provider endpoint was called. The fixture was not reset or
  reseeded. A synthetic contribution request was created, invited to the
  seeded Client, accepted/requested, then approved and assigned by Admin. Its
  payment stopped at the client quote preflight before the code fix; no quote
  or wallet debit occurred. Provider deposit/withdrawal, MGR payout device
  flow and production readiness remain unverified.

## Current-source Samsung route and Admin role acceptance — 2026-11-23

- PASS: the Client app opened Home, Finance, Grow, Community and Settings on
  Samsung SM-A165F. The Personal account editor opened as a bottom sheet with
  its editable fields and Save action visible together, then closed without a
  profile update.
- PASS: Client withdrawal now uses four steps: choose a source wallet, enter
  phone and amount, review the fee quote and confirm the destination, then
  enter the six-digit authenticator code and Wallet PIN. The authenticator
  control rendered as six NativeKit `TOTPInput` cells; Wallet PIN remained a
  password input. All step content and fixed Back/Continue actions were
  visible on-device without scrolling. A synthetic withdrawal quote preview
  was created against the reusable local fixture. The flow stopped before
  authenticator proof, Wallet PIN validation or request submission; there is
  no withdrawal request, ledger movement or provider operation from this
  check.
- PASS: the five seeded Admin roles completed password/TOTP sign-in on the
  Admin app and opened their expected scoped workspaces. Foundation showed
  the expected Grow-unavailable state; Branch opened the escrow-cycle
  portfolio; CBO opened the Contributions tab; Group Leader opened Grow with
  the Contributions tab available; Platform Admin opened its scoped home.
  Foundation, Branch, CBO and Group Leader used their assigned scopes. No
  Admin financial, approval, reconciliation or community mutation was
  submitted.
- PASS: the current-source Admin app opened Home, Finance and Community on the
  device. The authenticated route and role checks used the installed debug
  app with JavaScript served by Metro, not a release build.
- PASS: `uv run python scripts/e2e/verify_database.py` verified
  password/TOTP, workspace, refresh, inbox and scoped reads for all eight
  seeded accounts. The reusable database was not reset or reseeded.
- PASS: final mobile workspace checks: 22 NativeKit boundary checks; Client
  16 suites/167 tests; Admin 14 suites/156 tests; shared runtime 10 suites/74
  tests; API client 86 tests; auth 64 tests; contracts 4 tests; `pnpm lint`,
  `pnpm typecheck`, `pnpm contracts:check` and `pnpm build`.
- Screenshots are local-only in
  [`2026-11-23-production-e2e`](../../../_local/evidence/screenshots/mobile/2026-11-23-production-e2e/README.md).
  Some screens display synthetic fixture account details and must remain
  outside tracked repositories. This is device and automated-test evidence,
  not release certification or production acceptance.

## Client transfer keyboard and ledger acceptance — 2026-11-23

- PASS: on Samsung SM-A165F, the current Client build reached transfer details
  with the Android numeric keyboard open. The Back and Review transfer
  controls remained fully visible above the keyboard. The first Android Back
  dismissed the keyboard while keeping the stepper open.
- PASS: the user-authorized local E2E journey submitted one KES 1.00 internal
  transfer through the Client app. The app reported it posted; the API returned
  HTTP 201. A read-only check of the reusable `uvse_e2e` database found one
  recent posted request with a zero fee and a balanced two-line journal (100
  minor units debited and credited). No M-Pesa or other provider endpoint was
  called. Evidence excludes recipient account details and wallet balances.
- The reusable fixture now contains this single synthetic transfer. It was not
  reset or reseeded. Provider deposit/withdrawal journeys, Admin finance
  mutations, and MGR release device acceptance remain `NOT_RUN`; this is not
  full release acceptance or production readiness.

## Business-priority emulator acceptance — 2026-11-22

- PASS: the Client debug app loaded Home, Finance, Community, Grow (Programs,
  Rotations and Contributions) and Settings against a disposable copy of the
  seeded E2E database. Deposit and withdrawal opened full-screen stepper
  sheets with bounded detail scrolling and fixed actions; transfer destination
  choices are bounded so the stepper footer stays available. Withdrawal
  review reached the quote/secure-confirmation step. No deposit, transfer,
  withdrawal request, Wallet PIN, authenticator confirmation or provider
  operation was submitted. The seeded Client had one active personal goal
  (KES 0 of KES 100 collected), no active community Programs, and zero
  available community contribution requests. The assigned-payment path could
  not be exercised because the disposable fixture contains no payable
  assignment. Recipient lookup by account number returned the matching
  synthetic Group wallet; a KES 10 internal-transfer quote returned with a
  KES 0 fee. The flow stopped before Wallet PIN/authenticator confirmation,
  and no transfer endpoint was called. Screenshots and hashes for the goal
  and empty contribution state are recorded in the local-only evidence
  directory.
- PASS: all five Admin roles completed password/TOTP and workspace selection
  on the emulator. Platform, Foundation, Branch, CBO and Group Leader opened
  their scoped Home, Community and Finance views. Branch opened the escrow
  cycle portfolio and release queue; CBO opened Grow contribution review;
  Group Leader opened Grow programs; Foundation received the expected
  unavailable-workspace explanation for Grow. The Group Leader Community
  screen exposed no membership suspend/reactivate controls. Scoped API reads
  succeeded; no Admin mutation or reconciliation was submitted. The reusable
  account verifier separately covered all eight seeded accounts.
- PASS: Group Leader Grow rendered in light and dark themes. Representative
  CBO Contributions and Group Leader light/dark captures, build details and
  hashes are recorded in the local-only
  [`business-priorities-emulator` evidence](../../../_local/evidence/screenshots/mobile/2026-11-22-business-priorities-emulator/README.md).
- PASS: the final mobile workspace run passed 552 tests (NativeKit boundary
  22, Client 160, Admin 144, shared runtime 72, API client 86, auth 64 and
  contracts 4), plus `pnpm lint`, `pnpm typecheck`, `pnpm contracts:check` and
  Client/Admin Expo web builds. The Client/Admin Business Navigation suites
  passed after the final Finance-sheet layout change.
- Physical Samsung acceptance remains `NOT_RUN`; only Android emulator
  `emulator-5554` was available. Captures are from a debug build with the Expo
  development overlay; they are not release certification. The local API used
  a disposable E2E database copy; the reusable seeded database was not reset
  or reseeded. No real financial action or provider settlement was performed.

## Admin staff assignment role/workspace change — 2026-11-22

- PASS: the Foundation Admin Staff screen exposes Change role or workspace for
  an eligible active assignment. The NativeKit BottomSheet presents the
  target, workspace/role selector, cancel action and disabled-until-selected
  save action. Selecting an eligible CBO Admin destination enables save; the
  device walkthrough cancelled without submitting the change.
- PASS: the current-source Admin app was built for x86_64, installed on
  `sdk_gphone64_x86_64` (API 37), and loaded from current Metro JavaScript.
  Login/TOTP, workspace, staff-list and logout requests succeeded against the
  loopback E2E API. No migration or seed command ran, and no role-change
  request was submitted. Automated role/authorization behavior is covered by
  the API and mobile navigation suites; no financial action was invoked.
- PASS: mobile contract parity, all workspace tests (506), lint, typecheck and
  Client/Admin Expo web exports passed. The API warning-strict PostgreSQL
  suite passed 984 tests with zero skips; API lock, Ruff, formatting, strict
  mypy, Pyright and architecture checks passed.
- Screenshot evidence and SHA-256 are recorded in the local-only
  [`2026-11-22-admin-assignment-role-change`](../../../_local/evidence/screenshots/mobile/2026-11-22-admin-assignment-role-change/README.md).
  Physical Samsung acceptance remains `NOT_RUN`; this emulator check does not
  establish production readiness.

## Standard contribution cycle statements — 2026-11-21

- PASS: the guarded PostgreSQL HTTP journey verifies descending cycle pages,
  refund-aware remaining amounts, overdue state, Client self-only visibility,
  exact Group Admin scope, bounded participant pages and their continuation
  cursor. No migration or financial/provider action was required.
- PASS: generated OpenAPI contract parity, API transport tests, and Client and
  Admin Grow navigation suites. Full mobile workspace checks passed: NativeKit
  boundary 22, Client 135, Admin 123, runtime 71, API client 78, auth 64 and
  contracts 4; lint, typecheck and both Expo web exports also passed.
- PASS: the final API verification reported 974 guarded PostgreSQL tests with
  zero skips; lock, Ruff, formatting, strict mypy, Pyright and architecture
  checks passed.
- Physical-device capture is `NOT_RUN`. This screen shows cycle-level
  aggregates, not individual payment-allocation records; that history remains
  open. No ledger write or provider request was submitted.

## Branch Admin escrow-cycle portfolio — 2026-11-21

- PASS: Branch Admin Grow loads a bounded descendant-cycle portfolio with
  scope organization, cycle state and collected/target totals, and invokes the
  existing audited, idempotent reconciliation command for a selected cycle.
  The UI does not expose payer identity or create ledger/provider actions from
  the portfolio read.
- API coverage verifies exact Branch scope, cursor paging, CBO denial and
  successful reconciliation against guarded disposable PostgreSQL. Generated
  OpenAPI types, API transport and Admin navigation tests cover the contract
  and Branch Escrow flow.
- Final workspace verification passed: contract parity, lint, typecheck, tests
  (NativeKit boundary 22, Client 135, Admin 123, runtime 71, API transport 79,
  auth 64 and contracts 4) and both Client/Admin Expo web exports. The guarded
  API suite passed 974 tests with zero skips; API static checks passed.
- Physical-device portfolio/reconciliation acceptance is `NOT_RUN`; existing
  Branch screen captures predate this addition. No reusable E2E database or
  external provider transaction was used.

## Client/Admin Finance activity pagination — 2026-11-21

- PASS: Finance activity loads subsequent ledger pages with the API-returned
  cursor and current search/direction scope, appends them without repeating
  entry IDs, and removes the control when the API returns no next cursor.
  Page errors remain visible with the current cursor available for retry.
- Regression evidence: Client business navigation 57/57 and Admin business
  navigation 61/61. Full workspace tests passed: NativeKit boundary 22,
  Client 133, Admin 121, runtime 71, API transport 76, auth 64, contracts 4.
  `pnpm lint` (7 tasks), `pnpm typecheck` (12 tasks), and
  `pnpm build` (both Expo web exports), `pnpm contracts:check`, and
  `git diff --check` passed.
- Physical-device capture is `NOT_RUN`; no Android device or emulator was
  used for this change. The test transport is mocked and does not imply ledger
  writes, provider settlement, or production readiness.

## Scoped Admin Community member search — 2026-11-21

- PASS: the Admin directory sends a trimmed search term and retains it for
  pagination. The FastAPI directory test covers name matching, email
  non-matching, literal wildcard handling and the 120-character bound; the
  mobile Admin navigation test verifies the submitted query.
- PASS: mobile OpenAPI contract parity, API transport tests, workspace tests,
  lint, typecheck, and Client/Admin web exports. The guarded API suite passed
  960 tests with zero skips; lock, Ruff lint/format, strict mypy, Pyright and
  architecture checks passed. The full mobile workspace passed boundary checks
  (22), Client (132), Admin (120), runtime (71), API transport (76), auth (64)
  and contracts (4), plus lint, typecheck and both web exports.
- Device capture is `NOT_RUN`; no Android device or emulator was connected.
  This read-only search performs no financial or membership mutation.

## MGR overdue contribution status — 2026-11-21

- Client Grow Rotations shows a short warning when the API reports an unpaid
  assignment past its deadline. Admin Grow marks only the affected roster
  members. The warning is informational and does not imply a fee or penalty.
- The API OpenAPI snapshot was exported from the current FastAPI app and its
  TypeScript contract regenerated. Focused Client and Admin navigation tests
  pass; the guarded full PostgreSQL API suite passed 960 tests with zero skips,
  including overdue and fully paid status plus payment deadline enforcement.
- Full mobile verification passed: root boundary checks 22; Client 132 tests;
  Admin 120; runtime 71; API client 76; auth 64; contracts 4; lint (7 tasks),
  typecheck (12 tasks), contracts check and web builds (7 tasks).
- Physical-device QA is `NOT_RUN`: `adb devices -l` reported no attached device
  or emulator. No reusable-E2E-data or external-provider transaction was
  performed; financial commands exercised by the API integration test used
  synthetic data in the guarded disposable database.

## Featured navigation and current route evidence — 2026-11-19

Both apps consume the immutable NativeKit alpha.8 archive, SHA-256
`b0cbde0304efe43a5fb389548cda077755b41eb485d575a9844a51852a61e5b8`. On
Samsung SM-A165F (Android 16, arm64-v8a, 1080×2340), sequential arm64 debug
development-client builds were installed: Client SHA-256
`258749544afea405523ca108eb4207f8fa6fe604b6afb761286bd51a6dd2da67`; Admin
SHA-256 `c8c80ed99f42631db02d82d2acd5ee19c5bb658ad658ebf0a5dc57c1aa575e99`.
The APKs are development-client shells. Alpha.8 JavaScript was served from
Metro on ports 8081 (Client) and 8082 (Admin); these builds do not embed that
JavaScript as production app bundles.

The captured current-source route set and SHA-256 values are recorded in the
ignored local manifest at
`../../../_local/device-qa/2026-11-19-featured-navigation/manifest.json`.
That manifest contains 29 PNG captures. The shared header shows the UVSE mark,
current role/workspace, notification action and profile initials. Client Grow
uses the gold accent circle with a readable selected label in Light and Dark;
Admin Action remains primary-colored.

| App and state | Current-source capture coverage | Result and boundary |
| --- | --- | --- |
| Client Home, Finance, Grow, Community, Settings | All five routes in Light and Dark | Shared header and featured Grow dock remain visible across routes. Screens use seeded Persephone/Ithaca reads. |
| Client finance entry | Deposit, Send and Withdraw initial step sheets in Light | Each opened at step one and was canceled; no financial/provider command was submitted. |
| Admin Home, Finance, Community, Settings | All four routes in Light and Dark | Shared header and primary Action dock; seeded Athena Branch workspace, scoped reads only. |
| Admin Grow and Action | Programs, Participation and Escrow tabs plus Action quick-action sheet in Light and Dark | Route and tab controls were opened for visual verification. No approval, release or financial action was submitted. |
| HTML reference | 139 interactive prototype captures | Fresh check: 139 listed, 0 missing PNGs, 0 SHA-256 mismatches. Prototype images remain design reference only. |

This establishes current-source route and navigation smoke coverage, not
pixel-measured acceptance. App data and workflows intentionally follow the
current API-backed Client/Admin accounts rather than the HTML's illustrative
people, balances and success states. On-device onboarding completion, consent
submission, KYC upload/review, security enrollment, account recovery and Wallet
PIN flows remain unverified;
their HTML screens are captured and corresponding app journeys remain covered
by automated tests. TalkBack, dynamic type, tablet/iOS, production signing and
independent P0 release evidence remain open. Production stays **NO-GO**.

## Authentication, profile and form UX device follow-up — 2026-11-20

Current Metro JavaScript was served to the installed Samsung SM-A165F debug
clients; no new native APK was built for this check. Device interaction was
limited to seeded sign-in and read-only UI inspection.

| App and state | Result | Boundary |
| --- | --- | --- |
| Client sign-in and workspace | Seeded password/TOTP authentication reached the selected Client workspace and Home. | No account setup, finance or provider mutation was submitted. |
| Client profile editor | Personal information opened in a BottomSheet with first/middle/last name, phone and Save visible together. | The profile was not saved. |
| Client identity documents | The profile KYC sheet advanced from document type to upload/status actions, then Back returned to the first step while keeping the sheet open. | No sample document was selected and no document was uploaded. |
| Admin sign-in and workspace | The Admin audience bundle completed seeded foundation-admin password/TOTP sign-in, selected Olympus Foundation and loaded Admin Home. | Other Admin roles were exercised by the reusable API verifier below, not by five separate device sessions. |
| Admin linked accounts | The BottomSheet showed the other-account email, six-cell NativeKit authenticator input and confirmation CTA together. | No email or authenticator code was submitted and no link request was created. Screenshot: `../../../_local/device-qa/2026-11-20-auth-ux/admin-account-link-sheet.png`. |
| Reusable E2E fixture | `uv run python scripts/e2e/verify_database.py` passed for 8 synthetic accounts, including all 5 Admin roles, workspace selection, refresh, inbox reads and scoped audit/KYC checks. | Uses the documented local `uvse_e2e` fixture; this is not the pytest persistence database. |

These checks establish selected authentication and form behavior on the
current debug clients. Onboarding activation, consent submission, real KYC
upload/review, recovery completion, Wallet PIN changes, other Admin roles on
device, dark-theme form inspection, accessibility and release signing remain
unverified. No screenshot parity claim is made; production remains **NO-GO**.

## Latest auth-surface smoke and transfer stepper — 2026-11-20

Fresh arm64 debug development-client APKs were built sequentially from the
canonical checkout's generated Android projects after confirming its native
projects and app identifiers match the feature branch base. Client SHA-256:
`700e6a202971c872e7c5f139aa14e3462656899fe1dd5535f45562528edc0503`; Admin
SHA-256: `1d859e044c8a6691d16ecba74a7cbc82bfbeac20296660587b2af3a5da301e7a`.
Both APKs installed successfully on Samsung SM-A165F (Android 16,
arm64-v8a). Current JavaScript was served from the feature worktree's Metro
servers on ports 8081/8082; the debug APKs are shells and do not embed this
JavaScript.

| App/state | Current-source evidence | Boundary |
| --- | --- | --- |
| Client Welcome/Sign in | Light and Dark screens rendered; sign-in shows password reset and invitation entry. | No login, password-reset request or onboarding action was submitted. Captures: `../../../_local/device-qa/2026-11-20-auth-settings/client-login-light.png` and `client-login-dark.png`. |
| Admin Welcome/Sign in | Light and Dark screens rendered; sign-in shows password reset and invitation entry. | No login, password-reset request or onboarding action was submitted. Captures: `../../../_local/device-qa/2026-11-20-auth-settings/admin-welcome-light.png`, `admin-login-light.png` and `admin-login-dark.png`. |
| Client Send money stepper | Automated navigation tests cover source, destinations, details, allocation and review. Regressions cover source-wallet changes clearing old split destinations, single-member internal-transfer quotes, and rejection of internal withdrawal destinations. | No transfer quote, finance request, provider call or money mutation was sent from the device. The stepper was not opened on the device in this pass. |
| Auth/recovery and onboarding | Full Client/Admin/runtime tests pass, including the returning-login, factor-recovery, onboarding and security journeys. Six-digit codes use segmented NativeKit inputs; Wallet PINs use masked password inputs. | On-device MFA, recovery, consent, KYC, completion and Wallet PIN mutation were not submitted. |
| Reusable E2E fixture startup | Read-only counts showed 8 saved fixture accounts and 12 active identities. The documented seed guard refused to seed. | The start script's migration command completed before the seed guard stopped startup. I did not rerun the seed or reset the volume. A temporary API was launched only after verifying `ENVIRONMENT=local` and the target `127.0.0.1:5546/uvse_e2e`. No app login, profile, KYC, PIN, onboarding or finance mutation was submitted. |
| Full mobile verification | PASS: 22 NativeKit boundary checks; Client 15 suites/123 tests; Admin 13 suites/112 tests; runtime 10 suites/67 tests; API client 72 tests; auth 64 tests; contracts 4 tests; 12 Turbo test tasks. Contracts, lint, typecheck, build and `git diff --check` passed. | This verifies source and mocked UI journeys, not production services or app release readiness. |

The screenshot-parity request remains deferred. Login UI was inspected in both
themes for both audiences. On-device onboarding completion and the actual Send
money steps remain unverified; their automated journeys pass. The standard
E2E API launcher could not finish because the seed guard detected additional
active identities, so no seed/reset path was used. Production remains
**NO-GO**.

## Interactive HTML reference captures — 2026-11-17

Captured the HTML prototype at
`../implementation/uvse_mobile_complete_onboarding.html` through its own
interactive screen, role and theme controls. Each image is the centered
`.device` preview (389×803 CSS pixels) from a 1600×1500 browser viewport; it is
not a mobile app screenshot. The 139 files cover Client/Admin light and dark
route screens, tab variants, all nine onboarding states plus recovery-code
preview, and workspace/invitation/finance/Grow/approval dialogs. The matching
filename, screen state, byte length and SHA-256 values are in
`HTML_REFERENCE_CAPTURE_MANIFEST.csv`. Image files remain ignored under
`../../../_local/evidence/screenshots/mobile/2026-11-17-html-reference/complete-screen-capture/`.

All values and names in this HTML are illustrative. The prototype's one-form
Deposit/Send/Withdraw dialogs do not implement production finance behavior or
the requested stepper. No API or financial operation was triggered by these
captures. At capture time, mobile visual parity work was **IN_PROGRESS**. The
user deferred screenshot parity on 2026-11-20; these files remain design
references and must not be counted as app route, test or device acceptance
evidence.

## Current mobile app parity and device verification — 2026-11-18

Current-source Android checks used Samsung SM-A165F (Android 16, arm64-v8a)
with the previously installed Expo-aligned Client/Admin debug containers and
the working-tree JavaScript served by Metro on ports 8081/8082. The local
guarded API was reachable through ADB reverse on port 8100. No new native APK
was built after this JS source edit. Device images remain ignored under
`../../../_local/evidence/screenshots/mobile/2026-11-17-device/`.

| App and state | Capture names | Result and boundary |
| --- | --- | --- |
| Client Home, Finance, Community, Settings | `client-{home,finance,community,settings}-current-source-{light,dark}.png` | All four routes were opened in both app themes. UI-tree checks found the workspace switch action and profile initials `PM` on each route. The screenshots show current fixture-backed reads. |
| Client Grow | `client-grow-{programs,goals,rotations,investments}-current-source-{light,dark}.png` | All four selectable tab states were captured in both themes. The full labels fit on the device with NativeKit icons above them. Investments explains that the feature is unavailable; no offer or investment action is fabricated. |
| Client Security Center | `client-security-center-current-source-light.png` | Current-source, read-only settings/security view in Light. Dark Security Center was not captured. |
| Client finance stepper entry | `client-finance-{deposit,send,withdraw}-stepper-current-source-light.png` | Each sheet opened to its first step. Each was canceled without continuing or submitting; no finance write/provider request was sent. |
| Admin Home, Finance, Community, Settings, Action menu | `admin-{home,finance,community,settings,action-menu}-current-source-{light,dark}.png` | Routes were opened in both app themes with Hera's Foundation workspace. Route checks found profile initials `HF`. Action menu was opened for capture only. |
| Admin Grow | `admin-grow-foundation-current-source-{light,dark}.png` | Foundation correctly displays the unsupported-scope state. Branch/CBO/Group behavior remains represented in automated tests; those Admin scopes were not exercised on device in this run. `/approvals` remains unavailable. |

The current implementation corrects the shell avatar to use the full account
name, matching `PM` and `HF`, and presents Client Grow as four compact
icon-over-label tabs. The selected workspace, wallet and activity data came
from the signed-in synthetic accounts and scoped API reads. The HTML's
illustrative balances, people, activity and success states were not copied
into application or database state. No account, consent, KYC, invitation,
Wallet PIN, transfer, deposit, withdrawal, approval or provider mutation was
submitted in this device pass. Client appearance was restored to Dark and
Admin appearance to Light; Android system appearance was not changed.

Expo's development `Tools` overlay remains visible in these debug screenshots
and can cover lower-page content; it was moved clear of the top header. The
initial Admin launch showed a blank surface while Metro compiled its bundle;
the route rendered after bundling completed. Startup logcat recorded
`WindowManager.BadTokenException` and a ReactHost context-not-ready soft
exception before the screen became interactive. A fresh release binary was
not used to decide whether these startup messages reproduce. TalkBack, font
scaling beyond the device's default, tablet/iOS layouts and release signing
remain unverified. These screenshots support partial current-source route
verification and do not establish pixel-perfect parity or production
acceptance.

The HTML reference screenshot images and manifest are separate from the app
captures above. All 139 prototype PNGs are checksummed in
`HTML_REFERENCE_CAPTURE_MANIFEST.csv`; local PNGs are not committed.

The earlier rows below record dated migration checkpoints. This latest section
supersedes their current-source/device status only for the listed items.

## Mobile verification after HTML parity changes — 2026-11-18

| Check | Result | Evidence boundary |
| --- | --- | --- |
| Frozen dependency install | PASS: `corepack pnpm install --frozen-lockfile` | Lockfile and local NativeKit artifacts resolve without changing the dependency graph. |
| Contracts | PASS: `corepack pnpm contracts:check` | Generated mobile API contract consistency; no API source was changed. |
| Lint and typecheck | PASS: `corepack pnpm lint` (7 tasks); `corepack pnpm typecheck` (12 tasks) | Current mobile working tree, including the Client Grow tab implementation and tests. |
| Full tests | PASS: `corepack pnpm test` (21 NativeKit boundary checks; Client 15 suites / 114 tests; Admin 13 suites / 105 tests; runtime 10 suites / 67 tests; API client 71 tests; auth 64 tests; contracts 4 tests; 12 Turbo tasks) | Mocked UI journeys, package contracts and import boundaries; not a provider or production verification. |
| Web builds | PASS: `corepack pnpm build` (7 tasks) | Client and Admin Expo web exports; no new Android APK was built after these JavaScript edits. |
| Whitespace | PASS: `git diff --check` | Working-tree whitespace check. |

Production remains **NO-GO**. On-device onboarding/recovery, accessibility,
larger font scales, tablet/iOS, Admin Branch/CBO/Group Grow screenshots,
pixel-measured design comparison, release signing and independent P0 readiness
evidence remain open.

## Mobile package and workspace verification — 2026-11-19

| Check | Result | Evidence boundary |
| --- | --- | --- |
| NativeKit verification | PASS: `corepack pnpm verify` | Package checks, typecheck and tests for the alpha.8 source. |
| NativeKit packed Android consumer | PASS: `corepack pnpm smoke:packed:android` | The immutable archive exports and bundles in a packed Android consumer. This is not a release APK or production signing check. |
| Frozen install and API contracts | PASS: `corepack pnpm install --frozen-lockfile`; `corepack pnpm contracts:check` | All eight mobile workspace projects resolve from the checked-in lockfile and generated contracts. |
| Mobile lint and typecheck | PASS: `corepack pnpm lint`; `corepack pnpm typecheck` | Client, Admin, shared runtime, API client, auth, config and contracts packages. |
| Full mobile tests and builds | PASS: `corepack pnpm test`; `corepack pnpm build` | Workspace tests and Client/Admin Expo web exports; no financial/provider integration action was run. |
| Diff whitespace | PASS: `git diff --check` | Mobile working tree after the implementation and documentation edits. |

These checks and current-source route screenshots do not close onboarding,
accessibility or production readiness. The default release decision remains
**NO-GO**.

## Latest current-source and device verification — 2026-11-17

| Check | Result | Evidence boundary |
| --- | --- | --- |
| NativeKit package | PASS: `@uvse/nativekit@0.2.0-alpha.6`, SHA-256 `54f6ddd718d731bbdffc83e8a36d5e3452dc14170beacc4848e03e1d463c44a2`; artifact and mobile vendor checksum manifests verify. | Local immutable tarball and packed consumer verification; still prerelease. |
| Expo SDK package alignment | PASS: Expo `58.0.26`, Dev Client `58.0.21`, Router `58.0.32`; `expo install --check` passed in Client and Admin. | The previous catalog versions were behind the installed SDK’s compatibility metadata; the shared catalog and lockfile were updated and frozen-installed. |
| Frozen mobile install and source checks | PASS after SDK patch alignment: `corepack pnpm install --frozen-lockfile`, `contracts:check`, `lint`, `typecheck`, `test`, `build`. | 21 NativeKit boundary checks; Client 15 suites / 111 tests; Admin 13 suites / 102 tests; mobile-runtime 10 suites / 67 tests; API client 71 tests; auth 64 tests; contracts 4 tests; both Expo web exports. 12 Turbo tasks passed for the relevant full commands. |
| Foundation Admin Grow scope correction | PASS | New automated regression ensures a Foundation Admin with the broad contribution capability does not call Branch/CBO/Group-only release or program endpoints. Existing CBO and Branch Grow tests pass. Live device shows explicit unsupported-scope state without another Grow request. |
| Fresh Client/Admin arm64 debug APK build and install | PASS on Samsung SM-A165F, Android 16, arm64-v8a | Latest Client SHA-256 `801d007623051e1a01a01a890e22d3e4bbb64885954089c97e5fee3ee19a72bd`; Admin SHA-256 `79b59329f7fdb0cfbbc9daff1956d2ae0eee165aff37bf56b4dc6924ab7fe10a`. Both aligned SDK-patch APKs completed seeded password/TOTP authentication and opened the selected routes below, with current JavaScript served by Metro. |
| Client/Admin all-ABI release-variant APK builds | PASS, build only | Sequential `assembleRelease` completed for `armeabi-v7a`, `arm64-v8a`, `x86`, `x86_64` on the aligned Expo packages. Client SHA-256 `cbb8466f28ca8373fea77b3369fdbd6d32d4f86f74278de75eb2d0c785b7ebbf`; Admin SHA-256 `0d929034ebc9ae15acffa32aea30bd1ca7afb9a0d854b16cbd72d986da1a0131`. Not installed; production signing/distribution is not verified. |
| Client device routes | PARTIAL PASS, saved Light appearance while system night mode was enabled on the current aligned SDK-patch APK + Metro source | Seeded Client password/TOTP authentication succeeded. Home, Finance, Grow, Community and Settings rendered. Home/Finance/Grow/Community issued fixture-backed reads; Settings was a read-only route. A targeted read of the app's `undugu.mobile.appearance` preference returned `light`. API request logs showed successful GET responses and no post-auth mutation request. |
| Admin device routes | PARTIAL PASS, saved Light appearance while system night mode was enabled on the current aligned SDK-patch APK + Metro source | Seeded Hera Foundation password/TOTP/workspace login succeeded. Workspace, Finance, Grow, Community and Settings rendered. Workspace, Finance and Community issued scoped reads; Foundation Grow displayed an unsupported-scope state without calling Branch/CBO/Group release endpoints. A targeted read of the app's `undugu.mobile.appearance` preference returned `light`. API request logs showed successful GET responses and no post-auth mutation request. |
| Warm Metro cache startup anomaly | OBSERVED, not reproduced after cache clear | First launch served `expo-router@58.0.31` and displayed `RangeError: Maximum call stack size exceeded` with repeated `get NativeModules` frames. Restarting Metro with `--clear` served Router `58.0.32`; Admin and Client Welcome rendered. Stale Metro cache/version mismatch is the likely cause, not a confirmed upstream root cause. Current per-process logs have no fatal RangeError or `AssetRegistry.getAssetByID`; Admin log retains nonfatal ReactHost/WindowManager startup messages. |
| Runtime CSS/font warnings | APP CSS/remount/splash/font crash NOT OBSERVED on cold-cache launches | The app-native `ordinal` CSS candidate and NativeKit TokenScope remount warning remain fixed. Expo LogBox third-party CSS dropped-declaration messages remain during Metro compile. Exact font-family/fallback and glyph metrics were not measured. |
| Reusable `uvse_e2e` fixture | PASS: README verifier checked 8 synthetic accounts | Password/TOTP, workspace, refresh, inbox and scoped reads passed, including expected wrong-scope denial. The documented startup seed funded one synthetic test wallet during this run. That fixture setup is distinct from app activity; no app finance/provider mutation was submitted. `UVSE_TEST_DATABASE_URL` stayed unset, and the E2E fixture was not used for pytest. |
| Screenshots | Recorded | The shared manifest now includes current aligned SDK-patch captures for Client Welcome/Home/Finance/Grow/Community/Settings and Admin Workspace/Finance/Grow/Community/Settings, with hashes and route limits. The previous aligned Welcome captures and warm-cache error are retained. XML and Admin process logcat are retained under `../../_local/device-qa/2026-11-17/`. |
| Remaining acceptance | OPEN | Verify dark appearance on the aligned SDK-patch build; TalkBack/dynamic type, tablet/iOS, exact font-family verification, production signing/distribution, provider sandbox, legal/operations/security/support and other P0 gates also remain open. Latest aligned-binary authentication and selected-route checks are complete only for the listed routes and scoped reads. Production stays **NO-GO**. |

## Visual comparison with the onboarding prototype — 2026-11-17

Compared the rendered Client/Admin entry screens and the current product routes
against the interactive [HTML prototype](../implementation/uvse_mobile_complete_onboarding.html).
The complete mobile UI does **not** match the prototype yet. The screens use
the same broad UVSE green/gold direction, but product layouts and navigation
still differ.

| Area | Result | What differs |
| --- | --- | --- |
| Client and Admin Welcome | CLOSE COMPOSITIONAL MATCH; physical-device verified with current JavaScript served by Metro | Both now show the illustrated hero, eyebrow, headline, supporting copy, benefit chips and primary/secondary actions. Client still offers community invitation entry; Admin keeps the staff-invitation destination. The prototype omits the app's Resume setup action and branded NativeKit header. This is not pixel-identical. |
| Client Home | PARTIAL HIERARCHY MATCH; physical-device verified on current Metro source | The signed-in Home shows the API-backed wallet balance, 30-day money in/out, posted/reserved summary, quick access and recent activity. This follows the prototype's broad information order, but uses NativeKit styling and a dynamic “Welcome back” greeting. Prototype deposit controls, invitation/statements shortcuts and sample savings content are not part of this route. |
| Admin Workspace | PARTIAL HIERARCHY MATCH; physical-device verified on current Metro source | The Foundation Admin Home shows the selected workspace, assigned role and authorized organization count. People/groups, staff invitations and KYC review shortcuts follow returned capabilities. The prototype's Admin example is a Delphi Branch dashboard with illustrative totals and approval queues, so its figures are not comparable to this Foundation workspace. |
| Sign-in and onboarding | NOT A VISUAL MATCH; flows intentionally follow different authority | The app uses server-backed audience, invitation, legal-consent, identity, security and resume gates. The prototype's nine-screen walkthrough accepts illustrative OTP/KYC/authenticator input and shows demo success. Its screens must not replace backend gates or be presented as real account creation. |
| Navigation | PARTIAL MATCH | Client has the same five main destinations. Admin's prototype navigation differs from the current capability-aware Admin destinations. |

The Welcome adjustment is confirmed on Samsung SM-A165F / Android 16 using the
installed SDK-patch debug containers and current Client/Admin JavaScript from
Metro. Compact-phone sizing and safe-area padding keep the Resume setup control
inside the visible content area. Captures include system bars and the Expo
development-menu control; they do not certify production binaries or other
screen sizes. Capture windows, source revision and image hashes are recorded in
`../../_local/device-qa/2026-11-17/welcome-prototype-comparison.json`. Local
image evidence and SHA-256 values are recorded in
`../../_local/device-qa/2026-11-17/welcome-client-prototype-compare.png`
(`cf82b56ca01d9c30885d36d7778d05a687b7d932977950c6f3ac6d1deb8a1124`) and
`../../_local/device-qa/2026-11-17/welcome-admin-prototype-compare.png`
(`65df89c3bba347a77f9da2890dc819cd28d2c526d5953e1da1d100aee46c4501`). The
next visual alignment work should use prototype hierarchy only where current
API data and role capabilities support it. Overall UI parity remains open.

The post-change Home/Workspace check was captured on the same device and
installed APKs listed above, with the current working-tree JavaScript served by
Metro on branch `codex/nativekit-full-cutover-2026-11-17` (base revision
`c05b4a323baa2a36689ac1326a66a0db87f3d9c3`). Seeded Persephone Client and Hera
Foundation Admin accounts completed password/TOTP authentication and opened
their Home routes. No finance operation was submitted. Screenshots include
system bars and the Expo development-menu control; the local captures and hashes
are:

- Admin workspace: `../../_local/device-qa/2026-11-17/admin-home-workspace-alignment.png`
  (`36365a4c2a640571bd28d18ee2421cd17830d4a75d27f915592cc1452443d19f`).
- Client Home: `../../_local/device-qa/2026-11-17/client-home-workspace-alignment.png`
  (`c6ecca90135b01aff35a63010d75fb6112a4f805c85006204423b740a506e0af`).
- Client quick access: `../../_local/device-qa/2026-11-17/client-home-quick-access.png`
  (`a3fcfce5c55e601454f6cd44a65a9513de833d74377525b921db8ff9771b6660`).
- Client recent activity: `../../_local/device-qa/2026-11-17/client-home-activity.png`
  (`3b0210b6e20da52c2552c6908fb7212e5a94f086753ad6888e529b3ce0c78cb3`).

## Home and Workspace alignment slice — 2026-11-17

The shared Home composition now uses a prominent Client wallet balance or
Admin workspace summary, two compact API-backed money-flow cards, a two-column
quick-action grid and a separate recent-activity section. Client routes open
the existing Finance, Grow and Community screens. Admin shortcuts use the
returned organization/invitation/KYC capabilities and the existing finance
role gate. The scope list, security controls, creation form and finance error,
loading and empty states remain in place. No new API calls or business
operations were added.

Targeted Client/Admin route tests cover the new actions and summaries, and
regressions reject the prototype's sample balances, counts and savings goal.
The post-change Home/Workspace composition is now physical-device verified as
described above. It is a partial hierarchy match, not pixel parity: NativeKit
typography and cards differ from the HTML, and illustrative prototype actions
and savings data remain absent. The reusable E2E database was used only for
seeded login and read-only Home data; the persistent database volume remains
intact.

Automated verification after this slice passed: `corepack pnpm contracts:check`,
`corepack pnpm test` (21 NativeKit boundary checks; Client 15 suites / 112
tests; Admin 13 suites / 103 tests; runtime 10 suites / 67 tests; API client 71
tests; auth 64 tests; contracts 4 tests), `corepack pnpm lint`,
`corepack pnpm typecheck`, `corepack pnpm build` (Client and Admin web exports),
and `git diff --check`.

The prior Welcome-slice automated verification on 2026-11-17 passed: `pnpm test` (21
NativeKit boundary checks; Client 15 suites / 112 tests; Admin 13 suites / 102
tests; mobile-runtime 10 suites / 67 tests; API client 71 tests; auth 64 tests;
contracts 4 tests), `pnpm lint`, `pnpm typecheck` and `pnpm build` (Client and
Admin Expo web exports). `git diff --check` passed.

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

## Earlier fresh verification checkpoint — 2026-11-17 (before alpha.6 device run)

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

## Earlier physical-device evidence — superseded where the latest section above covers the same claim

The earlier Client debug APK (`dd3f4c98bff657ccfc1c3c79aa08d76de5324156dbd2e1419b1d9eab2b67ea11`) rendered the fixture-backed signed-in home, NativeKit `/welcome`, and the NativeKit `/login` form in light mode on Samsung SM-A165F (arm64-v8a). The login form was not submitted. The E2E fixture verifier separately proved API authentication and scoped reads; it does not prove an on-device login transaction. The Client home is still on the legacy UI. The same APK hash resulted from the fresh build after security setup because the dev-client debug variant obtains application JavaScript from Metro.

The Admin debug APK (`80ff455e6231d2dc266431d8214593e2e75dc695d959924be7b617dd32e40111`) built and installed, but the paired wireless ADB transport disappeared before launch. Admin font, Ionicons, welcome, login, dark mode and route behavior remain **not verified on device**. Do not claim the historical Admin `AssetRegistry.getAssetByID` issue is fixed yet.

The current Community NativeKit implementation has not been rendered on a physical device in light or dark mode. `adb devices -l` returned no connected devices during this slice, so the route remains `NOT_VERIFIED` on device.

See `../../../_local/evidence/screenshots/mobile/2026-11-17-nativekit-full-ui/manifest.json` for device, route/theme, UTC screenshot times and image hashes. Debug screenshots include the development-menu overlay. No secret values or provider operations were used.

## Previous current-source verification checkpoint — 2026-11-17 (superseded above)

| Check | Result | Evidence boundary |
| --- | --- | --- |
| Mobile generated contracts | PASS: `corepack pnpm contracts:check` | Generated OpenAPI contract check only; no API source changed. |
| Mobile lint | PASS: `corepack pnpm lint`, 7 package tasks | Current working source. |
| Mobile typecheck | PASS: `corepack pnpm typecheck`, 12 Turbo tasks | Includes Client, Admin, runtime and test source. |
| Mobile tests | PASS: `corepack pnpm test`; 21 boundary checks, Client 15 suites / 110 tests, Admin 13 suites / 101 tests, runtime 10 suites / 67 tests | UI and mocked API journey evidence; it does not establish provider settlement or production state. |
| Mobile web builds | PASS: `corepack pnpm build` | Client and Admin Expo web exports; not native rendering evidence. |
| NativeKit package | PASS: `corepack pnpm verify`, local packing/checksum checks, packed Android consumer export | Alpha.3 SHA-256 `9b14b9aac9d1e81349b09d2cba22018ddd7bbd7990022d88c00ac2e2e290fb4c`. The packed Android export still logs 17 dropped declarations from `global.native.css`. |
| Current Client/Admin Android debug builds | PASS, build only: `scripts/android-build-sequential.sh all --debug-arm64` | Client APK SHA-256 `5e1d37554f7028f408af684699d283e2b0cb738bf4da6afcb03ee7993cc7bdeb`; Admin APK SHA-256 `681788423884c92cc23226073efbc696c6e1d1d5993f1840ed4a0ddb4eefa132`. No device install or launch is implied. |
| ADB availability | BLOCKED for device verification | `adb devices -l` returned no connected device. No current-source screenshots, logcat or native font glyph evidence were captured. |
| README-documented `uvse_e2e` verifier | PASS: `uv run python scripts/e2e/verify_database.py` for 8 seeded synthetic accounts | Covered password/TOTP, role workspace, inbox, session/refresh and scoped reads, including expected Group Leader denial. Starting the guarded local API reported 0 newly funded wallets. The verifier rotated ordinary sessions/refresh tokens. No finance or provider action was run. |
| Guarded API pytest database | NOT USED | `UVSE_TEST_DATABASE_URL` remained unset; the E2E database was not used for pytest. PostgreSQL-dependent API tests remain skipped, not passing evidence. |

The reusable E2E database was left running with its persistent volume intact;
the temporary API process was stopped after verification. Current-source
route UI is `CODE_COMPLETE` only. The 17 CSS declarations, the earlier
className-variable remount warning, native font rendering, light/dark and
accessibility device cases remain open. No production or provider operation
was performed.

## Evidence hierarchy

Use these exact categories: `source exists`, `automated test verified this commit`, `physical device verified this APK`, `external provider sandbox verified`, `production operationally verified`, or `not verified`. Record commit/branch, package SHA, app/audience, route, theme/state, device/ABI, UTC time, output SHA-256, and reviewer. Do not include access tokens, callback URLs, personal numbers, KYC images or transaction secrets.

## MGR cycle-history verification — 2026-11-21

| Surface | Result | Evidence boundary |
| --- | --- | --- |
| Client cycle statements | PASS, automated | Client Grow loads pages on demand and renders only its own member row, recipient turn, paid/refunded/remaining values, overdue state and payout status. The mobile navigation tests verify initial load and older-cycle cursor paging. |
| Group Leader statements | PASS, automated | Admin Grow renders all scoped Group roster rows with cycle balances and payout state. The test verifies the Admin history endpoint and the two participant rows. |
| API client contract | PASS, automated | Generated OpenAPI types, query-bound validation and Client/Admin route transport tests pass. API scope and pagination behavior are also verified by the guarded PostgreSQL HTTP journey. |
| Workspace checks | PASS | Contracts check, lint, typecheck, all mobile workspace tests and Client/Admin Expo web exports passed. Counts: boundary 22; Client 134; Admin 122; runtime 71; API 77; auth 64; contracts 4. |
| Physical-device history | NOT_RUN | No MGR history screen was opened or captured on-device in this slice. Device acceptance is deferred until local implementation and automated tests cover the four business priorities. |
| Financial/provider operations | NOT_RUN | These history checks are read-only. No ledger write or external provider operation was initiated. |

## Contribution payment-history verification — 2026-11-21

| Surface | Result | Evidence boundary |
| --- | --- | --- |
| Client Grow payment history | PASS, automated | Navigation test opens the expandable history, renders net paid/refunded/gross values and loads the next cursor page. Client API scope is verified separately by the guarded PostgreSQL HTTP journey. |
| Admin Grow payment history | PASS, automated | Navigation test resolves the scoped membership label and loads the next cursor page. Admin API exact-scope access and parent-scope denial are verified by the guarded PostgreSQL HTTP journey. |
| Generated API contract and transport | PASS, automated | FastAPI OpenAPI contract check, generated TypeScript types and Client/Admin endpoint/query validation tests pass. |
| Mobile workspace checks | PASS | Contracts check, lint, typecheck, all tests and Client/Admin Expo web exports passed. Counts: boundary 22; Client 135; Admin 123; runtime 71; API 79; auth 64; contracts 4. |
| Physical-device history | NOT_RUN | No contribution payment history was opened on Samsung in this slice; device E2E remains deferred until all four business priorities and local checks are complete. |
| Financial/provider operations | NOT_RUN | These views are read-only. No ledger write, payment provider action or reusable E2E database mutation was performed. |

## Client contribution payment acceptance — 2026-11-24

| Surface | Result | Evidence boundary |
| --- | --- | --- |
| Client contribution payment | PASS, physical device | On Samsung SM-A165F in the seeded Member session, the Client opened the assigned CBO contribution, received a payment quote, confirmed with Wallet PIN and TOTP, and saw the posted success state. The reusable `uvse_e2e` database was used as authorized; the API process was restarted only. No migration, reset, reseed, or external provider call occurred. |
| Quote and authorization | PASS | A regular Member was able to quote the active assigned contribution from their personal wallet to the CBO contribution wallet. The quote showed the contribution amount and fee, with no balances for other wallets. The quote preflight change is covered by the regression test recorded above. |
| Ledger and obligation | PASS, read-only verification | The obligation is closed at its assigned target. Database verification found one contribution payment, one posted request, one posted journal batch and two journal entries; debit and credit totals balance. No wallet balances or account identifiers were included in the verification output. |
| Bottom sheet behavior | PASS, physical device | The confirmation CTA was fully visible. Its bottom edge was 19 px above the Android system navigation area on the captured 1080×2340 display. After successful posting, the payment sheet closed and the success notice appeared on the Grow screen. |
| Provider-backed deposit/withdrawal | NOT_RUN | Both Daraja sandbox toggles are disabled in the local E2E configuration and neither STK nor B2C provider is configured. No provider request or simulated settlement was attempted. |
| Additional final acceptance | NOT_RUN in this slice | This run covers one synthetic Member contribution payment. It does not establish Admin-device acceptance, deposit/withdrawal/provider settlement, the full role/scope matrix, or a complete MGR collection and payout cycle. |
