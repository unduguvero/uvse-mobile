# Undugu Vero Mobile

The Client and Admin Expo apps use the independent **uvse-api FastAPI backend**.
The backend owns identity, sessions, invitations, legal records, persistence,
verification and authorization. No legacy service endpoints, authentication,
model tables or generated contracts are used at runtime.

Invitation signup/consent/verification, profile editing,
optional private KYC, real authenticator enrollment and recovery acknowledgement,
mandatory six-digit Wallet PIN, exact account summary confirmation, activation
and the initial authorized Client home/Admin workspace. Scoped first-admin
hierarchy creation and protected PIN change/reset use the independent API.
Finance now includes wallet summaries and statements, internal transfers,
withdrawal requests/approvals, payout reconciliation, and a Client M-Pesa STK
deposit flow. A wallet is credited only after a matching provider callback; no
deposit transaction has yet been completed on a physical device. Savings,
loans, investments and merry-go-round products belong on Grow. Password reset
and Admin-reviewed authenticator recovery are available through the API-backed
flows; account deletion remains unavailable. Returning password/TOTP login,
refresh, own-session management, security notifications and fresh-TOTP
workspace switching use the independent API.
Finance also includes Branch Admin transfers within the assigned Branch
subtree (recent Admin TOTP, no approval step) and contribution enrollment:
members accept an invitation or request to join, then Admins approve and assign
an amount. Members can pay in installments up to their assigned remainder.
Contribution notices target only active approved subscribers who still owe;
the API scheduler must be configured before deadline reminders are operational.
Unmigrated routes cannot submit legacy requests. **Resume setup** remains the
credentials entry for pending accounts; verified email alone grants no business access.

CBO Admins can request same-CBO transfers for members already placed in a
Group. The destination Group Leader reviews the request before membership
changes; the API blocks transfers with open contribution or MGR commitments
and rejects destinations outside the CBO. The Admin People screen collects the
destination in a BottomSheet, and pending Group Leader approvals show both
source and destination. Cross-CBO transfer and membership suspension/reactivation
are not available. Client internal wallet transfers require a fresh TOTP at
confirmation. Admin Finance state is scoped to the selected workspace, and Grow
supports scoped contribution closeout requests and decisions through the API's
ledger-backed release or refund workflow.

## Identity and recipient selection

