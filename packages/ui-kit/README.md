# `@undugu/ui-kit`

Shared NativeWind-ready React Native presentation modules for the Undugu Vero
Admin and Client apps. Visuals use `@undugu/design-tokens`, Cabinet Grotesk,
Satoshi, and JetBrains Mono, and support light, dark, and system appearance.

Import reusable presentation modules from this package rather than defining
new reusable UI in app route files:

```tsx
import { MobileButton, MobileField, MobileNotice } from "@undugu/ui-kit";
```

Keep route-specific data loading, authorization, and navigation in the owning
app/runtime. Keep visual behavior, accessibility roles and labels, and
cross-screen layout in this package. The appearance selector is controlled by
the app so persistence and errors remain owned by the appearance provider.

See [COMPONENT_INVENTORY.md](./COMPONENT_INVENTORY.md) for the public inventory.
Update it in every change that adds, removes, renames, or changes a public
component. `pnpm test --filter @undugu/ui-kit` checks that inventory
against exported declarations and rejects screen-local UI component
declarations in the Admin and Client route trees.
