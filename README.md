# Undugu Vero Mobile

The Client and Admin Expo apps use the independent **uvse-api FastAPI backend**.
The backend owns identity, sessions, invitations, legal records, persistence,
verification and authorization. No legacy service endpoints, authentication,
model tables or generated contracts are used at runtime.

This phase implements invitation signup, explicit legal acceptance, pending
account credential resume, email verification and setup sign-out. Profile,
KYC, MFA, Wallet PIN, member home, role/scope workspaces, notifications,
financial operations, account recovery and deletion remain unavailable. Their
existing route paths display an unavailable screen and cannot submit requests.
Verified email does not grant business access. Returning-user credentials plus
authenticator login arrive in a later phase; the entry action currently says
**Resume setup**.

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

The only persistent authority is an opaque, audience-bound **onboarding**
continuation in native SecureStore under `uvse.continuation.v1.<audience>` with
`WHEN_UNLOCKED_THIS_DEVICE_ONLY`. Its expiry comes from the API. Old credential
keys are deleted, never migrated; refresh tokens and JWT parsing are removed.
The web preview keeps authority in memory only. Expired or malformed values
are cleared. Setup state is read from the server after registration, resume
and native restoration. A network error cannot promote a session to business
access. API 401 clears local continuation authority. Offline removal from the
device is explicitly separate from server sign-out.

The email code is an email-ownership check, **not** authenticator TOTP. Code
expiry, resend delay and attempt allowance come from the API. Email success
stops at the pending profile/KYC/security boundary.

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
