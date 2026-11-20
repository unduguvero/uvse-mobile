# Expo Route and Screen Inventory

Routes were enumerated from `apps/{client,admin}/app` on 2026-11-18 and checked against current alpha.8 device captures on 2026-11-19. `CODE_COMPLETE` describes source UI only and does not prove backend feature parity or full device acceptance. Rows marked as partial device smoke reflect only the current route/theme/state described; evidence is linked from `QA_EVIDENCE.md`. The `nativekit-probe` route is a development integration probe, not product UI.

## HTML prototype parity map — 2026-11-19

The user-requested interactive reference is
`../implementation/uvse_mobile_complete_onboarding.html`. Its captures are
catalogued in `HTML_REFERENCE_CAPTURE_MANIFEST.csv`; the PNGs themselves are
ignored local evidence in
`../../../_local/evidence/screenshots/mobile/2026-11-17-html-reference/complete-screen-capture/`.
The 139 screenshots cover the prototype's route and sub-tab states in Client
and Admin light/dark themes, plus onboarding and contextual dialogs. They do
not show the mobile app and do not certify route behavior. Current-source
Samsung captures are separately recorded under ignored `_local` evidence.
Alpha.8 route captures verify the shared Client header and accent Grow dock on
every main Client destination, and the Admin header plus primary Action
navigation on Home, Finance, Community, Settings and Admin Grow.

| Prototype surface | Client app route(s) | Admin app route(s) | Parity notes |
| --- | --- | --- | --- |
| Home / Dashboard | `/member` | `/workspace` | Use current workspace/session and finance API data. The reference's names, balances, dates, counts and activities are not product data. |
| Finance & wallet | `/finance` | `/finance` | Client Activity/Savings/Insights prototype tabs map to real activity and finance capabilities only where available. Admin wallet/approval features remain role and scope gated. |
| Community / People & groups | `/community` | `/community` | Preserve privacy-filtered directory and organization scope. Invitations stay on the existing invite routes. |
| Grow | `/grow` | `/grow` | Client Programs/Goals/Rotations/Investments and Admin Programs/Participation/Escrow are capability-aware. Client Investments is a selectable NativeKit view with an explicit unavailable state until a supported API contract exists. Foundation Admin keeps its unsupported-scope state; Branch/CBO/Group capabilities remain covered by route tests. |
| Invitations | `/community` and invitation join routes | `/invite-member` | Client invitation acceptance uses the real invitation-proof and onboarding flow; Admin invitation creation stays FastAPI-authoritative. |
| Escrow approvals | Not applicable | `/approvals` | Current route is an explicit unavailable state. The prototype is not evidence that an escrow endpoint or permission exists. |
| Notifications | `/notifications` | `/notifications` | Use the existing audience-scoped inbox contract. |
| Settings / profile | `/settings`, `/account`, `/workspace-switcher` | `/settings`, `/account`, `/workspace-switcher` | Header workspace/profile actions must route through current authenticated session boundaries. |
| Security | `/security`, `/wallet-pin`, `/factor-recovery` | `/security`, `/wallet-pin`, `/factor-recovery` | Existing proof, PIN, session and recovery gates remain unchanged. |
| Welcome / sign in / onboarding | `/welcome`, `/login`, `/join`, `/invitation-code`, `/onboarding`, `/kyc-setup`, `/security-setup`, `/wallet-pin`, `/onboarding-summary`, `/resume-setup` | `/welcome`, `/login`, `/join`, `/invitation-code`, `/staff-onboarding`, `/kyc-setup`, `/security-setup`, `/wallet-pin`, `/onboarding-summary`, `/resume-setup` | The HTML nine-state walkthrough is a visual map only. API state/order, legal consent, private KYC, real TOTP, recovery acknowledgement, Wallet PIN and activation remain authoritative. |

### Current-source visual coverage — 2026-11-19

