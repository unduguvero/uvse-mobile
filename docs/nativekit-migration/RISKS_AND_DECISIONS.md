# Risks and Decisions

| Item | State | Decision / evidence |
| --- | --- | --- |
| NativeKit and NativeWind are pre-release | OPEN | Both apps use immutable `@uvse/nativekit@0.2.0-alpha.8`, SHA-256 `b0cbde0304efe43a5fb389548cda077755b41eb485d575a9844a51852a61e5b8`. Package verification, packed Android export and selected device routes pass; prerelease compatibility is not production certification. |
| Legacy UI kit and design-token packages | RESOLVED AND PUSHED | Zero app/runtime imports and dependencies remain; both old package directories are removed. Cutover commit `cebc9d4` is pushed. |
| Native CSS dropped declarations | APP CSS FIXED; THIRD-PARTY WARNINGS REMAIN | Alpha.8 packed consumer and selected device runs show no app-native dropped declarations. Expo LogBox stylesheet warnings remain during Metro compile and are not filtered. |
| ClassName-variable remount warning | RESOLVED IN ALPHA.6 DEVICE SMOKE | NativeKit `TokenScope` now uses `will-change-variable`; the repeated device warning is absent. |
| Admin Ionicons / Expo Font runtime error | NOT REPRODUCED IN CAPTURED RUNS | Earlier alpha.6 and latest SDK-patch Admin sessions completed seeded login and selected routes without the historical `AssetRegistry.getAssetByID` exception. The retained Admin process log has no matching fatal exception. Exact glyph-family/fallback checks remain open. |
| Approved typography | PARTIALLY VERIFIED | IBM Plex Sans, Inter and Fira Code are host-registered; app text and icons render on device. Exact font-family, fallback and dynamic-type acceptance remain open. |
| Device coverage | PARTIAL — SAMSUNG SM-A165F | Alpha.8 current-source Metro captures cover Client Home/Finance/Grow/Community/Settings and Admin Home/Finance/Community/Settings/Action/Grow Programs/Participation/Escrow in Light and Dark using development-client shells. Screenshot hashes and exact boundaries are in the ignored local manifest. On-device onboarding, TalkBack, dynamic type, tablet/iOS, production signing and release APK install remain open. |
| Expo SDK patch and Metro cache anomaly | OPEN FOLLOW-UP | Expo `58.0.26`, dev client `58.0.21` and Router `58.0.32` pass app version checks. Warm Metro first served Router `58.0.31` and produced a `get NativeModules` stack overflow; it did not recur after `--clear`. Stale cache/version mismatch is likely but unconfirmed; no fatal exception appeared in the retained Admin process log. |
| Reusable E2E database and pytest DB guard | VERIFIED SEPARATELY | README verifier passed 8 seeded accounts for auth/session/inbox/scoped reads. Device route calls were scoped reads; no app finance/provider mutation was submitted. The documented setup seed funded one synthetic wallet in this run. `UVSE_TEST_DATABASE_URL` stayed unset for pytest. |
| Unsupported product routes | OPEN | Secure re-entry, push approval and account deletion show an explicit unavailable state. Admin `/approvals` is also unavailable; no escrow capability is implied. Password reset and lost-authenticator recovery use API-backed login/MFA flows. |
| Provider sandbox and worker operations | BLOCKED_OWNER_INPUT | No Daraja, Resend, callback, worker or real-money operation was performed. Named owners and approved test scope are absent from the register. |
| Legal, finance operations, support and independent security | BLOCKED_OWNER_INPUT | P0 owners and evidence remain open. Production stays NO-GO. |

Rulings and their cost-if-wrong are recorded in `PLAN.md`. No production
deployment, provider mutation, financial transaction or secret rotation was
performed.
