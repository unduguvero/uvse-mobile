# Component and API Ownership Map

| Screen / concern | NativeKit visual ownership | Mobile ownership | API authority / contracts | Baseline evidence |
| --- | --- | --- | --- | --- |
| Client/Admin welcome | `WelcomeScreen`, `Button`, semantic theme, brand header | Audience copy and route callbacks | Invitation and login APIs | NativeKit-only presentation; Client light device capture and shared audience/destination tests. |
| Login credentials | `TextField`, `PasswordField`, `Button`, `NKText`, `Card` | Email/password state and command dispatch | `/api/v1/auth/login` | Shared Client/Admin auth and returning-login tests; Client light form capture, no credentials submitted. |
| Login TOTP | `OTPInput`, status/error feedback | Challenge lifecycle and proof token in memory | `/api/v1/auth/login/totp` | Existing challenge and storage invariant test. |
| Context selection | Choice/list/card primitives | Audience-safe workspace selection, cursor, legal acceptance | `/api/v1/auth/login/complete` and generated OpenAPI | Existing Client/Admin test verifies selected audience/scope and token storage. |
| Onboarding and consent | NativeKit forms, progress, surfaces and confirmation states | Step order, form values, resume and API calls | Generated OpenAPI registration/onboarding operations | Existing runtime integration journey tests. |
| Optional private KYC presentation | `Surface`, `NKText`, `Button`, `InlineAlert` | KYC reads, optional skip, private upload, revision handling and continuation | `/api/v1/onboarding/{audience}/kyc` and scoped upload/skip routes | Client and Admin KYC integration tests pass; screen not yet device-captured. |
| Security setup / recovery / PIN | `Button`, `InlineAlert`, `CheckboxField`, `OTPInput`, `TextField`, `NKText` | Session purpose, TOTP enrollment and proof, recovery handoff/acknowledgement, transient PIN state | FastAPI IAM, recovery, legal and wallet PIN contracts | Client and Admin security integration suites (13 each); security-setup visuals use only public NativeKit exports; device not verified. Other security/reentry routes remain to migrate. |
| Home/Finance/Grow | NativeKit cards, charts, tabs, navigation, status and dialogs | Query orchestration and capability-aware display | API wallet, ledger, Grow and notification contracts | No UI presentation acceptance at baseline. |
| Admin org/approval/KYC/audit | NativeKit tables/lists, forms, navigation and status | Selected scope, authorized query/actions, no local grants | FastAPI organization, finance, audit and KYC contracts | API audit and route tests remain the authority. |
| Notifications/settings | NativeKit inbox/preferences/appearance primitives | API calls and route state | FastAPI inbox, session and preference contracts | Screen-level migration not started. |

**No UI is an authorization boundary.** Hide/disable states are presentation only; every allow/deny/revoke/stale-scope decision must be enforced and tested by FastAPI.
