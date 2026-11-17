# Directory Migration Map and Legacy Removal Register

Updated 2026-11-17. This is an execution register, not a claim of completed retirement. The source audit is repeated after each slice. The checked-in guard will reject legacy imports from completed entry routes and private NativeKit paths.

| Current area | Responsibility | Target | State | Removal condition |
| --- | --- | --- | --- | --- |
| `apps/client/app/*`, `apps/admin/app/*` | Expo route hosts and app wiring | Thin routes importing mobile-runtime screens and app-supplied identity only | IN_PROGRESS | Every real route mapped and deep-link tests pass. |
| `packages/mobile-runtime/src/*-screen.tsx` | Business workflow orchestration and screen presentation | Keep workflow/state orchestration; render NativeKit public primitives | IN_PROGRESS | Per-route API, test, theme and device evidence. |
| `packages/mobile-runtime/src/nativekit-provider.tsx` | Provider bridge | NativeKit provider with semantic UVSE theme, host font names and app-supplied `BrandIdentity` | IN_PROGRESS | All screens use it; competing design-token provider removed. |
| `packages/mobile-runtime/src/business-shell.tsx` | Shared Client/Admin dashboard composition | NativeKit adaptive shell, route navigation and app brand header | CODE COMPLETE | Home is migrated; migrate remaining dashboard routes to the same shell and verify responsive/device behavior. |
| `packages/ui-kit/src/foundation` | Legacy generic fields, buttons, patterns, screens, brand, notice | NativeKit components; brand assets supplied from app layer | ACTIVE LEGACY | No route/runtime import remains. |
| `packages/ui-kit/src/community`, `dashboard`, `settings` | Legacy product visual components | Domain composition in mobile-runtime using NativeKit primitives | ACTIVE LEGACY | Their consumers migrated, tested and deleted. |
| `packages/design-tokens` | Legacy app theme, fonts, NativeWind v4 tokens | NativeKit theme; app asset/font registration | ACTIVE LEGACY | No visual/theme import or stylesheet remains; audit assets first. |
| `apps/*/global.native.css` | Native styling | NativeKit-compatible NativeWind v5/Tailwind v4 host entry | ACTIVE LEGACY | CSS warning origin fixed and no old token CSS/import remains. |
| `apps/*/global.css` | Web styling | NativeKit web CSS + app-specific web reset as needed | ACTIVE LEGACY | Verify web build and reset behavior separately. |
| `packages/ui-kit/assets/*` | Client/Admin logo and launcher assets | Logos in owning app asset folders; app icons remain Expo-owned | ACTIVE LEGACY | All asset imports and app config references point to app ownership. |
| `@undugu/mobile-runtime` dependency manifests | Shared app business/runtime | No `@undugu/ui-kit`; no visual token runtime dependency | ACTIVE LEGACY | Every runtime file migrated, contract/type/lint/tests pass. |
| `apps/client/package.json`, `apps/admin/package.json` | App runtime dependencies | No `@undugu/ui-kit` or visual token package | ACTIVE LEGACY | No app route/style/config dependency remains. |

## Current legacy visual import inventory

Machine-generated source scan is the verification mechanism. Current output is `IMPORT_REMOVAL_REGISTER.md` (58 app routes, 2 shared app modules and 16 shared-runtime modules). Welcome, returning login, invitation/consent/profile/progress, KYC presentation, security setup, onboarding summary, completion recovery, manual factor recovery, Admin invitation management, Client/Admin Community and Home presentation, and route authorization/loading no longer import the legacy UI package directly. Three shared-runtime modules remain legacy visual consumers. The obsolete runtime `ui.tsx` re-export was removed after confirming there were no direct callers. The register lists each remaining `@undugu/ui-kit` and `@undugu/design-tokens` consumer, public NativeKit exports and package/CSS dependencies; regenerate it with `node scripts/nativekit-migration-inventory.mjs --write`.

| Legacy dependency / pattern | Consumer | Replacement / evidence | State |
| --- | --- | --- | --- |
| `@undugu/ui-kit` `MobileWelcome` | Client and Admin `/welcome` | `@undugu/mobile-runtime` entry component; NativeKit `WelcomeScreen` and `Button`; Client light screenshot and audience/destination tests | DEVICE_VERIFIED (Client light); Admin CODE_COMPLETE |
| `@undugu/ui-kit` login visuals | Client/Admin via shared returning-login workflow | NativeKit `TextField`, `PasswordField`, `OTPInput`, `Button`, `NKText`, `Card`/`Surface`; preserve existing auth API test | CODE_COMPLETE; Client form light-captured |
| `@undugu/ui-kit` optional KYC visuals | Client/Admin onboarding KYC | NativeKit `Surface`, `NKText`, `Button`, `InlineAlert`; KYC tests preserve API/private upload behavior | CODE_COMPLETE; device NOT_VERIFIED |
| `@undugu/ui-kit` security setup visuals | Client/Admin TOTP, recovery acknowledgement and Wallet PIN setup | NativeKit `Button`, `InlineAlert`, `CheckboxField`, `OTPInput`, `TextField`, `NKText`; existing session/API behavior retained | CODE_COMPLETE; 13 focused tests per app; device NOT_VERIFIED |
| `@undugu/ui-kit` invitation, consent, profile and progress visuals | Client/Admin invite, legal review, registration and onboarding steps | NativeKit forms, cards, progress, feedback, accordion, checkbox and brand; server validates current consent and profile revisions | CODE_COMPLETE; invitation consent journey 1 per app; onboarding step journey; device NOT_VERIFIED |
| `@undugu/ui-kit` onboarding summary / completion recovery visuals | Client/Admin exact summary confirmation and lost-response state | NativeKit cards, forms, feedback, brand and layout; API activation and recovery remain authoritative | CODE_COMPLETE; 3 completion journey tests per app; device NOT_VERIFIED |
| `@undugu/ui-kit` manual factor recovery visuals | Client/Admin photo-ID recovery and replacement authenticator | NativeKit `BrandHeader`, forms, OTP, cards, feedback and surfaces; server proof/review/session authority unchanged | CODE_COMPLETE; full journey 1 test per app; device NOT_VERIFIED |
| `@undugu/ui-kit` remaining generic form/screen/brand components | Account, security reentry and recovery routes | NativeKit inputs, layouts, feedback; host-owned product identity | IN_PROGRESS; per-file inventory remains |
| `@undugu/ui-kit` Home/Finance/Grow/settings widgets | Product routes | Shared NativeKit adaptive shell now hosts Client/Admin Home; migrate Finance, Grow and remaining settings screens | IN_PROGRESS |
| `@undugu/design-tokens` typography/theme/palette | Legacy screen styles and provider bridge | `@uvse/nativekit/theme` and app-installed font assets | NOT_STARTED |
| Ionicons font and direct icon imports | Legacy UI and login widgets | NativeKit icon primitive where public, or Expo app asset with registered font; runtime proof required | NOT_STARTED |

Do not delete the whole old package while any nonvisual business logic, logo asset or route consumer remains. Move app-owned logo/icon assets to app directories before deleting their current owner.
