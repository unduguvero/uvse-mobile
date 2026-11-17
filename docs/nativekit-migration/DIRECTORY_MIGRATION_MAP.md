# Directory Migration Map and Legacy Removal Register

**Updated:** 2026-11-17. This current map supersedes the earlier slice-time
`ACTIVE LEGACY` entries retained in the repository history.

| Path / import removed | Consumer | Replacement / test evidence | State | Deletion commit |
| --- | --- | --- | --- | --- |
| `packages/ui-kit/**` / `@undugu/ui-kit` | Client, Admin and `@undugu/mobile-runtime` visual consumers | Public NativeKit primitives/compositions and domain composition in `mobile-runtime`; boundary scan, Client/Admin route tests, full test/typecheck/build | REMOVED in working tree | NOT_COMMITTED |
| `packages/design-tokens/**` / `@undugu/design-tokens` | App/runtime palette, typography, NativeWind v4 CSS and font consumers | NativeKit semantic palette/theme; app-owned IBM Plex Sans, Inter and Fira Code assets; boundary tests and both web exports | REMOVED in working tree | NOT_COMMITTED |
| `apps/client/package.json`, `apps/admin/package.json`, `packages/mobile-runtime/package.json` legacy UI/token dependencies | Both apps and shared runtime | All three consume the same immutable `@uvse/nativekit@0.2.0-alpha.6` archive; lockfile and `scripts/tests/nativekit-entry-boundary.test.mjs` | REMOVED | NOT_COMMITTED |
| `packages/mobile-runtime/src/fonts.ts` and old font imports in app roots/config | Shared runtime and both app binaries | Font registration is app-owned; NativeKit theme maps semantic font roles | REMOVED; current source builds | NOT_COMMITTED |
| `apps/*/global.native.css` old token CSS imports | Android/iOS app entrypoints | Tailwind v4 theme/utilities, NativeWind v5 and NativeKit shared/native stylesheets; packed Android smoke and web builds | MIGRATED; alpha.6 packed and current device checks show no app-native dropped CSS declarations; Expo LogBox third-party warnings remain | NOT_COMMITTED |
| `apps/*/global.css` old token CSS imports | Web app entrypoints | Tailwind v4 web preflight/utilities plus NativeKit stylesheet | MIGRATED; Client/Admin web exports pass | NOT_COMMITTED |
| `packages/ui-kit/assets/**` and launcher assets duplicated there | Client/Admin app identity | App-owned Client/Admin brand assets and Expo-owned launcher assets | REMOVED after asset references moved | NOT_COMMITTED |
| NativeKit private-source imports | All app/runtime code | Only public `@uvse/nativekit` component/provider/theme subpaths; generated boundary scan and NativeKit package verification | ZERO FOUND | N/A |

## Current generated source inventory

`node scripts/nativekit-migration-inventory.mjs --write` scans 58 Expo routes,
2 app modules and 16 shared-runtime modules. It reports zero legacy visual
imports and no `@undugu/ui-kit` or `@undugu/design-tokens` package dependency.
The route hosts remain thin; NativeKit presentation is composed in
`mobile-runtime`. The generated `IMPORT_REMOVAL_REGISTER.md` also lists the
public NativeKit exports used by each route and shared module.

The source and package cleanup is complete in this working tree. The required
deletion commit field remains `NOT_COMMITTED` because no commit was created;
the generated register must not invent a commit identifier. App/runtime UI
parity is `CODE_COMPLETE`, while light mode, web accessibility, release
signing and broader font/CSS acceptance remain open.

## Evidence

- Frozen install, contracts, lint, typecheck, tests and web exports pass on this
  current source. The full test run reports 21 boundary checks, 111 Client
  tests, 102 Admin tests and 67 runtime tests.
- `uvse-nativekit` `corepack pnpm verify`, artifact checksums and packed Android
  consumer export pass for alpha.6. SHA-256:
  `54f6ddd718d731bbdffc83e8a36d5e3452dc14170beacc4848e03e1d463c44a2`.
- Fresh Client/Admin arm64 debug APKs were installed and exercised on SM-A165F.
  Client SHA-256: `1ba815282b4f1d474a362d18ab8c448b0bb3187d69982331675a2175922e35e2`;
  Admin SHA-256: `84d9007570dd64e517dbb4f0e2b00a977869d5f378fe39bf516a6ed302fbb26c`.
- The local `uvse_e2e` auth/scoped-read verifier passed for its 8 synthetic
  accounts. The guarded pytest database URL remained unset; the E2E database
  was not used for pytest or finance/provider actions.
