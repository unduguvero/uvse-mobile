# Undugu Vero Mobile

The Client and Admin Expo apps use the independent **uvse-api FastAPI backend**.
The backend owns identity, sessions, invitations, legal records, persistence,
verification and authorization. No legacy service endpoints, authentication,
model tables or generated contracts are used at runtime.

Phase 4 implements invitation signup/consent/verification, profile editing,
optional private KYC, real authenticator enrollment and recovery acknowledgement,
mandatory six-digit Wallet PIN, exact account summary confirmation, activation
and the initial authorized Client home/Admin workspace. Scoped first-admin
hierarchy creation and protected PIN change/reset use the independent API.
Financial operations, inboxes, general lost-factor/account recovery, deletion,
returning-user login/refresh and workspace switching remain unavailable.
Unmigrated routes cannot submit legacy requests. **Resume setup** remains the
credentials entry for pending accounts; verified email alone grants no business access.

## Toolchain and checks

Use Node **24.16.0** from `.nvmrc` and pnpm **11.18.0** from `packageManager`.

```sh
pnpm install --frozen-lockfile
pnpm contracts:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

The shared packages contain API transport, secure continuation storage,
API-owned generated contracts, runtime screens, design tokens and UI components.
The original branded welcome, typography, field controls and explicit legal
checkboxes are reused. Light/dark/system appearance preferences remain local.

Set `EXPO_PUBLIC_API_URL` to the API **origin**, without `/api` or another path.
HTTPS is required outside development. Android development defaults to
`http://10.0.2.2:8100`; other development platforms use
`http://127.0.0.1:8100`. Start the independent API on port 8100 (for example,
`uv run uvicorn uvse_api.main:app --reload --port 8100` from `uvse-api`), or
configure the actual origin explicitly. Public Expo variables must contain no secrets.

```sh
pnpm --filter @undugu/client-mobile dev
pnpm --filter @undugu/admin-mobile dev
```

## Invitation and session boundary

Invitations use a case-sensitive 43-character base64url proof. Paste the proof
or an audience-specific `undugu-client://invitation-code#proof=…` /
`undugu-admin://invitation-code#proof=…` link. Proofs are retained only in component memory
until signup; they are never normalized to uppercase, saved as account
credentials, or placed in route query parameters by the app.

Signup loads both current legal documents from FastAPI and submits the exact
IDs, document types, versions and hashes selected through separate checkboxes.
No welcome-page action constitutes consent. Registration includes an
idempotency key; retries of the same in-memory submission reuse that key.
A legal conflict reloads the current documents and clears acceptance.

Native SecureStore retains one canonical opaque, audience-bound session record at
`uvse.continuation.v1.<audience>` with `WHEN_UNLOCKED_THIS_DEVICE_ONLY`. The key is
retained so existing FastAPI setup sessions remain readable. Purpose is explicit:
restricted onboarding or business. Business restoration always reads current
`GET /api/v1/auth/session` authority; roles/capabilities are not persisted as grants.
Old legacy credential keys are deleted, never decoded or migrated. The web preview
keeps credentials in memory only. Offline removal is separate from server sign-out.

Before final confirmation, the same serialized SecureStore record retains only the
original setup bearer plus confirmation key/exact state version. An ambiguous
response or restart preserves this intent, including a subsequent 401, for the API's
bounded completion-recovery workflow. Recovery requires password plus a new TOTP;
its restricted challenge stays only in memory. Successful adoption atomically
replaces the record with the issued business bearer and removes confirmation intent.
Other malformed/unauthorized sessions are cleared. Delayed responses cannot restore
a cleared or switched account. No seed, recovery-code value, PIN, password, document
URI/name or private asset data is persisted in the credential record.

Authenticator and recovery material are explicit one-time views, cleared on
backgrounding/unmount. PIN fields use secure entry. Optional KYC accepts bounded
JPEG/PNG images; the picker cache copy is removed and native uploads use supported
raw ArrayBuffer request bodies rather than React Native's unsupported Blob buffer
constructor. The API validates/re-encodes/encrypts every image and owns private access.
KYC review status never gates activation or grants permissions.

Initial business sessions last 15 minutes; completion recovery lasts at most ten
minutes with five-minute challenges. General login/refresh/lost-factor recovery
remain later phases. This increment is not a complete production account-access
lifecycle. See the backend [Phase 4 architecture](../uvse-api/docs/architecture/complete-onboarding.md)
for owner contracts, limits and long-lived key retention.

## Contract refresh

`packages/contracts/openapi.json` is an export of `uvse_api.main.create_app()`
from API commit `f2fe52c`;
`packages/contracts/src/generated/openapi.ts` is generated from that artifact.
The generator includes every declared response status, including 401, 409,
422, 429 and 503. Never add a legacy DTO bridge or hand-edit generated types.
From the mobile repository, export the authoritative API and regenerate:

```sh
cd ../uvse-api
uv run python -c 'import json; from uvse_api.main import create_app; print(json.dumps(create_app().openapi(), indent=2))' > ../uvse-mobile/packages/contracts/openapi.json
cd ../uvse-mobile
pnpm contracts:generate
pnpm contracts:check
```

API schema publication to uvse-web is reserved for the web audience migration;
this phase does not wire the web application to native bearer sessions.

## Android verification

Java 17 and an operational Android SDK are required for native compilation.
CI independently prebuilds both apps and assembles debug APKs. A JS/web export
or unit test is not native device QA. See `e2e/README.md` for the Phase 3 manual
flow and test limitations. Store signing, submission and deployment are outside
this change.

## Current verification limits

Workspace lint, types, generated contracts, 62 tests and both web exports passed
for this phase. Both Android prebuilds passed; Client assembly was interrupted
before producing an APK, Admin assembly was not run, and no device journey was
executed.

The unchanged Expo/React Native pins fail the existing `expo install --check` CI
gate against current patch recommendations. A fresh `pnpm audit --json` on
2026-11-02 reports 11 high, 11 moderate and four low dependency advisories
(including Expo/tooling transitive packages). Reachability in shipped app code
has not been established by that package audit. Resolve and retest compatible
dependency updates in a dedicated change before release; do not suppress the
CI gate or treat a web export as native/security approval.

## Verification boundaries

Component/transport tests cover both audiences, explicit recovery acknowledgement,
private binary upload, exact confirmation, durable intent restoration and late-response
fences. They do not substitute for device journeys. Local Android x86_64 debug builds
passed for both apps; emulator journey verification was blocked by System UI/launcher
ANRs and an adb-invisible cold restart. No successful native journey or screenshot is
claimed. The local evidence register records exact checks and remaining Expo/Gradle
compatibility warnings; do not suppress compatibility gates to manufacture a pass.
