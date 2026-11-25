<!-- BEGIN:turborepo-agent-rules -->

# This is NOT the Turborepo you know

Turborepo configuration, task behavior, and CLI commands can vary between installed versions and may differ from your training data. Resolve the `turbo` package from this file's directory or relevant workspace; in monorepos, it may not be visible from the repository root. For example, run `node -p "require.resolve('turbo/package.json')"` from a workspace that depends on `turbo`.

Read `docs/README.md` inside that installed package first, then read the relevant pages from its `docs/` directory before changing Turborepo configuration or commands. Heed deprecation notices. These bundled docs match the installed package version and are available without network access.

This block is written and re-added by `turbo` before repository-scoped commands when an AI agent is detected. In the Turborepo source repository, its template is defined in `crates/turborepo-cli/src/cli/agent_guidance.rs`. Removing the managed block while updates are enabled means a later qualifying invocation will add it again. Set `"agentGuidance": false` in the root `turbo.json` or `turbo.jsonc` to opt out; this does not remove an existing block. Keep the block committed with your work to avoid an uncommitted change on the next agent invocation.
<!-- END:turborepo-agent-rules -->

## NativeKit ownership and migration

- NativeKit owns reusable visual primitives, semantic colors/typography, layout compositions and generic accessibility behavior. Import only from versioned public `@uvse/nativekit` package exports; never import its repository `src/` or packed `lib/` paths.
- `uvse-mobile` owns API clients/contracts, audience checks, domain state, route orchestration and product decisions. NativeKit must not gain auth, tenant, finance, KYC, consent or audit policy.
- Mount one `MobileNativeKitProvider` at each Expo app root. App configuration owns registered native fonts and app branding. Preserve the established IBM Plex Sans, Inter and Fira Code families and weights; do not restore legacy token typography as a NativeKit override.
- Migrate a route in a covered slice: read its API and state transitions, add/update behavior tests, replace its visual imports, then record light/dark and device evidence in `docs/nativekit-migration/MIGRATION_STATUS.md`. A route with no direct UI import may still consume legacy visuals through `packages/mobile-runtime`; inspect shared callers before removing dependencies.
- Regenerate the route/import removal inventory with `node scripts/nativekit-migration-inventory.mjs --write`. App routes and shared runtime must have zero imports or dependencies on `@undugu/ui-kit` and `@undugu/design-tokens`; these retired packages must not be reintroduced. NativeKit owns reusable palette and typography tokens. Each app owns its IBM Plex Sans, Inter and Fira Code font registration, launcher assets and logo files.
- Do not suppress NativeWind, `react-native-css`, font-loader or accessibility warnings. Find the source and verify a clean app start. After changing native configuration, fonts or NativeKit runtime code, build and install a fresh Client and Admin APK sequentially; use the bounded runner and record APK hashes, device, route, theme and screenshot hashes. Never use `expo prebuild --clean` or delete native projects/caches as a generic fix.
- Treat the existing `uvse_e2e` database documented by `../uvse-api/scripts/e2e/README.md` as a preserved, read-only fixture. Do not run its login/refresh verifier or mutating auth/device journeys against the persistent volume because they can write sessions and audit history. Use a separately provisioned, guarded disposable database for mutating journeys. The fixture is synthetic, but do not run financial/provider mutations or weaken the API's disposable-database guard to use it for pytest.

## Workspace execution

- This checkout is part of `/home/mianni/Projects/unduguvero`; repositories remain independent. Use `gh-unduguvero` for authenticated GitHub CLI operations and verify the `unduguvero` account; remotes use `github-unduguvero` SSH.
- Pin mobile JavaScript commands to Node.js 24.22.3 and pnpm 12.21.0 with `fnm exec --using=24.22.3 -- corepack pnpm ...`. Keep the repository's Expo compatibility gates and do not change workstation-wide defaults.
- Never reset, reseed, migrate or run mutating test flows against reusable `uvse_e2e`; inspection must use read-only queries, and auth/device/persistence mutations belong only on a separately guarded disposable target.
- In workspace migration work, finish configuration, static, build and automated test checks before physical Android E2E. Use synthetic accounts and privacy-safe evidence; do not stage `_local`.
