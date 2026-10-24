# Undugu Vero Social Ecosystem Mobile

Independent pnpm/Turborepo workspace for the native Undugu Client and Admin
applications. Django remains the system of record and authorization authority.
The authenticated web application and the legacy mixed-role Expo app remain in
`unduguclient`.

## Workspace

```text
uvse-mobile/
├── apps/
│   ├── admin/              Expo Router Admin app
│   └── client/             Expo Router Client app
├── packages/
│   ├── api/                Typed backend API facade and transport
│   ├── auth/               Token/session primitives and native storage
│   ├── config/             Shared TypeScript, ESLint, and test config
│   ├── contracts/          Backend-exported OpenAPI and generated types
│   ├── design-tokens/      Semantic light/dark/system theme tokens
│   └── mobile-runtime/     Audience-bound Client/Admin session and flows
├── scripts/                OpenAPI generation and drift checks
└── .github/workflows/      Frozen-install, quality, and Android build gates
```

The Client app (`com.nanelabs.undugu.member`) is for a person's eligible
Member capabilities and personal account. The Admin app
(`com.nanelabs.undugu.admin`) is for assigned management workspaces. The
backend derives app audience and authorization from server-owned identity,
current assignment, and object scope; local navigation and selected workspace
are not authorization.

The `api`, `auth`, `contracts`, `design-tokens`, and `config` packages are
copied into this independent workspace because the mobile app dependency graph
must not resolve through `unduguclient`. Equivalent shared packages remain in
`unduguclient` for its web application and legacy mobile app. Backend OpenAPI
is the source of truth for both generated contract copies; never hand-edit
generated OpenAPI types.

## Mobile visual system

Client and Admin share a NativeWind v4 design system based on
`assets/designs/financial_web_app_design.html`. Semantic palette and typography
tokens are in `packages/design-tokens`; Cabinet Grotesk, Satoshi, and
JetBrains Mono assets are bundled from that package. The shared runtime
provides the same five-tab shell (Home, Finance, Community, Grow, Settings),
light/dark/system appearance, and explicit loading, empty, unavailable,
no-access, error, and coming-soon states.

This UI-first slice does not simulate backend capabilities. Finance and
community operations, transaction history, and mobile notifications that lack
an applicable mobile API are shown as unavailable and cannot submit operations.
Grow content and Help desk are marked coming soon. Admin workspace changes
that require server-bound step-up authorization remain disabled until that
backend operation exists. Do not treat the visual shell as production
financial functionality.

## Supported toolchain

- Node.js `24.16.0` (`.nvmrc`; package engine is Node 24.x)
- pnpm `11.18.0` (`packageManager` in `package.json`)
- Exact Expo, React Native, and supporting package versions in
  `pnpm-workspace.yaml` and `pnpm-lock.yaml`
- Java 17 and Android SDK for native Android builds

Use the pinned package manager and install from the lockfile:

```bash
corepack enable
pnpm install --frozen-lockfile
```

The current matrix is Expo SDK 58.0.17 and stable React Native 0.88.0;
`expo install --check` passes for both apps. The lockfile pins stable React
Native Metro/codegen packages where upstream tooling still references the
matching release-candidate versions. A native release is not approved by a
passing workspace build alone: the dependency audit still reports two high
transitive Expo CLI/Metro advisories (`node-forge` and `braces`) whose patched
versions were unavailable from the configured npm registry. Resolve those
advisories and complete native compilation, role, theme, accessibility,
seeded-runtime, and signing checks recorded in the backend implementation
documents before release.

## Development

Generate the app-local, ignored `.env.local` files from the shared local
credential sources before starting Expo:

```bash
python3 assets/credentials/generate_env.py
```

Run that command from the workspace root; its source and permissions policy is
documented in `../assets/credentials/README.md`.

```bash
pnpm --filter @undugu/client-mobile dev
pnpm --filter @undugu/admin-mobile dev
```

Set `EXPO_PUBLIC_API_URL` to the emulator-reachable HTTPS backend for release
builds. Development may use the existing emulator/loopback default. Do not put
provider secrets, credentials, or tokens in Expo public variables.

## Invitation and onboarding

Both apps use the same staged onboarding flow after email verification:

1. Complete and save the required profile fields.
2. Optionally select an avatar, National ID front/back, or passport image.
   Uploads go to the audience-specific onboarding API and are encrypted by the
   backend before Sanity storage; the apps receive only upload status.
3. Review the profile and asset statuses, read the current approved Terms and
   Privacy documents, and accept their exact versions and hashes.
4. Complete onboarding. Members wait for scoped membership approval; staff
   enter only their assigned Admin workspace.

Profile and KYC steps can be revisited before completion. Active legal
documents are read from the backend, not bundled in the app. If no approved,
effective Terms and Privacy versions are available, onboarding remains blocked.
The invitation-link and email-code acceptance paths also require the exact
current legal versions.

The end-to-end Maestro flows live in `e2e/maestro/`. They require an isolated
backend/database, private test email capture, active test legal documents, and
runtime-only invitation, OTP, and legal accessibility-label values. Never use
production identities or documents. See `e2e/README.md` for invocation
constraints.

## Verification

```bash
pnpm contracts:check
pnpm --filter @undugu/client-mobile exec expo install --check
pnpm --filter @undugu/admin-mobile exec expo install --check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

The CI workflow performs those checks and independently prebuilds and compiles
both Android debug applications. Local Android commands are:

```bash
pnpm android:client
pnpm android:admin
```

Debug Android builds are not release-signed artifacts. Production signing,
store submission, and release HTTPS configuration require the approved
external signing/deployment environment and are not checked into this
repository.

## Android IDE import after migration

The Admin and Client Android Gradle roots use distinct `uvse-mobile-*` names so
they do not collide with projects previously imported from `unduguclient`.
If VS Code or Eclipse reports a duplicate `*-android` project after moving the
workspace, remove the stale project from the IDE's Java/Gradle project view
(remove the workspace entry, not files), then reload the current app's
`android/` Gradle project. The IDE will regenerate its `.settings` metadata
during import. `.settings` is generated workspace state and must not be added
to the repository; Gradle project discovery does not require this IDE metadata.

## Backend contract refresh

From this repository, regenerate the generated TypeScript contract after the
backend OpenAPI export is refreshed:

```bash
pnpm contracts:generate
pnpm contracts:check
```

The backend owns the OpenAPI schema. Export the same backend revision to both
`uvse-mobile/packages/contracts/openapi.json` and
`unduguclient/packages/contracts/openapi.json` so the mobile apps and web app
remain aligned.
