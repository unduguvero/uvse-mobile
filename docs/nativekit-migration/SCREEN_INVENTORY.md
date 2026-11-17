# Expo Route and Screen Inventory

Routes were enumerated from `apps/{client,admin}/app` on 2026-11-17. `CODE_COMPLETE` describes source UI only and does not prove backend feature parity or full device acceptance. Rows marked as partial device smoke reflect only the current route/theme/state described; evidence is linked from `QA_EVIDENCE.md`. The `nativekit-probe` route is a development integration probe, not product UI.

| App | Route | Route role | Prototype coverage | Current migration state |
| --- | --- | --- | --- | --- |
| Client | `/` (`index.tsx`) | Entry/session router | Sign in / onboarding | CODE_COMPLETE; device NOT_VERIFIED |
| Client | `/welcome` | Welcome | Welcome | CODE_COMPLETE; latest Expo patch debug binary rendered a light Welcome surface after cold Metro relaunch; app appearance preference not confirmed |
| Client | `/login` | Returning login | Sign in | CODE_COMPLETE; device NOT_VERIFIED |
| Client | `/join` | Join/invitation entry | Onboarding | CODE_COMPLETE; device NOT_VERIFIED |
| Client | `/invitation-code` | Invitation proof | Onboarding | CODE_COMPLETE; device NOT_VERIFIED |
| Client | `/onboarding` | Member onboarding | Full onboarding | CODE_COMPLETE; device NOT_VERIFIED |
| Client | `/onboarding-summary` | Onboarding summary | Full onboarding | CODE_COMPLETE; device NOT_VERIFIED |
| Client | `/resume-setup` | Resume setup | Full onboarding | CODE_COMPLETE; device NOT_VERIFIED |
| Client | `/password-reset` | Recovery | Security | CODE_COMPLETE fallback; API/product workflow unavailable; device NOT_VERIFIED |
| Client | `/account` | Profile/account | Settings | CODE_COMPLETE; device NOT_VERIFIED |
| Client | `/workspace-switcher` | Context switch | Not shown | CODE_COMPLETE; device NOT_VERIFIED |
| Client | `/member` | Member home | Home | CODE_COMPLETE; PARTIAL current-source device smoke in system dark mode with API-backed synthetic reads |
| Client | `/finance` | Wallet and activity | Finance | CODE_COMPLETE; PARTIAL current-source device smoke in system dark mode with API-backed scoped reads |
| Client | `/grow` | Grow products | Grow | CODE_COMPLETE; device NOT_VERIFIED |
| Client | `/community` | People/community | Community, invitations | CODE_COMPLETE; device NOT_VERIFIED |
| Client | `/notifications` | Inbox | Notifications | CODE_COMPLETE; device NOT_VERIFIED |
| Client | `/settings` | Preferences | Settings | CODE_COMPLETE; device NOT_VERIFIED |
| Client | `/security` | Security overview | Security | CODE_COMPLETE; device NOT_VERIFIED |
| Client | `/security-setup` | TOTP setup | Full onboarding, Security | CODE_COMPLETE; device NOT_VERIFIED |
| Client | `/security-reentry` | Step-up/reentry | Not shown | CODE_COMPLETE fallback; API/product workflow unavailable; device NOT_VERIFIED |
| Client | `/factor-recovery` | Lost-factor recovery | Not shown | CODE_COMPLETE; device NOT_VERIFIED |
| Client | `/wallet-pin` | Wallet PIN setup/verification | Full onboarding, Security | CODE_COMPLETE; device NOT_VERIFIED |
| Client | `/kyc-setup` | Optional private KYC during onboarding | Not shown | CODE_COMPLETE; device NOT_VERIFIED |
| Client | `/push-approval` | Push/step-up approval | Not shown | CODE_COMPLETE fallback; API/product workflow unavailable; device NOT_VERIFIED |
| Client | `/account-deletion/cancel` | Deletion cancellation | Not shown | CODE_COMPLETE fallback; API/product workflow unavailable; device NOT_VERIFIED |
| Client | `/nativekit-probe` | Development-only integration probe | Not shown | PROBE ONLY |
| Admin | `/` (`index.tsx`) | Entry/session router | Sign in / onboarding | CODE_COMPLETE; device NOT_VERIFIED |
| Admin | `/welcome` | Staff welcome | Onboarding | CODE_COMPLETE; latest Expo patch debug binary rendered a light Welcome surface after cold Metro cache clear; app appearance preference not confirmed |
| Admin | `/login` | Staff returning login | Sign in | CODE_COMPLETE; seeded password/TOTP/workspace flow completed on device in system dark mode; partial route smoke only |
| Admin | `/join` | Staff invitation entry | Full onboarding | CODE_COMPLETE; device NOT_VERIFIED |
| Admin | `/invitation-code` | Staff invitation proof | Full onboarding | CODE_COMPLETE; device NOT_VERIFIED |
| Admin | `/staff-onboarding` | Staff onboarding | Full onboarding | CODE_COMPLETE; device NOT_VERIFIED |
| Admin | `/onboarding-summary` | Onboarding summary | Full onboarding | CODE_COMPLETE; device NOT_VERIFIED |
| Admin | `/resume-setup` | Resume setup | Full onboarding | CODE_COMPLETE; device NOT_VERIFIED |
| Admin | `/password-reset` | Recovery | Security | CODE_COMPLETE fallback; API/product workflow unavailable; device NOT_VERIFIED |
| Admin | `/account` | Profile/account | Settings | CODE_COMPLETE; device NOT_VERIFIED |
| Admin | `/workspace` | Staff workspace | Dashboard | CODE_COMPLETE; PARTIAL current-source device smoke in system dark mode with scoped reads |
| Admin | `/workspace-switcher` | Context switch | Not shown | CODE_COMPLETE; device NOT_VERIFIED |
| Admin | `/finance` | Organization finance | Organization Finance | CODE_COMPLETE; PARTIAL current-source device smoke in system dark mode with scoped reads |
| Admin | `/approvals` | Approvals and escrow | Escrow Approvals | CODE_COMPLETE fallback; escrow workflow unavailable; device NOT_VERIFIED |
| Admin | `/grow` | Grow operations | Grow | CODE_COMPLETE; PARTIAL device smoke for Foundation unsupported-scope state in system dark mode; Branch/CBO/Group runtime not verified |
| Admin | `/community` | Organizations and people | People & Groups | CODE_COMPLETE; PARTIAL current-source device smoke in system dark mode with scoped reads |
| Admin | `/invite-member` | Member invitation | Invitations | CODE_COMPLETE; device NOT_VERIFIED |
| Admin | `/kyc-review` | Scoped KYC review | Not shown | CODE_COMPLETE; device NOT_VERIFIED |
| Admin | `/audit` | Audit search | Not shown | CODE_COMPLETE; device NOT_VERIFIED |
| Admin | `/notifications` | Inbox/operations | Notifications | CODE_COMPLETE; device NOT_VERIFIED |
| Admin | `/settings` | Preferences | Settings | CODE_COMPLETE; PARTIAL current-source device smoke in system dark mode |
| Admin | `/security` | Security overview | Security | CODE_COMPLETE; device NOT_VERIFIED |
| Admin | `/security-setup` | TOTP setup | Full onboarding, Security | CODE_COMPLETE; device NOT_VERIFIED |
| Admin | `/security-reentry` | Step-up/reentry | Not shown | CODE_COMPLETE fallback; API/product workflow unavailable; device NOT_VERIFIED |
| Admin | `/factor-recovery` | Lost-factor recovery | Not shown | CODE_COMPLETE; device NOT_VERIFIED |
| Admin | `/wallet-pin` | Wallet PIN | Not shown | CODE_COMPLETE; device NOT_VERIFIED |
| Admin | `/kyc-setup` | Optional private KYC during onboarding | Not shown | CODE_COMPLETE; device NOT_VERIFIED |
| Admin | `/push-approval` | Push/step-up approval | Not shown | CODE_COMPLETE fallback; API/product workflow unavailable; device NOT_VERIFIED |
| Admin | `/account-deletion/cancel` | Deletion cancellation | Not shown | CODE_COMPLETE fallback; API/product workflow unavailable; device NOT_VERIFIED |
| Admin | `/nativekit-probe` | Development-only integration probe | Not shown | PROBE ONLY |

The routes `/password-reset`, `/security-reentry`, `/push-approval`, and `/account-deletion/cancel` currently show an explicit unavailable state. Admin `/approvals` also shows an unavailable state. These are NativeKit presentations, not implemented product workflows. Earlier alpha.6 debug APKs with current Metro JavaScript covered Client `/member` and `/finance`, plus Admin `/workspace`, `/finance`, `/community`, `/settings` and the Foundation `/grow` unsupported-scope state in dark mode. Latest Expo patch debug APKs reached Client and Admin `/welcome` after a cold Metro start; full route checks on these updated binaries remain open. No route has full release acceptance.

`_layout.tsx` in each app is the route/provider host, not a product route. API access, authorization and server-owned workflow state remain in `@undugu/mobile-runtime` and FastAPI.
