# NativeKit Migration Execution Plan

**Updated:** 2026-11-19 (Africa/Nairobi)
**Baseline:** mobile `13f5741ff07b825a2f3134d14c5be16437abcdcc`; NativeKit `afe9a195ecc55c1672d93378fb5cc151092f7da1`; API `9bfffcc892a0ef18b9cded4d9f6b346ccbf5b0be`.

The master prompt at `docs/implementation/UVSE_NATIVEKIT_FULL_UI_AND_PRODUCTION_READINESS_CODEX_MASTER_PROMPT.md` is the product and release authority. NativeKit owns reusable visual primitives, themes, typography semantics and generic navigation. Mobile owns API transport, audience boundaries, screen orchestration and domain flows. FastAPI remains authoritative for identity, authorization, consent, money, ledger, audit and persistent state.

## Execution ledger

| Phase | State | Evidence / exit condition |
| --- | --- | --- |
| 0. Repository and runtime baseline | COMPLETE FOR CURRENT DEVICE SMOKE | Expo SDK patch versions are aligned and both apps pass `expo install --check`; the aligned Client/Admin debug APKs completed seeded sign-in and opened the selected routes recorded in `QA_EVIDENCE.md` on Samsung SM-A165F. Accessibility and release acceptance remain open. |
| 1. NativeKit P0 integration and native warnings | PARTIALLY VERIFIED | Both apps consume alpha.8, SHA-256 `b0cbde0304efe43a5fb389548cda077755b41eb485d575a9844a51852a61e5b8`; package verification and packed Android smoke pass. Expo LogBox third-party CSS warnings and broader font/accessibility coverage remain open. |
| 2. Entry and onboarding/security | CODE_COMPLETE | Welcome/login, invite/consent/profile/progress, optional KYC, TOTP, one-time recovery bundle, Wallet PIN, summary, completion recovery, password reset and factor recovery render through NativeKit. Secure re-entry remains an explicit unavailable state. |
| 3. Shared shell and responsive navigation | CODE_COMPLETE | NativeKit shell, exact Client tab order, Client accent Grow and Admin primary Action featured destinations, workspace/notification/profile header and capability-aware Admin shell are implemented. Current-source Samsung Light/Dark screenshots cover the shared header and routes; tablet and accessibility acceptance remain open. |
| 4. Client Home, Finance, Grow, Community, Settings | CODE_COMPLETE | Current Client route source and API-backed tests use NativeKit. Alpha.8 Samsung screenshots cover Home, Finance, Grow, Community and Settings in Light/Dark. Deposit/Send/Withdraw open stepper sheets; Investments opens an unavailable state. No financial write was submitted. |
| 5. Admin workspace, hierarchy, Finance, approvals, compliance | CODE_COMPLETE presentation | Admin route compositions use NativeKit and preserve existing API calls. Alpha.8 Samsung screenshots cover Home, Finance, Grow Programs/Participation/Escrow, Community, Settings and Action menu in Light/Dark under the Athena Branch account. Other scopes remain test-covered; `/approvals` is explicitly unavailable. |
| 6. Legacy UI retirement | COMMITTED AND PUSHED | Zero app/runtime legacy visual imports/dependencies; `packages/ui-kit` and `packages/design-tokens` are removed. The cutover is in mobile commit `cebc9d4`. |
| 7. Production readiness | IN_PROGRESS | Readiness registers exist; P0 owners/provider/operations/security evidence remain open. |
| 8. Release rehearsal and decision | IN PROGRESS | SDK-patch Client/Admin debug APKs are installed; seeded authentication and selected product-route reads are verified with current JS served by Metro. Local all-ABI release-variant APKs built but not installed. Signing/distribution review, accessibility and stakeholder approval remain open. Default remains NO-GO. |

## Slice sequence

1. Record repository/device baseline and all Expo Router routes.
2. Give NativeKit one UVSE semantic theme and host-installed IBM Plex Sans, Inter and Fira Code fonts; verify these in both app bundles.
3. Replace Client/Admin Welcome presentation with NativeKit public `WelcomeScreen` and `Button`; preserve distinct Client invitation and Admin staff invitation destinations and Resume setup. Both aligned SDK-patch debug APKs reached Welcome. Entry-route theme review remains open.
4. Replace returning-login presentation with NativeKit fields, buttons, text and surfaces. Preserve the existing API challenge, TOTP, workspace selection, legal acceptance and session persistence flow. Seeded Client and Admin password/TOTP authentication completed on the aligned SDK-patch APKs with current JS served by Metro; no onboarding, PIN, recovery or legal mutation was submitted.
5. Migrate optional private KYC presentation to NativeKit while leaving the API/private-document behavior in mobile runtime; focused Client/Admin KYC journey tests pass.
6. Fresh arm64 debug builds were built and installed sequentially. An initial Admin attempt lost wireless ADB transport; a later session completed Admin login and selected-route checks. Screenshot hashes are recorded in the evidence manifest.
7. Migrate onboarding, account security, recovery, PIN and completion in route-sized slices. Invitation consent, registration, profile and step progress now use NativeKit; Client/Admin journeys verify current legal tuples are reviewed and sent. Manual factor recovery uses the same public primitives and retains proof, secret-clearing and no-session behavior. Remove each migrated route's legacy visual imports immediately.
8. Migrate the Client shell and product routes, then Admin capability-aware workspace and scoped operations; do not make unsupported financial actions appear active.
9. Remove UI-kit/design-token visual dependencies, package folders/assets/styles only after the import audit and route evidence are clear.
10. Run cross-repo checks and leave release NO-GO while any P0 legal, operations, provider, database, security, support or governance evidence is unresolved.

