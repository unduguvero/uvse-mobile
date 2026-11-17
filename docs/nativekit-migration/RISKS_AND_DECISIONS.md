# Risks and Decisions

| Item | State | Decision / evidence |
| --- | --- | --- |
| NativeKit and NativeWind are pre-release | OPEN | Both apps use immutable `@uvse/nativekit@0.2.0-alpha.6`, SHA-256 `54f6ddd718d731bbdffc83e8a36d5e3452dc14170beacc4848e03e1d463c44a2`. Local verification, packed Android export and selected device routes pass; prerelease compatibility is not production certification. |
| Legacy UI kit and design-token packages | RESOLVED IN WORKING TREE | Zero app/runtime imports and dependencies remain; both old package directories are removed. No deletion commit was created. |
| Native CSS dropped declarations | APP CSS FIXED; THIRD-PARTY WARNINGS REMAIN | Alpha.6 packed consumer and selected device runs show no app-native dropped declarations. Expo LogBox stylesheet warnings remain during Metro compile and are not filtered. |
| ClassName-variable remount warning | RESOLVED IN ALPHA.6 DEVICE SMOKE | NativeKit `TokenScope` now uses `will-change-variable`; the repeated device warning is absent. |
| Admin Ionicons / Expo Font runtime error | NOT REPRODUCED IN CAPTURED RUNS | Earlier alpha.6 Admin APK completed login and selected routes without the historical `AssetRegistry.getAssetByID` exception. The latest SDK-patch binary reached Welcome after a cold Metro restart, and final logs contain no matching exception; login/product routes have not been repeated on it. Exact glyph-family/fallback checks remain open. |
| Approved typography | PARTIALLY VERIFIED | IBM Plex Sans, Inter and Fira Code are host-registered; app text and icons render on device. Exact font-family, fallback and dynamic-type acceptance remain open. |
| Device coverage | PARTIAL — SAMSUNG SM-A165F | Earlier alpha.6 debug APKs rendered selected routes in system dark mode. Latest SDK-patch binaries reached Welcome only; their screenshots/logcat are recorded. Light product routes, TalkBack, tablet, iOS and release APK install remain open. |
| Expo SDK patch and Metro cache anomaly | OPEN FOLLOW-UP | Expo `58.0.26`, dev client `58.0.21` and Router `58.0.32` pass app version checks. Warm Metro first served Router `58.0.31` and produced a `get NativeModules` stack overflow; the failure did not recur after `--clear`. Stale cache/version mismatch is likely but unconfirmed; repeat auth/product routes on the aligned binaries. |
| Reusable E2E database and pytest DB guard | VERIFIED SEPARATELY | README verifier passed 8 seeded accounts for auth/session/inbox/scoped reads; Client/Admin on-device API reads succeeded. No finance/provider mutation ran; `UVSE_TEST_DATABASE_URL` stayed unset for pytest. |
| Unsupported product routes | OPEN | Password reset, secure re-entry, push approval and account deletion show an explicit unavailable state. Admin `/approvals` is also unavailable; no escrow capability is implied. |
| Provider sandbox and worker operations | BLOCKED_OWNER_INPUT | No Daraja, Resend, callback, worker or real-money operation was performed. Named owners and approved test scope are absent from the register. |
| Legal, finance operations, support and independent security | BLOCKED_OWNER_INPUT | P0 owners and evidence remain open. Production stays NO-GO. |

Rulings and their cost-if-wrong are recorded in `PLAN.md`. No production
deployment, provider mutation, secret rotation, merge or push was performed.
