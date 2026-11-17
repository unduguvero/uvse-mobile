# Native Font and CSS Runtime Root-Cause Investigation

**State:** OPEN — Client reproduces both CSS warning families on a freshly installed APK; exact source attribution and remediation remain incomplete. Admin could not be launched after ADB disconnected.

Historical evidence describes an Admin `Ionicons` / Expo Font `AssetRegistry.getAssetByID` error. On 2026-11-17, a fresh Client arm64 debug APK was installed and opened on the Samsung SM-A165F. Client Metro again reported 18 declarations dropped from `global.native.css`, plus repeated `className 'undefined' added or removed a variable` remount warnings. The Client welcome and login routes rendered; no red screen was observed. The Admin APK was built and installed, but its wireless ADB transport disappeared before it could be launched, so the historical Admin font error remains unresolved.

## Known source conditions

- Client and Admin Expo config registers IBM Plex Sans, Inter and Fira Code static weights plus Ionicons, while legacy UI consumers still require Cabinet Grotesk, Satoshi and JetBrains Mono assets.
- NativeKit provider now owns native typography defaults; web family aliases remain app/runtime configuration. Client welcome/login rendered after a fresh native install. Admin native glyph acceptance has not been observed.
- Native CSS imports `@undugu/design-tokens/src/nativewind.css`, NativeKit `styles.css`, NativeWind theme/utilities and source globs; web CSS is separate.
- NativeKit uses NativeWind v5 and `react-native-css` RC versions, so target compatibility must be verified with actual Metro logs.

## Reproduction and evidence still required

1. Build each app sequentially with `scripts/android-build-sequential.sh`, install on Samsung SM-A165F and launch the app.
2. Capture startup logcat, app process errors and screen evidence; record APK SHA-256 and exact route/theme.
3. Exercise Welcome, Login, NativeKit probe, theme/system switching and core controls. Re-run after the font/theme/CSS fix.
4. Identify the exact file/declaration or font registry lookup responsible. Fix the host registration or upstream stylesheet/config at its owner; do not silence warning output.

No root cause is claimed until the reproduction and corrected fresh-binary evidence are recorded in `QA_EVIDENCE.md`.

## 2026-11-17 observation

Client Metro listed dropped declarations for `cursor`, `font-variant-numeric`, `grid-column`, `grid-template-columns`, `list-style-type`, `outline`, `text-underline-offset` and `white-space`; dropped values included `display: block/grid/inline/table`, `outline-style: none` and `text-align: start`. Metro also emitted additional dropped declarations from Expo LogBox CSS. The public NativeKit UI routes rendered despite these warnings, but the warnings were not suppressed and do not count as fixed.

The source inventory includes NativeKit's optional platform-specific primitive classes as well as the still-active legacy UI-kit and runtime sources. That makes the warning output alone insufficient to identify a single producer. Next source investigation must isolate the emitted selectors against the platform source globs and the `react-native-css` parser. The className-variable warning likewise has not been tied to a specific component or changing variable. Keep both findings open until the responsible declaration and remount source are fixed and rechecked in fresh Client and Admin binaries.
