# NativeKit Migration Execution Plan

**Updated:** 2026-11-17 (Africa/Nairobi)
**Baseline:** mobile `13f5741ff07b825a2f3134d14c5be16437abcdcc`; NativeKit `afe9a195ecc55c1672d93378fb5cc151092f7da1`; API `9bfffcc892a0ef18b9cded4d9f6b346ccbf5b0be`.

The master prompt at `docs/implementation/UVSE_NATIVEKIT_FULL_UI_AND_PRODUCTION_READINESS_CODEX_MASTER_PROMPT.md` is the product and release authority. NativeKit owns reusable visual primitives, themes, typography semantics and generic navigation. Mobile owns API transport, audience boundaries, screen orchestration and domain flows. FastAPI remains authoritative for identity, authorization, consent, money, ledger, audit and persistent state.

## Execution ledger

| Phase | State | Evidence / exit condition |
| --- | --- | --- |
| 0. Repository and runtime baseline | IN_PROGRESS | Branches, current checks and fresh debug APK hashes are recorded; Admin runtime and the all-ABI release rehearsal remain open. |
| 1. NativeKit P0 integration and native warnings | IN_PROGRESS | `0.2.0-alpha.2` package SHA and Client Welcome/Login device evidence recorded; Admin fresh launch, historical font issue and CSS/remount warning remediation remain open. |
| 2. Entry and onboarding/security | IN_PROGRESS | Welcome, shared returning Login, invite/consent/profile/progress, optional KYC, TOTP, recovery, Wallet PIN, summary, completion recovery and manual lost-factor recovery use NativeKit. Reentry and standalone security/account routes remain. |
| 3. Shared shell and responsive navigation | NOT_STARTED | NativeKit shell, Client tab order and Admin capability-aware shell with route/theme evidence. |
| 4. Client Home, Finance, Grow, Community, Settings | NOT_STARTED | Per-route source, API contract, tests, light/dark and device evidence. |
| 5. Admin workspace, hierarchy, Finance, approvals, compliance | NOT_STARTED | Per-role and wrong-scope tests plus real API behavior and device evidence. |
| 6. Legacy UI retirement | NOT_STARTED | Zero app/runtime `@undugu/ui-kit` imports/dependencies and one audited theme/provider. |
| 7. Production readiness | IN_PROGRESS | Readiness registers exist; P0 owners/provider/operations/security evidence remain open. |
| 8. Release rehearsal and decision | NOT_STARTED | Fresh reproducible release evidence and signed GO; current default is NO-GO. |

## Slice sequence

1. Record repository/device baseline and all Expo Router routes.
2. Give NativeKit one UVSE semantic theme and host-installed IBM Plex Sans, Inter and Fira Code fonts; verify these in both app bundles.
3. Replace Client/Admin Welcome presentation with NativeKit public `WelcomeScreen` and `Button`; preserve distinct Client invitation and Admin staff invitation destinations and Resume setup. Client light mode is captured; Admin launch remains unverified.
4. Replace returning-login presentation with NativeKit fields, buttons, text and surfaces. Preserve the existing API challenge, TOTP, workspace selection, legal acceptance and session persistence flow. App tests pass; only Client form rendering was captured and no credentials were submitted.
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