## Safety and scope rulings

- Ruling: the first slice is Welcome and returning Login in both apps — it is the smallest complete audience-sensitive entry path already backed by source tests; cost if wrong is a later reordering of UI work, without changing API behavior.
- Ruling: the README-documented reusable `uvse_e2e` database may support synthetic auth and scoped-read journeys only. The guarded pytest URL is unset and does not accept that E2E database; do not use it for persistence/security suites or migrations. Do not start Daraja/Resend activity or alter provider state without owner-approved sandbox scope; the cost if wrong is an unsupported mutation or false readiness evidence.
- Ruling: unsupported or unverified routes remain `IN_PROGRESS`, `BLOCKED` or `NOT_STARTED`, never `ACCEPTED` — visual source is not API/device/provider proof.

## Expo SDK 58 patch follow-up — 2026-11-17

Current catalog versions are Expo `58.0.26`, `expo-dev-client` `58.0.21` and
`expo-router` `58.0.32`; Client and Admin `expo install --check`, frozen
install, contracts, lint, typecheck, full tests and web exports pass. Latest
debug APK hashes and release build hashes are recorded in
`MIGRATION_STATUS.md` and `QA_EVIDENCE.md`. A warm Metro launch served Router
`58.0.31` and hit a `get NativeModules` stack overflow; after restarting with
`--clear`, Router `58.0.32` loaded and Admin Welcome rendered. This supports a
stale-cache/version-mismatch inference, not a confirmed root cause. Latest
aligned-binary verification now includes seeded Client/Admin authentication
and selected route reads using current JavaScript served by Metro. The route
set and screenshot hashes are recorded in `QA_EVIDENCE.md` and the shared
manifest. Expo LogBox third-party CSS warnings remain; TalkBack, dynamic type,
tablet/iOS, release install and production signing remain open. Production
remains **NO-GO**.

## Current implementation update — 2026-11-17

Alpha.6 is pinned and checksum-verified. The current mobile frozen install,
contracts, lint, typecheck, full tests and web exports pass. On the current
Expo SDK-patch debug APKs, with current JavaScript served by Metro, the seeded
Client and Admin accounts completed password/TOTP sign-in; Admin selected its
Foundation workspace. Client Home, Finance, Grow, Community and Settings and
Admin Workspace, Finance, Grow, Community and Settings were opened. API
requests after authentication were scoped reads. The Admin Foundation Grow
screen displays an explicit unsupported-scope state without calling the
Branch/CBO/Group-only release endpoints. No app finance/provider mutation was
submitted.

The local E2E setup script funded one synthetic test wallet during this run;
this is fixture-seed state, not an app-submitted payment or provider operation.
The README verifier remained separate from pytest, and
`UVSE_TEST_DATABASE_URL` stayed unset. The aligned-route screenshots show a
light visual surface while system night mode was enabled; read-only inspection
confirmed the saved app appearance preference is `light` in both apps. Dark
visual behavior on the aligned SDK-patch builds remains open. TalkBack, dynamic type, tablet/iOS, production signing and the P0
legal/operations/provider/security gates also remain open. The
NativeKit and legacy package removals are committed in `cebc9d4` and pushed.
Production remains **NO-GO**.

## HTML prototype parity planning baseline — 2026-11-17 (superseded below)

**State: IN_PROGRESS.** The user asked to align the actual Client and Admin
screens with `docs/implementation/uvse_mobile_complete_onboarding.html`, with
special attention to the shared top bar, Home, Finance, Community, Grow,
Settings and onboarding. The HTML file was committed and pushed as
`0d2b52d` on `codex/nativekit-full-cutover-2026-11-17` before this continuation.

The interactive prototype was captured at a 1600×1500 browser viewport, with
each 389×803 CSS-pixel `.device` preview saved independently. The capture set
covers both roles and light/dark themes, all listed navigation screens, the
Client Finance and Grow tabs, Admin People and Escrow tabs, all nine onboarding
states (including recovery-code preview), and the workspace, invitation,
finance, Grow and approval dialogs. The 139-image SHA-256 manifest is
`HTML_REFERENCE_CAPTURE_MANIFEST.csv`; ignored image evidence is under
`../../_local/evidence/screenshots/mobile/2026-11-17-html-reference/complete-screen-capture/`.
These are prototype captures, not app or device acceptance evidence. Prototype
figures, people and demo success states remain illustrative.

