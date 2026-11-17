# NativeKit Migration and Release Checklist

## NativeKit UI cutover

- [ ] All real Client/Admin routes inventoried and deep-link parity verified.
- [ ] One NativeKit provider per app; no competing palette/theme provider.
- [ ] Both apps consume the same immutable package artifact with verified SHA.
- [ ] UVSE colors and typography semantics originate in NativeKit; host fonts are registered in native binaries.
- [ ] Every route uses NativeKit visual primitives/compositions and retains FastAPI-backed behavior.
- [ ] No app/runtime `@undugu/ui-kit` imports or dependencies remain.
- [ ] No obsolete design-token visual provider, CSS entry or unowned font/icon asset remains.
- [ ] Tests cover success, denied, error, interrupted/resume, audience/scope and relevant concurrency.
- [ ] Phone light/dark, tablet where relevant, keyboard, safe-area, TalkBack and dynamic type evidence exists.
- [ ] Fresh Client/Admin Android builds, installs, launch/logcat and screenshots have APK hashes/manifests.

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
