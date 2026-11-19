# NativeKit Migration and Release Checklist

## NativeKit UI cutover — source status

- [ ] All real Client/Admin routes inventoried and deep-link parity verified.
- [x] One NativeKit provider per app; no competing palette/theme provider in source.
- [x] Both apps consume the same immutable package artifact with verified SHA: `@uvse/nativekit@0.2.0-alpha.8`, `b0cbde0304efe43a5fb389548cda077755b41eb485d575a9844a51852a61e5b8`.
- [ ] UVSE colors and typography semantics originate in NativeKit; host fonts are registered in native binaries.
- [x] Every current route uses NativeKit presentation or an explicit NativeKit unavailable state; existing FastAPI behavior remains host-owned. Unavailable workflows are not counted as feature-complete.
- [x] No app/runtime `@undugu/ui-kit` imports or dependencies remain; old package folder removed in the working tree.
- [x] No obsolete design-token provider, CSS entry or unowned brand/font asset remains; old package folder removed in the working tree.
- [x] Automated tests cover existing success, denied, error, interrupted/resume and audience/scope journeys; no backend policy was changed.
- [ ] Phone light mode, tablet where relevant, keyboard, safe-area, TalkBack and dynamic type evidence exists. Dark-mode smoke is recorded on Samsung SM-A165F.
- [x] Fresh Client/Admin arm64 debug builds were installed/launched and route screenshots/logcat captured; hashes and evidence boundaries are in the shared manifest.
- [x] Current Client/Admin local release-variant APKs built sequentially for `armeabi-v7a`, `arm64-v8a`, `x86` and `x86_64`.
- [ ] Production signing/distribution review and release-device installation are complete.

The latest featured-navigation device smoke used Samsung SM-A165F and development-client APK shells: Client SHA-256 `258749544afea405523ca108eb4207f8fa6fe604b6afb761286bd51a6dd2da67`; Admin SHA-256 `c8c80ed99f42631db02d82d2acd5ee19c5bb658ad658ebf0a5dc57c1aa575e99`. Alpha.8 JavaScript was served by Metro on ports 8081/8082 and is not embedded as a production bundle. Current-source Light/Dark captures cover Client Home, Finance, Grow, Community, Settings and Admin Home, Finance, Grow Programs/Participation/Escrow, Community, Settings and Action menu. The shared header is visible across routes; screenshot hashes are in the ignored local manifest described in `QA_EVIDENCE.md`. Client Deposit/Send/Withdraw initial sheets were canceled without submission. No financial/provider mutation was performed. The older all-ABI release-variant APKs were not installed or checked for production signing/distribution. TalkBack, dynamic type, tablet/iOS, production signing and P0 release gates remain open. A warm Metro cache previously produced a `get NativeModules` stack overflow; it did not recur after restarting Metro with `--clear`. Expo LogBox third-party CSS warnings remain. Production stays **NO-GO**.

## Production release — current decision NO-GO

- [ ] Named infrastructure, database/PITR/restore, secrets, ingress and incident owners with dates.
- [ ] Kenyan legal/custody/compliance, Finance policy, Support and independent security signoffs.
- [ ] Guarded PostgreSQL persistence/security/fault/replay/concurrency suite and migration drift evidence.
- [ ] Daraja STK/B2C/callback/reversal/reconciliation sandbox evidence.
- [ ] Resend sender/webhook/bounce handling and worker retry/dead-letter/alerting evidence.
- [ ] Audit action and notification recipient/channel policy complete and tested.
- [ ] Full role/scope/denial/revocation/stale-session/wrong-audience matrix passes.
- [ ] Release artifact, rollback, backup/restore and operational rehearsal evidence.
- [ ] Responsible stakeholders record GO; until every P0 gate is verified, retain NO-GO.