| Slice | Planned alignment | Guardrail / exit evidence |
| --- | --- | --- |
| Shared shell | Match the compact UVSE mark, role/workspace identity, workspace switch, notifications, profile action and Client five-tab order; retain capability-aware Admin destinations and tablet rail. | Real workspace/session values, public NativeKit exports, light/dark and device captures; no sample identity or tenant fallback presented as current account data. |
| Home and wallet card | Put the API-backed wallet/workspace summary, safe contextual shortcuts, inflow/outflow and recent activity in the prototype's visual hierarchy. | Values only from current authorized reads; unavailable, loading and empty states remain explicit. Home Deposit/Send/Withdraw navigate into Finance with the selected action sheet open. |
| Finance actions | Start Deposit, Send/Transfer, Withdraw and any supported Admin transfer from a NativeKit bottom-sheet stepper. | Opening is read-only; quotes, security proof, explicit final submission and pending/reconciliation are retained from existing FastAPI contracts. No provider request is sent until the final confirmation action. |
| Community, Grow, Settings | Recompose current API-backed membership, Grow and settings routes into the prototype's scan order and tabs. | Keep scope, capability and unavailable states. Investments is selectable for visual parity but remains an explicit unavailable state without a real contract. |
| Entry/onboarding | Align visual hierarchy and progress surfaces while preserving the distinct real Client/Admin invitation, consent, profile, KYC, TOTP, recovery, Wallet PIN and activation routes. | Do not implement the HTML's demo OTP, fake KYC upload, or demo success as an account flow; real route journeys and tests remain API-authoritative. |
| NativeKit visuals | Consume versioned public NativeKit icon, chart/gradient, pattern and motion components where compatible with the current Expo host. | Pin immutable local artifacts and hashes; do not import NativeKit private source. Honor semantic palette, reduced motion, contrast and native dependency boundaries. |

This was the queued implementation sequence on 2026-11-17. The latest source,
device evidence and remaining parity work are recorded below.

## Current HTML parity update — 2026-11-18

The interactive HTML preview has 139 individually captured and checksummed
states. Current-source Client screenshots now cover Home, Finance, Community,
Settings, Security Center and Programs/Goals/Rotations/Investments in both
themes except Security Center, which is captured in Light. Admin screenshots
cover Home, Finance, Community, Settings, Action menu and the Foundation Grow
unsupported-scope view in both themes. Device PNGs are ignored under
`../../../_local/evidence/screenshots/mobile/2026-11-17-device/`; their route,
theme, fixture and safety limits are documented in `QA_EVIDENCE.md`.

The compact header displays the NativeKit UVSE mark, current role and
workspace, workspace switch action, notification button and profile initials
derived from the full account name. Client Grow uses four equal-width vertical
icon tabs to keep the full labels visible on the Samsung. Finance actions open
read-only stepper sheets. Home wallet and activity, Finance, Grow, Community
and Admin views continue to use current authorized API data; illustrative HTML
names, balances, activity and success states were not copied into product
state. The selected Finance stepper screens were opened and canceled without
submitting.

Full mobile verification passed after this source change; the 2026-11-18
command results are recorded in `MIGRATION_STATUS.md` and `QA_EVIDENCE.md`.
HTML visual parity remains `IN_PROGRESS`:
on-device onboarding and recovery submissions, pixel-measured typography and
spacing, TalkBack/dynamic type, tablet/iOS, Admin Branch Grow on device, and
all independent P0 readiness evidence remain open. Production remains
**NO-GO**.

## Featured navigation and current-source follow-up — 2026-11-19

NativeKit alpha.8 adds a semantic featured-navigation tone. The shared Client
shell renders Grow as an accent circle in both themes and Admin retains its
primary Action destination. Current-source Samsung captures cover all five
Client destinations and Admin Home, Finance, Community, Settings, Action menu
and Grow Programs/Participation/Escrow in Light and Dark. All product routes
show the shared workspace, notification and profile header. The Admin capture
uses the seeded Athena Branch workspace. The 29 screenshot hashes and device,
APK and reference-manifest metadata are recorded in the ignored local
manifest linked by `QA_EVIDENCE.md`.

Client Deposit, Send and Withdraw step-one sheets were opened and canceled;
no financial/provider mutation was submitted. On-device onboarding, recovery,
TalkBack, dynamic type, tablet/iOS, production signing, remaining P0 evidence
and release acceptance remain open. The implementation and workspace checks
are recorded in the feature follow-up plan. Production remains **NO-GO**.