| Surface | Samsung current-source capture | Notes |
| --- | --- | --- |
| Client Home, Finance, Grow, Community, Settings | Light and Dark | Current alpha.8 JavaScript; seeded Persephone/Ithaca account; shared workspace, notification and profile header. Grow uses the accent feature circle with readable selected label. |
| Client finance actions | Deposit, Send and Withdraw initial step in Light | Sheets were opened and canceled. No finance write or provider request was submitted. |
| Admin Home, Finance, Community, Settings, Action menu | Light and Dark | Current alpha.8 JavaScript; seeded Athena Branch account; shared header and primary Action destination. |
| Admin Grow | Programs, Participation and Escrow in Light and Dark | Athena Branch workspace. Other scope behavior remains represented by automated tests. |
| Onboarding and recovery | HTML reference states captured; app journeys automated-test covered | No current-source device onboarding, consent, KYC, recovery or Wallet PIN submission was made. |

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
| Client | `/password-reset` | Recovery | Security | CODE_COMPLETE; route returns to login where reset retains the entered email; device NOT_VERIFIED |
| Client | `/account` | Profile/account | Settings | CODE_COMPLETE; device NOT_VERIFIED |
| Client | `/workspace-switcher` | Context switch | Not shown | CODE_COMPLETE; device NOT_VERIFIED |
| Client | `/member` | Member home | Home | CODE_COMPLETE; PARTIAL alpha.8 Metro screenshots in Light and Dark with scoped synthetic reads and shared header |
| Client | `/finance` | Wallet and activity | Finance | CODE_COMPLETE; PARTIAL alpha.8 Metro screenshots in Light and Dark; Deposit/Send/Withdraw initial sheets opened and canceled |
| Client | `/grow` | Grow products | Grow | CODE_COMPLETE; PARTIAL alpha.8 Metro screenshots in Light and Dark; Goals selected; prior route evidence covers all four tabs; Investments unavailable state |
| Client | `/community` | People/community | Community, invitations | CODE_COMPLETE; PARTIAL alpha.8 Metro device screenshots in Light and Dark with scoped synthetic reads and shared header |
| Client | `/notifications` | Inbox | Notifications | CODE_COMPLETE; device NOT_VERIFIED |
| Client | `/settings` | Preferences | Settings | CODE_COMPLETE; PARTIAL alpha.8 Metro device screenshots in Light and Dark with shared header |
| Client | `/security` | Security overview | Security | CODE_COMPLETE; PARTIAL current-source Metro device screenshot in Light |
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
| Admin | `/password-reset` | Recovery | Security | CODE_COMPLETE; route returns to login where reset retains the entered email; device NOT_VERIFIED |
| Admin | `/account` | Profile/account | Settings | CODE_COMPLETE; device NOT_VERIFIED |
| Admin | `/workspace` | Staff workspace | Dashboard | CODE_COMPLETE; PARTIAL alpha.8 Metro device screenshots in Light and Dark with scoped reads and primary Action dock |
| Admin | `/workspace-switcher` | Context switch | Not shown | CODE_COMPLETE; device NOT_VERIFIED |
| Admin | `/finance` | Organization finance | Organization Finance | CODE_COMPLETE; PARTIAL alpha.8 Metro device screenshots in Light and Dark with scoped reads and shared header |
| Admin | `/approvals` | Approvals and escrow | Escrow Approvals | CODE_COMPLETE fallback; escrow workflow unavailable; device NOT_VERIFIED |
| Admin | `/grow` | Grow operations | Grow | CODE_COMPLETE; PARTIAL alpha.8 Metro screenshots in Light and Dark for Programs, Participation and Escrow using Athena Branch; other scope behavior remains test-covered |
| Admin | `/community` | Organizations and people | People & Groups | CODE_COMPLETE; PARTIAL alpha.8 Metro device screenshots in Light and Dark with scoped reads and shared header |
| Admin | `/invite-member` | Member invitation | Invitations | CODE_COMPLETE; device NOT_VERIFIED |
| Admin | `/kyc-review` | Scoped KYC review | Not shown | CODE_COMPLETE; device NOT_VERIFIED |
| Admin | `/audit` | Audit search | Not shown | CODE_COMPLETE; device NOT_VERIFIED |
| Admin | `/notifications` | Inbox/operations | Notifications | CODE_COMPLETE; device NOT_VERIFIED |
| Admin | `/settings` | Preferences | Settings | CODE_COMPLETE; PARTIAL alpha.8 Metro device screenshots in Light and Dark with shared header |
| Admin | `/security` | Security overview | Security | CODE_COMPLETE; device NOT_VERIFIED |
| Admin | `/security-setup` | TOTP setup | Full onboarding, Security | CODE_COMPLETE; device NOT_VERIFIED |
| Admin | `/security-reentry` | Step-up/reentry | Not shown | CODE_COMPLETE fallback; API/product workflow unavailable; device NOT_VERIFIED |
| Admin | `/factor-recovery` | Lost-factor recovery | Not shown | CODE_COMPLETE; device NOT_VERIFIED |
| Admin | `/wallet-pin` | Wallet PIN | Not shown | CODE_COMPLETE; device NOT_VERIFIED |
| Admin | `/kyc-setup` | Optional private KYC during onboarding | Not shown | CODE_COMPLETE; device NOT_VERIFIED |
| Admin | `/push-approval` | Push/step-up approval | Not shown | CODE_COMPLETE fallback; API/product workflow unavailable; device NOT_VERIFIED |
| Admin | `/account-deletion/cancel` | Deletion cancellation | Not shown | CODE_COMPLETE fallback; API/product workflow unavailable; device NOT_VERIFIED |
| Admin | `/nativekit-probe` | Development-only integration probe | Not shown | PROBE ONLY |

The routes `/security-reentry`, `/push-approval`, and `/account-deletion/cancel` currently show an explicit unavailable state. Admin `/approvals` also shows an unavailable state. Password reset is embedded in login and the legacy route returns there; lost-authenticator recovery begins from the MFA challenge. Earlier alpha.6 and SDK-patch checkpoints are retained below as historical evidence; the alpha.8 current-source route coverage is listed above. On-device onboarding, consent, KYC, security enrollment, recovery, Wallet PIN, accessibility, tablet/iOS, production signing and independent P0 acceptance remain open. No route has full release acceptance.

`_layout.tsx` in each app is the route/provider host, not a product route. API access, authorization and server-owned workflow state remain in `@undugu/mobile-runtime` and FastAPI.
