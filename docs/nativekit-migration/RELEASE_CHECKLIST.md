# NativeKit Migration and Release Checklist

## NativeKit UI cutover — source status

- [ ] All real Client/Admin routes inventoried and deep-link parity verified.
- [x] One NativeKit provider per app; no competing palette/theme provider in source.
- [x] Both apps consume the same immutable package artifact with verified SHA: `@uvse/nativekit@0.2.0-alpha.6`, `54f6ddd718d731bbdffc83e8a36d5e3452dc14170beacc4848e03e1d463c44a2`.
- [ ] UVSE colors and typography semantics originate in NativeKit; host fonts are registered in native binaries.
- [x] Every current route uses NativeKit presentation or an explicit NativeKit unavailable state; existing FastAPI behavior remains host-owned. Unavailable workflows are not counted as feature-complete.
- [x] No app/runtime `@undugu/ui-kit` imports or dependencies remain; old package folder removed in the working tree.
- [x] No obsolete design-token provider, CSS entry or unowned brand/font asset remains; old package folder removed in the working tree.
- [x] Automated tests cover existing success, denied, error, interrupted/resume and audience/scope journeys; no backend policy was changed.
- [ ] Phone light mode, tablet where relevant, keyboard, safe-area, TalkBack and dynamic type evidence exists. Dark-mode smoke is recorded on Samsung SM-A165F.
- [x] Fresh Client/Admin arm64 debug builds were installed/launched and route screenshots/logcat captured; hashes and evidence boundaries are in the shared manifest.
- [x] Current Client/Admin local release-variant APKs built sequentially for `armeabi-v7a`, `arm64-v8a`, `x86` and `x86_64`.
- [ ] Production signing/distribution review and release-device installation are complete.

The latest installed SDK-patch debug APKs are Client SHA-256 `801d007623051e1a01a01a890e22d3e4bbb64885954089c97e5fee3ee19a72bd` and Admin SHA-256 `79b59329f7fdb0cfbbc9daff1956d2ae0eee165aff37bf56b4dc6924ab7fe10a`. Both completed seeded password/TOTP authentication on Samsung SM-A165F with current JavaScript served by Metro. Client Home, Finance, Grow, Community and Settings and Admin Workspace, Finance, Grow, Community and Settings were opened. Screenshots show a light visual surface while system night mode was enabled; read-only inspection confirmed both saved app appearance preferences are `light`. Observed post-auth API calls were scoped reads, and no app financial/provider mutation was submitted. Route screenshot hashes are in `QA_EVIDENCE.md` and the shared manifest. The latest local all-ABI release-variant APKs are Client SHA-256 `cbb8466f28ca8373fea77b3369fdbd6d32d4f86f74278de75eb2d0c785b7ebbf` and Admin SHA-256 `0d929034ebc9ae15acffa32aea30bd1ca7afb9a0d854b16cbd72d986da1a0131`; they were not installed or checked for production signing/distribution. Dark visual behavior on the aligned SDK-patch build, font-family measurement, TalkBack, tablet and iOS remain open. A warm Metro cache first produced a `get NativeModules` stack overflow; it did not recur after restarting Metro with `--clear`. Expo LogBox third-party CSS warnings remain. The cutover commit `cebc9d4` is pushed.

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
