# Native Font and CSS Runtime Root-Cause Investigation

**State:** APP CSS AND REMOUNT CAUSES RESOLVED FOR ALPHA.6 DEVICE SMOKE; THIRD-PARTY CSS WARNINGS AND BROADER DEVICE/FONT ACCEPTANCE REMAIN OPEN.

The latest alpha.6 run on 2026-11-17 installed and launched both apps on Samsung SM-A165F using the current JavaScript from Metro. App-owned dropped CSS declarations and className-variable remount warnings were not observed, and the historical Admin `Ionicons` / Expo Font `AssetRegistry.getAssetByID` crash did not recur in the exercised routes. Expo LogBox still emits third-party CSS warnings during Metro compilation. This does not establish exact font-family metrics or broad device/accessibility acceptance. The current all-ABI release-variant APKs were built afterward, but were not installed or production-signing reviewed.

The observations below preserve earlier diagnostic checkpoints; later alpha.6 findings supersede their current-source status.

## Historical source conditions before the full cutover

- Client and Admin Expo config registers IBM Plex Sans, Inter and Fira Code static weights plus Ionicons, while legacy UI consumers still require Cabinet Grotesk, Satoshi and JetBrains Mono assets.
- NativeKit provider now owns native typography defaults; web family aliases remain app/runtime configuration. Client welcome/login rendered after a fresh native install. Admin native glyph acceptance has not been observed.
- Native CSS imports `@undugu/design-tokens/src/nativewind.css`, NativeKit `styles.css`, NativeWind theme/utilities and source globs; web CSS is separate.
- NativeKit uses NativeWind v5 and `react-native-css` RC versions, so target compatibility must be verified with actual Metro logs.

## Historical reproduction plan

1. Build each app sequentially with `scripts/android-build-sequential.sh`, install on Samsung SM-A165F and launch the app.
2. Capture startup logcat, app process errors and screen evidence; record APK SHA-256 and exact route/theme.
3. Exercise Welcome, Login, NativeKit probe, theme/system switching and core controls. Re-run after the font/theme/CSS fix.
4. Identify the exact file/declaration or font registry lookup responsible. Fix the host registration or upstream stylesheet/config at its owner; do not silence warning output.

No root cause is claimed until the reproduction and corrected fresh-binary evidence are recorded in `QA_EVIDENCE.md`.

## 2026-11-17 pre-alpha.6 Metro observations

Client Metro listed dropped declarations for `cursor`, `font-variant-numeric`, `grid-column`, `grid-template-columns`, `list-style-type`, `outline`, `text-underline-offset` and `white-space`; dropped values included `display: block/grid/inline/table`, `outline-style: none` and `text-align: start`. Metro also emitted additional dropped declarations from Expo LogBox CSS. The public NativeKit UI routes rendered despite these warnings, but the warnings were not suppressed and do not count as fixed.

The source inventory includes NativeKit's optional platform-specific primitive classes as well as the still-active legacy UI-kit and runtime sources. That makes the warning output alone insufficient to identify a single producer. Next source investigation must isolate the emitted selectors against the platform source globs and the `react-native-css` parser. The className-variable warning likewise has not been tied to a specific component or changing variable. Keep both findings open until the responsible declaration and remount source are fixed and rechecked in fresh Client and Admin binaries.

## 2026-11-17 alpha.3 package checkpoint

The old `@undugu/design-tokens` stylesheet/import, `@undugu/ui-kit` package and
their competing font registrations have since been removed from the mobile
working tree. Both app-native entrypoints now import Tailwind theme/utilities,
NativeWind theme and the packed NativeKit stylesheet. Client and Admin web
exports pass.

The immutable NativeKit alpha.3 packed Android consumer export reproduced the
warning as `global.native.css - 17 declarations dropped, no React Native
equivalent`. The packed NativeKit `styles.css` explicitly scans package `src`
and `lib` sources; those sources include web-only display/grid, cursor,
outline, list and text utilities. This narrows attribution to the shared
NativeKit stylesheet in the native host pipeline, but the emitted selectors
and every dropped declaration have not been mapped, so it is not yet a
complete root cause or a fix. No warning was filtered or suppressed.

The earlier className-variable remount warning was not emitted by the packed
consumer build. It was previously seen only in a Client device/Metro run on an
older package/source state. Since `adb devices -l` currently shows no device,
the alpha.3 Client and Admin binaries have only been built, not installed or
launched; the remount warning remains unresolved. Current app config and arm64
builds are source/build evidence for font registration, not proof of native
glyph rendering or resolution of the earlier Admin Ionicons asset error.

## Alpha.6 resolution and current device verification — 2026-11-17

Two app-owned causes were isolated and corrected:

- Tailwind scanned the onboarding variable name `ordinal` as a
  `font-variant-numeric` utility candidate. Renaming it to `stepNumber` stopped
  the unsupported native CSS declaration from being emitted. No CSS warning
  filter was added to the app.
- NativeKit `TokenScope` attached dynamic token styles without the
  `will-change-variable` class. The alpha.6 provider now supplies that valid
  React Native CSS guard, preventing repeated className-variable remounts.

Fresh alpha.6 Client/Admin arm64 debug APKs were installed on Samsung SM-A165F.
Client Home/Finance and Admin welcome/login/workspace/Finance/Community/Settings
were opened in system dark mode against the README-documented synthetic E2E
database. Admin completed normal password/TOTP/workspace selection; the historic
Ionicons `AssetRegistry.getAssetByID` failure was not observed. No app-native
CSS drop, remount, splash-screen exception or fatal exception appeared in the
captured app logcat. Expo LogBox CSS warnings still appear during Metro compile
because Expo Dev Client styles include browser-only declarations; these
third-party warnings are not suppressed.

The Foundation Admin Grow smoke exposed a role/scope mismatch: the screen
called release endpoints that only support Branch/CBO/Group scopes. The mobile
screen now displays a clear unavailable state for Foundation workspaces and
does not issue those requests. A regression test covers this while existing
Branch/CBO tests continue to pass.

This is physical-device dark-mode smoke evidence for selected routes, not
proof of exact font-family rendering, light mode, TalkBack, tablet or iOS.
Release signing/distribution and UVSE production readiness remain unverified;
see the evidence manifest and keep the release decision **NO-GO**.

## Expo SDK 58 patch-alignment follow-up — 2026-11-17

The Expo catalog now pins `expo@58.0.26`, `expo-dev-client@58.0.21` and
`expo-router@58.0.32`; both apps pass `expo install --check`. The latest
debug binaries were installed on the same Samsung device. Admin's first
startup used a warm Metro cache that resolved `expo-router@58.0.31` and showed
`RangeError: Maximum call stack size exceeded` with repeated `get NativeModules`
frames. Restarting Metro with `--clear` loaded `58.0.32`; Admin Welcome rendered
and the failure did not recur. Client rendered Welcome after force-stop and
cold relaunch. Final per-process logs show no fatal RangeError or historical
`AssetRegistry.getAssetByID` exception; nonfatal ReactHost/WindowManager
startup messages remain for Admin.

The cache/version mismatch is the likely explanation based on the changed
Metro resolution and successful retry, but no exact root cause is confirmed.
Both latest Welcome captures are light visual renders even though system night
mode was enabled; the stored app preference was not inspected. Earlier
alpha.6 APKs provide the selected dark product-route evidence, while latest
SDK-patch auth and product-route verification remains open. Expo LogBox
third-party CSS warnings remain visible and unsuppressed.
