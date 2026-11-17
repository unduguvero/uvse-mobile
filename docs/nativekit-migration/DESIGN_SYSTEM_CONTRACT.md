# NativeKit Design-System Contract

## Ownership

- `uvse-nativekit` owns generic components, compositions, theme semantics, responsive navigation, motion, accessibility behavior and icon/pattern primitives.
- Each Expo app owns UVSE application identity assets, route names, audience-specific copy and app config.
- `uvse-mobile` owns typed API clients, workflow state, capability gating and product-specific composition. It may not fork generic visual components or import NativeKit private source paths.
- `uvse-api` owns identity, role/scope authorization, legal consent, ledger, approvals, provider state, audit and persistent records.

## Public dependency and styling

Use only published `@uvse/nativekit` root or documented subpaths such as `@uvse/nativekit/components/layouts`, `/components/buttons`, `/components/inputs`, `/components/navigation`, `/providers`, `/theme`, and `/ui-provider`. Do not deep-import package internals. Client/Admin must consume the same immutable tarball and SHA.

One `NativeKitUIProvider` is mounted in each app root. It receives the current light/dark/system preference and the semantic `uvse` palette. Do not wrap it in another visual palette provider. Native CSS must load Tailwind v4 utilities, NativeWind v5, and NativeKit styles without web preflight; web reset is configured separately. Investigate and fix every dropped declaration or remount warning at its source.

## UVSE semantics and typography

Use one UVSE palette in NativeKit with accessible foreground/background and status colors. Product screens consume semantic theme tokens and must not set arbitrary brand colors, typefaces, shadows or radii. Typography semantics are:

| Semantic role | Registered font family |
| --- | --- |
| Heading/display | IBM Plex Sans |
| Body/label | Inter |
| Numeric/OTP/mono | Fira Code |

Font binaries and Expo registration belong to app hosts, not the reusable kit. The provider maps these installed family names into NativeKit typography. Validate the registered font and actual rendered native glyphs in freshly built APKs.

## Interaction and accessibility

Use 44–48 dp targets, explicit labels and roles, sensible TalkBack order, keyboard-safe layouts, screen-reader-safe decorative art, reduced motion and responsive phone/tablet navigation. Client destination order stays **Home → Finance → Grow → Community → Settings**, with Grow visually central. Admin destinations are role/capability-aware. User-visible business state comes from API responses and has loading, empty, error, pending and denied states. Never infer payment settlement, approval or balance locally.
