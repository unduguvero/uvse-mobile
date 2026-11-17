# Risks and Decisions

| Item | State | Decision / consequence |
| --- | --- | --- |
| NativeKit is pre-release and uses NativeWind/`react-native-css` release candidates | OPEN | A locally passing package is not a production compatibility certification. |
| Old UI kit and design-token packages still serve many routes | OPEN | Migrate route-by-route and remove each slice's imports; no permanent adapter. |
| Admin Ionicons/Expo Font runtime error and native CSS warnings | OPEN | Fresh Client install renders Welcome/Login but still shows dropped CSS and remount warnings. Admin APK was installed; wireless ADB disappeared before launch, so the historical Admin asset-registry error remains unverified. |
| IBM Plex Sans, Inter, Fira Code are required | OPEN | NativeKit owns semantic font slots; app binary registers fonts. |
| Only one Samsung phone is currently available | OPEN | Tablet, iOS, orientation and accessibility remain unverified. |
| No Makefile exists | RESOLVED | Add the required safe sequential Android runner; do not invent `make` targets. |
| API pytest DB guard is unset; reusable E2E fixture exists | PARTIAL | `scripts/e2e/README.md` documents synthetic users/organizations; its verifier passed auth/scoped-read checks. Keep it separate from guarded pytest persistence tests and migrations. |
| Static change graph reports high migration risk | OPEN | Mobile graph review scored the working diff 0.88 with 13 test gaps and 25 affected flows. Source review confirmed Client/Admin welcome assertions and both KYC integration suites, but root font/loading layouts still lack dedicated component tests; Admin remains unverified on device. Treat the graph as review guidance, not a substitute for those source/test results. |
| Daraja/Resend/worker operations need owner-approved sandbox configuration | BLOCKED | No external provider or real-money operation in this local task. |
| P0 legal, compliance, hosting, support and security approvals lack evidence | BLOCKED | Keep release NO-GO and track owner/date in API readiness register. |

Rulings and their cost-if-wrong are recorded in `PLAN.md`; update that ledger if implementation scope changes.
