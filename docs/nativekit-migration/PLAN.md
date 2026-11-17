# NativeKit Migration Execution Plan

**Updated:** 2026-11-17 (Africa/Nairobi)
**Baseline:** mobile `13f5741ff07b825a2f3134d14c5be16437abcdcc`; NativeKit `afe9a195ecc55c1672d93378fb5cc151092f7da1`; API `9bfffcc892a0ef18b9cded4d9f6b346ccbf5b0be`.

The master prompt at `docs/implementation/UVSE_NATIVEKIT_FULL_UI_AND_PRODUCTION_READINESS_CODEX_MASTER_PROMPT.md` is the product and release authority. NativeKit owns reusable visual primitives, themes, typography semantics and generic navigation. Mobile owns API transport, audience boundaries, screen orchestration and domain flows. FastAPI remains authoritative for identity, authorization, consent, money, ledger, audit and persistent state.

## Execution ledger

| Phase | State | Evidence / exit condition |
| --- | --- | --- |
| 0. Repository and runtime baseline | COMPLETE FOR CURRENT SMOKE | Expo SDK patch versions are aligned and both apps pass `expo install --check`; the latest Client/Admin debug APKs reach Welcome on Samsung SM-A165F. Earlier alpha.6 APKs provide selected dark product-route evidence; latest-binary route acceptance, accessibility and release acceptance remain open. |
| 1. NativeKit P0 integration and native warnings | PARTIALLY VERIFIED | Both apps consume alpha.6, SHA-256 `54f6ddd718d731bbdffc83e8a36d5e3452dc14170beacc4848e03e1d463c44a2`; packed smoke passes, and device app CSS/remount warnings are absent. Expo LogBox third-party CSS warnings and broader theme/font/a11y coverage remain open. |
| 2. Entry and onboarding/security | CODE_COMPLETE | Welcome/login, invite/consent/profile/progress, optional KYC, TOTP, recovery, Wallet PIN, summary, completion recovery and factor recovery render through NativeKit. Unsupported password-reset/re-entry routes use an explicit unavailable state. |
| 3. Shared shell and responsive navigation | CODE_COMPLETE | NativeKit shell, exact Client tab order, featured Grow destination and capability-aware Admin shell are implemented; device/theme/responsive acceptance remains open. |
| 4. Client Home, Finance, Grow, Community, Settings | CODE_COMPLETE | Current Client route source and existing API-backed tests use NativeKit; unavailable Investments remains disabled. Device and visual-state evidence remain open. |
| 5. Admin workspace, hierarchy, Finance, approvals, compliance | CODE_COMPLETE presentation | Admin route compositions use NativeKit and preserve existing API calls. `/approvals` is explicitly unavailable; this does not implement escrow workflows. Device evidence remains open. |
| 6. Legacy UI retirement | CODE_COMPLETE in working tree | Zero app/runtime legacy visual imports/dependencies; `packages/ui-kit` and `packages/design-tokens` are removed. The deletion is not committed. |
| 7. Production readiness | IN_PROGRESS | Readiness registers exist; P0 owners/provider/operations/security evidence remain open. |
| 8. Release rehearsal and decision | IN PROGRESS | SDK-patch Client/Admin debug APKs are installed and Welcome launch is verified; earlier alpha.6 APKs provide selected product-route smokes. Local all-ABI release-variant APKs built and evidence manifest updated. Signing/distribution review, latest-binary product routes and stakeholder approval remain open. Default remains NO-GO. |

## Slice sequence

1. Record repository/device baseline and all Expo Router routes.
2. Give NativeKit one UVSE semantic theme and host-installed IBM Plex Sans, Inter and Fira Code fonts; verify these in both app bundles.
3. Replace Client/Admin Welcome presentation with NativeKit public `WelcomeScreen` and `Button`; preserve distinct Client invitation and Admin staff invitation destinations and Resume setup. Latest Expo-patch binaries reach Welcome; selected signed-in route evidence belongs to the earlier alpha.6 APK set. Entry-route theme review remains open.
4. Replace returning-login presentation with NativeKit fields, buttons, text and surfaces. Preserve the existing API challenge, TOTP, workspace selection, legal acceptance and session persistence flow. Automated tests pass; seeded authentication was completed on the earlier alpha.6 APK set and has not been repeated on the latest SDK-patch binaries.
5. Migrate optional private KYC presentation to NativeKit while leaving the API/private-document behavior in mobile runtime; focused Client/Admin KYC journey tests pass.
6. Fresh arm64 debug builds were built and installed sequentially; Client Welcome/Login were exercised on SM-A165F. Admin install succeeded, but launch/logcat was blocked by lost wireless ADB transport. Screenshot hashes are recorded.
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
binary verification is Welcome launch only. Repeat seeded authentication and
selected product routes on both aligned binaries before calling current-source
device acceptance complete. Production remains **NO-GO**.

## Current implementation update — 2026-11-17

Alpha.6 is pinned and checksum-verified. The current mobile frozen install,
contracts, lint, typecheck, full tests and web exports pass. Fresh arm64 debug
Client/Admin APKs were installed on Samsung SM-A165F; Client Home/Finance and
Admin workspace/Finance/Community/Settings were opened against the seeded
synthetic API fixture. The Admin Foundation Grow screen now avoids endpoints
that only support Branch/CBO/Group scopes and displays an explicit unavailable
state. The README E2E verifier passed all eight accounts with read-only
scoped journeys. No finance/provider mutation was submitted.

Current device evidence is dark mode only. Light mode, TalkBack, dynamic type,
tablet/iOS, production signing and the P0 legal/operations/provider/security
gates remain open. The NativeKit and legacy package removals are in the working
tree, with no deletion commit created. Production remains **NO-GO**.