The API assigns each completed profile one stable globally unique username made
from lowercase ASCII letters and digits only, and each wallet a cryptographically
generated globally unique account number.
Mobile displays the username in completed onboarding and Profile, and the
account number in wallet summaries. Client and Branch Admin Send flows search
by exact email, username or account number, show only API-eligible destination
wallets, and keep the selected wallet through review. The identifier is for
matching only; server-side authorization and quote validation remain
authoritative. See the [UVSE production acceptance](https://github.com/unduguvero/uvse/blob/main/docs/readiness/identity-wallet-identifiers-recipient-lookup-2026-11-20.md).

## Toolchain and checks

Use Node **24.22.3** from `.nvmrc` and pnpm **12.21.0** from `packageManager`. Select the repository pin in the current shell; this does not change the workstation default.

```sh
fnm use "$(cat .nvmrc)"
corepack enable
corepack pnpm install --frozen-lockfile
corepack pnpm contracts:check
corepack pnpm lint
corepack pnpm typecheck
corepack pnpm test
corepack pnpm build
```

The shared packages contain API transport, secure continuation storage,
API-owned generated contracts and runtime screens. NativeKit is the reusable
visual foundation used across the Client/Admin entry, onboarding, business and
administration routes. Both apps and the shared runtime pin the same immutable
`@uvse/nativekit@0.2.0-alpha.8` archive. Track per-route visual and device
evidence in `docs/nativekit-migration/MIGRATION_STATUS.md`; regenerate the
source import register with
`node scripts/nativekit-migration-inventory.mjs --write`. Authentication,
finance and organization policy stay in `uvse-mobile` and `uvse-api`.
Light/dark/system appearance preferences remain local.

Set `EXPO_PUBLIC_API_URL` to the API **origin**, without `/api` or another path.
HTTPS is required outside development. Android development defaults to
`http://10.0.2.2:8100`; other development platforms use
`http://127.0.0.1:8100`. Start the independent API on port 8100 (for example,
`uv run uvicorn uvse_api.main:app --reload --port 8100` from `uvse-api`), or
configure the actual origin explicitly. Public Expo variables must contain no secrets.

```sh
corepack pnpm --filter @undugu/client-mobile dev
corepack pnpm --filter @undugu/admin-mobile dev
```

Build one or both apps sequentially with the bounded runner. It defaults to
arm64 debug APKs, uses at most two Gradle workers, preserves caches, records
memory/swap and per-app logs, and copies APKs plus hashes into `_local/builds/`.

```sh
scripts/android-build-sequential.sh client
scripts/android-build-sequential.sh admin
scripts/android-build-sequential.sh all
ANDROID_SERIAL=<authorized-device-id> scripts/android-build-sequential.sh all --install
scripts/android-build-sequential.sh all --release-all-abis
```

`--install` only installs the new APK; it does not launch the app or count as
device QA. Launch from the development client after starting Metro and inspect
logcat/screenshots separately. Release-all-ABIs mode is a local build check; it
does not provide production signing or store readiness. Do not use `expo
prebuild --clean` as a generic recovery command. For the reusable seeded local
API fixtures and safe end-to-end setup, follow
[`uvse-api/scripts/e2e/README.md`](../uvse-api/scripts/e2e/README.md).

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
replaces the record with the complete issued business credential pair and minimal
selected-context kind/ID, and removes confirmation intent. The public session and
nested workspace session expose only the twelve safe authority fields, never
access/refresh credentials or activation receipts.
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
minutes with five-minute challenges. Returning password/TOTP login, guarded
refresh rotation, own-session listing/revocation, logout-all, lost-factor photo-ID
review and fresh-TOTP workspace switching are implemented in the current native
apps. Lost-factor review does not issue a business session; a person must finish
new factor enrollment and acknowledgement. See the backend [Phase 4 architecture](../uvse-api/docs/architecture/complete-onboarding.md)
for owner contracts, limits and long-lived key retention.

## Contract refresh

`packages/contracts/openapi.json` is exported from the current
`uvse_api.main.create_app()` OpenAPI schema;
`packages/contracts/src/generated/openapi.ts` is generated from that artifact.
The schema includes FastAPI-owned returning login and refresh credential pairs.
Native pair persistence, strict business projections, guarded storage epochs,
one-use rotation reservations, the returning-login screens and own-session
management screens are implemented for Client and Admin audiences. Existing
FastAPI access-only records remain finite and require fresh authentication when
they expire. The snapshot includes paged own sessions, own-session revocation
and explicit Client/Admin logout-all.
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
A JS/web export or unit test is not native device QA. Use `e2e/README.md` for
the guarded disposable-database constraints and prepared, incomplete device
procedure. The preserved reusable `uvse_e2e` volume is read-only; it is not the
target for login/refresh or mutating device verification. Store signing,
submission and deployment are outside this change.

## Dependency compatibility

Use the SDK 58 patch versions in `pnpm-workspace.yaml` with Node 24.22.3 and
pnpm 12.21.0. Both apps include the SDK-aligned Expo development client for
native development builds. Both audiences and the shared runtime use the same notification
catalog entry. React Native, its Jest preset and the existing prerelease Codegen/Metro
redirects are aligned to 0.88.1. Expo Babel and native module patches follow the
installed SDK's recommendations. Rebuild native binaries after these updates.

Dependency audits remain part of release review. The 2026-11-03 follow-up audit
reports **0 critical, 0 high, 2 moderate, 1 low**. Compatible node-forge, undici and
brace-expansion updates remove the earlier high findings; updated Expo tooling
removes its Zod dependency. No advisory ignores were added. Remaining findings:

- [glob cancellation](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4): Expo/test
  tooling still requires older majors; the published fix requires 14.0.2 or newer.
- [minimatch pattern amplification](https://github.com/advisories/GHSA-g3hv-75wg-m249):
  ESLint/test tooling requires older majors; the fix requires 11.0.1 or newer.
- [deepmerge prototype poisoning](https://github.com/advisories/GHSA-gcqx-w48m-w2h4):
  Jest uses 4.3.1. The audit names 4.3.2, which is not published in the registry at
  review time.

These are unresolved upstream compatibility limits, not exceptions to security
checks. Do not force new glob/minimatch APIs onto incompatible parents or infer
shipped-app exploitability from package audit alone. Recheck upstream adoption
and audit results before release.

## Verification boundaries

The identity and recipient-lookup branch passed the final workspace run: 466 tests
(124 Client, 113 Admin, 72 API client, 67 runtime, 64 auth, 4 contract, 22
NativeKit boundary), generated-contract drift checks, lint and TypeScript type
checking. API and migration evidence is recorded in the linked UVSE readiness
document and API finance runbook.

Component/transport tests cover both audiences, explicit recovery acknowledgement,
private binary upload, exact confirmation, durable intent restoration and late-response
fences. Client and Admin debug APKs installed on physical Samsung SM-A165F and passed
a limited UI smoke: Client light welcome/login; Admin dark login, invitation setup
step 1 and expanded pinned help footer. APK SHA-256: Client
`cd240869285611ea45071bf3491f2ccab92f01e3e5cf5dbfbdb633742ac4772b`; Admin
`fdb83629ad4658496c31dd0e3f1a48ba91cdda07564f888d4e412eacddccad42`. The captured
Admin screenshot is retained as an ignored local artifact under
`_local/evidence/screenshots/mobile/2026-11-20-wallet-identifiers-qa/`. This smoke
does not establish API-backed sign-in/MFA, completed onboarding/activation, device
recipient lookup or a transfer. Emulator launcher/restart compatibility warnings
and Expo/Gradle follow-up remain in the local evidence register; do not suppress them
to manufacture a pass.

The invitation proof is bound to its recipient email, so signup does not ask for a second email verification code. Client and Admin setup uses four separate screens: **Profile (1/4), KYC (2/4), Security (3/4), Summary (4/4)**. Each screen displays progress and a Back/Next row with directional icons. The help accordion stays in the fixed bottom footer; compact setup errors appear beneath the brand/progress header. Restoration and direct links use current server gates; optional KYC review never blocks Security or activation. Summary remains the only explicit activation action.

Every six-digit verification/authenticator code uses the segmented NativeKit `OTPInput`. Wallet PINs use masked `PasswordField` controls. Login keeps the entered email for password reset and hands it to authenticator recovery from the MFA step, so neither recovery flow asks for the email again. Recovery codes appear in an accordion and are issued once after authenticator setup; replacement is explicit, only offered if the original codes are no longer available, and invalidates the earlier bundle. Account profile edits and non-onboarding edit forms use BottomSheets with fixed actions; longer forms use explicit steps.
