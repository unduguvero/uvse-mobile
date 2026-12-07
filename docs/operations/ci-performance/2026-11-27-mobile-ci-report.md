# UVSE Mobile CI Performance Report

**Date:** 2026-11-27

**Feature branch:** `feat/p0-mobile-ci-performance-2026-11-27` (local only)

**Base:** `origin/develop` at `254e35f77f264059e4cd35665bd8cf732c6e2748`

## Changes

- Added explicit Admin-only, Client-only, shared-package, affected, and full
  verification commands. App-only selection expands through the declared Turbo
  package dependency graph. Root, shared, unknown, or missing change data fails
  closed to full verification; documentation-only changes defer app tasks.
- Declared Expo web export outputs and `EXPO_PUBLIC_API_URL` inputs in Turbo,
  with build dependency expansion and ignored app-local Metro transform caches.
- Added CI reuse for pnpm, Turbo, Metro, and Gradle caches. CI reports whether
  the Metro/Turbo cache key was restored. Cache hit rate remains unknown until a
  hosted run is permitted.
- Preserved dispatch-only candidate Android jobs. Ordinary pull requests and
  `develop` pushes do not start Android builds. Candidate builds use cached
  Gradle dependencies and do not call `expo prebuild --clean` or `gradle clean`.
- Added a stable `quality` aggregate that validates selected tasks and fails
  when a requested Android candidate job does not succeed. Permissions are
  read-only; obsolete pull-request jobs cancel; diagnostic artifacts expire
  after three days; actions are pinned to verified immutable SHAs.

## Local complete verification

Command: `fnm exec --using=24.22.3 -- corepack pnpm run ci:verify`

- Scope: full, selected because no changed-path input was supplied.
- Selector and migration policy checks: 33 passed, 0 failed.
- Workspace package tests: 564 passed across auth (64), API (86), mobile
  runtime (74), contracts (4), Client (174), and Admin (162). Config has no
  test files; the configured runner reports that package as successful with
  `--passWithNoTests`.
- Total observed assertions: 597 passed, 0 failed, 0 skipped.
- The first complete run finished in 143.38 seconds with 6/19 lint/typecheck,
  6/12 test, and 5/7 build tasks served by the local Turbo cache; peak resident
  memory was 3,669,860 KB and process CPU time was 884.30 seconds.
- After formatting the three final JavaScript files, the complete command was
  run again and passed in 46.06 seconds with the warm local cache: 15/19
  lint/typecheck, 10/12 test, and 5/7 build tasks were cached; peak resident
  memory was 714,368 KB and process CPU time was 108.49 seconds. Client and
  Admin Expo web exports both completed.
- The final files passed
  `pnpm dlx prettier@3.9.9 --check apps/admin/metro.config.js apps/client/metro.config.js scripts/tests/mobile-ci-selection.test.mjs`,
  `node --check` for both selector files, and `git diff --check`.
- Both complete runs used the local Turbo cache. These timings are workstation
  evidence, not hosted runner time or billing. No clean-cache comparison was
  made, and a hosted cache hit rate is not yet available.

## Hosted baseline and limits

The exact-develop audit at SHA `254e35f77f264059e4cd35665bd8cf732c6e2748`
found successful run
[45867688183](https://github.com/unduguvero/uvse-mobile/actions/runs/45867688183):
the `quality` job took 249 seconds, while the candidate Android job was
intentionally skipped. An earlier CI observation reported 117 seconds in the
pnpm build, 43 seconds in tests, and 37 seconds in type checking. Historical
run `45525859208` consumed about 94 total job-minutes across Android Client and
Admin builds; the Android jobs are now dispatch-only. Job elapsed time does not
establish billed runner-minutes.

No hosted workflow was triggered for this branch. No APK, emulator, device,
signing, or release acceptance was performed. Node and pnpm pins were retained
at Node.js 24.22.3 and pnpm 12.21.0. Prettier was invoked through pinned
`pnpm dlx prettier@3.9.9` because it is not a workspace executable.
