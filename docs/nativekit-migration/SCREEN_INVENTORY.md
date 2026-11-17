# Expo Route and Screen Inventory

Routes were enumerated from `apps/{client,admin}/app` on 2026-11-17. “Legacy” means the route is not yet verified as NativeKit-only; route names are retained. The `nativekit-probe` route is a development integration probe, not product UI.

| App | Route | Route role | Prototype coverage | Current migration state |
| --- | --- | --- | --- | --- |
| Client | `/` (`index.tsx`) | Entry/session router | Sign in / onboarding | CODE_COMPLETE |
| Client | `/welcome` | Welcome | Welcome | DEVICE_VERIFIED (light) |
| Client | `/login` | Returning login | Sign in | IN_PROGRESS |
| Client | `/join` | Join/invitation entry | Onboarding | CODE_COMPLETE; device NOT_VERIFIED |
| Client | `/invitation-code` | Invitation proof | Onboarding | CODE_COMPLETE; device NOT_VERIFIED |
| Client | `/onboarding` | Member onboarding | Full onboarding | CODE_COMPLETE; device NOT_VERIFIED |
| Client | `/onboarding-summary` | Onboarding summary | Full onboarding | CODE_COMPLETE; device NOT_VERIFIED |
| Client | `/resume-setup` | Resume setup | Full onboarding | CODE_COMPLETE; device NOT_VERIFIED |
| Client | `/password-reset` | Recovery | Security | NOT_STARTED |
| Client | `/account` | Profile/account | Settings | NOT_STARTED |
| Client | `/workspace-switcher` | Context switch | Not shown | NOT_STARTED |
| Client | `/member` | Member home | Home | CODE_COMPLETE; device NOT_VERIFIED |
| Client | `/finance` | Wallet and activity | Finance | NOT_STARTED |
| Client | `/grow` | Grow products | Grow | NOT_STARTED |
| Client | `/community` | People/community | Community, invitations | CODE_COMPLETE; device NOT_VERIFIED |
| Client | `/notifications` | Inbox | Notifications | NOT_STARTED |
| Client | `/settings` | Preferences | Settings | NOT_STARTED |
| Client | `/security` | Security overview | Security | NOT_STARTED |
| Client | `/security-setup` | TOTP setup | Full onboarding, Security | CODE_COMPLETE; device NOT_VERIFIED |
| Client | `/security-reentry` | Step-up/reentry | Not shown | NOT_STARTED |
| Client | `/factor-recovery` | Lost-factor recovery | Not shown | CODE_COMPLETE; device NOT_VERIFIED |
| Client | `/wallet-pin` | Wallet PIN setup/verification | Full onboarding, Security | IN_PROGRESS; PIN controls migrated, route shell pending |
| Client | `/kyc-setup` | Optional private KYC during onboarding | Not shown | CODE_COMPLETE; device NOT_VERIFIED |
| Client | `/push-approval` | Push/step-up approval | Not shown | NOT_STARTED |
| Client | `/account-deletion/cancel` | Deletion cancellation | Not shown | NOT_STARTED |
| Client | `/nativekit-probe` | Development-only integration probe | Not shown | PROBE ONLY |
| Admin | `/` (`index.tsx`) | Entry/session router | Sign in / onboarding | CODE_COMPLETE |
| Admin | `/welcome` | Staff welcome | Onboarding | CODE_COMPLETE; device NOT_VERIFIED |
| Admin | `/login` | Staff returning login | Sign in | IN_PROGRESS |
| Admin | `/join` | Staff invitation entry | Full onboarding | CODE_COMPLETE; device NOT_VERIFIED |
| Admin | `/invitation-code` | Staff invitation proof | Full onboarding | CODE_COMPLETE; device NOT_VERIFIED |
| Admin | `/staff-onboarding` | Staff onboarding | Full onboarding | CODE_COMPLETE; device NOT_VERIFIED |
| Admin | `/onboarding-summary` | Onboarding summary | Full onboarding | CODE_COMPLETE; device NOT_VERIFIED |
| Admin | `/resume-setup` | Resume setup | Full onboarding | CODE_COMPLETE; device NOT_VERIFIED |
| Admin | `/password-reset` | Recovery | Security | NOT_STARTED |
| Admin | `/account` | Profile/account | Settings | NOT_STARTED |
| Admin | `/workspace` | Staff workspace | Dashboard | CODE_COMPLETE; device NOT_VERIFIED |
| Admin | `/workspace-switcher` | Context switch | Not shown | NOT_STARTED |
| Admin | `/finance` | Organization finance | Organization Finance | NOT_STARTED |
| Admin | `/approvals` | Approvals and escrow | Escrow Approvals | NOT_STARTED |
| Admin | `/grow` | Grow operations | Grow | NOT_STARTED |
| Admin | `/community` | Organizations and people | People & Groups | CODE_COMPLETE; device NOT_VERIFIED |
| Admin | `/invite-member` | Member invitation | Invitations | CODE_COMPLETE; device NOT_VERIFIED |
| Admin | `/kyc-review` | Scoped KYC review | Not shown | NOT_STARTED |
| Admin | `/audit` | Audit search | Not shown | NOT_STARTED |
| Admin | `/notifications` | Inbox/operations | Notifications | NOT_STARTED |
| Admin | `/settings` | Preferences | Settings | NOT_STARTED |
| Admin | `/security` | Security overview | Security | NOT_STARTED |
| Admin | `/security-setup` | TOTP setup | Full onboarding, Security | CODE_COMPLETE; device NOT_VERIFIED |
| Admin | `/security-reentry` | Step-up/reentry | Not shown | NOT_STARTED |
| Admin | `/factor-recovery` | Lost-factor recovery | Not shown | CODE_COMPLETE; device NOT_VERIFIED |
| Admin | `/wallet-pin` | Wallet PIN | Not shown | IN_PROGRESS; PIN controls migrated, route shell pending |
| Admin | `/kyc-setup` | Optional private KYC during onboarding | Not shown | CODE_COMPLETE; device NOT_VERIFIED |
| Admin | `/push-approval` | Push/step-up approval | Not shown | NOT_STARTED |
| Admin | `/account-deletion/cancel` | Deletion cancellation | Not shown | NOT_STARTED |
| Admin | `/nativekit-probe` | Development-only integration probe | Not shown | PROBE ONLY |

`_layout.tsx` in each app is the route/provider host, not a product route. API access, authorization and server-owned workflow state remain in `@undugu/mobile-runtime` and FastAPI.
