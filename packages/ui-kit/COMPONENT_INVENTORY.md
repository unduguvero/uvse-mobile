# Undugu Vero Mobile UI Component Inventory

This inventory is the source of truth for the public, reusable presentation
modules in `@undugu/ui-kit`. Update it in the same change whenever a
component is added, removed, renamed, or its public behavior changes. Keep
implementations grouped by related purpose under `src/`; route-specific
business logic and navigation remain with their owning application.

| Component or type              | Module                                       | Purpose                                                                                 |
| ------------------------------ | -------------------------------------------- | --------------------------------------------------------------------------------------- |
| `useMobileTheme`               | `src/foundation/index.tsx`                   | Select semantic light/dark theme values                                                 |
| `MobileScreen`                 | `src/foundation/index.tsx`                   | Scrollable screen surface with safe spacing                                             |
| `MobileHeading`                | `src/foundation/index.tsx`                   | Branded title and supporting copy                                                       |
| `MobileBrand`                  | `src/foundation/index.tsx`                   | Audience-specific Undugu Vero identity                                                  |
| `MobileIconButton`             | `src/foundation/index.tsx`                   | Accessible icon-only or icon-with-label action                                          |
| `TaieriPattern`                | `src/foundation/index.tsx`                   | Recolorable Taieri SVG decoration for branded surfaces                                  |
| `MobileWelcome`                | `src/foundation/index.tsx`                   | Welcome hero and accessible Join/Sign in actions                                        |
| `MobileField`                  | `src/foundation/index.tsx`                   | Accessible labeled text input                                                           |
| `MobileCodeField`              | `src/foundation/index.tsx`                   | Six-digit verification code input with accessibility and E2E identifiers                |
| `MobileButton`                 | `src/foundation/index.tsx`                   | Accessible primary/secondary action with loading and E2E identifiers                    |
| `MobileNotice`                 | `src/foundation/index.tsx`                   | Informational, success, and error feedback                                              |
| `MobileSetupHelp`              | `src/foundation/index.tsx`                   | Explicit troubleshooting disclosure for setup exit and local cancellation               |
| `MobileLegalConsent`           | `src/foundation/index.tsx`                   | Compact versioned acceptance with an expandable full-text reader                        |
| `MobileLegalConsentSection`    | `src/foundation/index.tsx`                   | Active legal consent collection and validation                                          |
| `MobileLoading`                | `src/foundation/index.tsx`                   | Labeled loading presentation                                                            |
| `MobileTab`                    | `src/dashboard/index.tsx`                    | Five-tab navigation key type                                                            |
| `MobileFeatureStateKind`       | `src/dashboard/index.tsx`                    | Explicit feature availability state                                                     |
| `MobileDashboardLayout`        | `src/dashboard/index.tsx`                    | Branded dashboard header (optional app-supplied header accessory), content, and tab bar |
| `MobileGradientCard`           | `src/dashboard/index.tsx`                    | Token-driven gradient card                                                              |
| `MobileSectionTitle`           | `src/dashboard/index.tsx`                    | Dashboard section heading                                                               |
| `MobileFeatureState`           | `src/dashboard/index.tsx`                    | Loading/empty/unavailable/access/error state                                            |
| `MobileSurface`                | `src/dashboard/index.tsx`                    | Standard raised content surface                                                         |
| `MobileDashboardValue`         | `src/dashboard/index.tsx`                    | Label/value pair for dashboard summaries                                                |
| `MobileSettingsRow`            | `src/dashboard/index.tsx`                    | Accessible settings/navigation row                                                      |
| `MobileActionTile`             | `src/dashboard/index.tsx`                    | Compact dashboard action presentation                                                   |
| `MobileMembershipApprovalCard` | `src/community/membership-approval-card.tsx` | CBO/Group membership application card with approval action                              |
| `UiAppearanceMode`             | `src/settings/appearance-control.tsx`        | Supported appearance preference values                                                  |
| `MobileAppearanceControl`      | `src/settings/appearance-control.tsx`        | Controlled System/Light/Dark selection                                                  |
