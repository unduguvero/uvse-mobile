# Solo governance v5

This repository adopts the corrected v5 owner-operated governance kit. It does not enable GitHub server-side branch protection or require an external reviewer.

## Local verification

Run from a clean, committed checkout with the repository-pinned toolchain:

```sh
python3 scripts/solo_governance.py verify
```

The committed `.github/solo-governance.json` lists the exact argv commands. The receipt is local, owner-controlled evidence for that commit/tree and expires after 24 hours; it is not a signature or production acceptance.

## Required product CI

All entries below are observed GitHub Actions `pull_request` jobs. The policy binds a merge-ref requirement to the exact current test-merge commit and its ordered `[base, head]` parents, while associating the workflow run, job and check-run with the actual PR head SHA reported by GitHub. Missing, skipped, failed or stale checks block preflight.

| Target branch | Required workflow jobs |
| --- | --- |
| `develop` | `mobile quality tasks` — `.github/workflows/mobile-ci.yml`<br>`quality` — `.github/workflows/mobile-ci.yml` |
| `staging` | `mobile quality tasks` — `.github/workflows/mobile-ci.yml`<br>`quality` — `.github/workflows/mobile-ci.yml` |
| `main` | `mobile quality tasks` — `.github/workflows/mobile-ci.yml`<br>`quality` — `.github/workflows/mobile-ci.yml` |

Metadata-only checks are not treated as product evidence. Existing product workflows remain unchanged.

## Evidence notes

- The release-candidate Android debug matrix was skipped in all three observed PR runs; it is not required for this governance-only adoption.
- No Android project, device data, or APK evidence is changed.

## Bootstrap and review

The initial adoption PR cannot load this policy from its base because the base does not contain v5 yet. Use the existing successful product checks, inspect the exact source diff as the sole owner, and record the exact reviewed head. Do not claim a v5 remote preflight passed during bootstrap.

The remote preflight is read-only. After bootstrap, it still requires a fresh exact-head/base/check snapshot and explicit owner acknowledgement. It never merges or grants production acceptance.

## Hook and worktree status

The v5 installer is dry-run by default. At adoption inspection, `core.hooksPath` was unset and no common-directory `pre-push` hook was present. A common Git hook would affect all linked worktrees; it is intentionally not installed until every affected worktree can load the committed tool or a separately reviewed per-worktree integration is available. This avoids blocking pushes from preserved unique or older worktrees. Run `python3 scripts/install_solo_hooks.py` to inspect the plan; do not use `--install` in this bootstrap state.

The metadata workflow is retained only as an offline test fixture under `tests/fixtures/`; it is not installed as a hosted workflow, avoiding duplicate CI minutes. Local hooks and this policy remain bypassable owner safeguards, not server-enforced protection.
