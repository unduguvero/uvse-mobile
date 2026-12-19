import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const sources = [
  "apps/client/app/welcome.tsx",
  "apps/admin/app/welcome.tsx",
  "packages/mobile-runtime/src/returning-login-screen.tsx",
  "apps/client/app/index.tsx",
  "apps/admin/app/index.tsx",
  "apps/client/src/business-route.tsx",
  "apps/admin/src/business-route.tsx",
];

function sourceFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.(?:tsx?|jsx?)$/.test(entry.name) ? [path] : [];
  });
}

function assertUsesSessionActivityInputs(source) {
  assert.match(source, /from "\.\/session-activity"/);
}

test("welcome and returning-login screens have no legacy visual imports", () => {
  for (const path of sources) {
    const source = readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
    assert.doesNotMatch(source, /@undugu\/(?:ui-kit|design-tokens)/, path);
  }
});

test("returning-login uses only public NativeKit component entrypoints", () => {
  const source = readFileSync(
    new URL("../../packages/mobile-runtime/src/returning-login-screen.tsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /@uvse\/nativekit\/components\//);
  assert.doesNotMatch(source, /@uvse\/nativekit\/(?:src|lib)\//);
});

test("session activity fields wrap public NativeKit inputs", () => {
  const source = readFileSync(
    new URL("../../packages/mobile-runtime/src/session-activity.tsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /@uvse\/nativekit\/components\/inputs/);
  assert.match(source, /PasswordField as NativePasswordField/);
  assert.match(source, /TextField as NativeTextField/);
  assert.match(source, /TOTPInput as NativeTOTPInput/);
});

test("optional private KYC presentation uses public NativeKit components", () => {
  const source = readFileSync(
    new URL("../../packages/mobile-runtime/src/kyc-setup.tsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /@uvse\/nativekit\/components\/buttons/);
  assert.match(source, /@uvse\/nativekit\/components\/layouts/);
  assert.match(source, /from "\.\/onboarding-chrome"/);
  assert.match(source, /<OnboardingFeedback message=\{error\}/);
  const sharedFeedback = readFileSync(
    new URL("../../packages/mobile-runtime/src/onboarding-chrome.tsx", import.meta.url),
    "utf8",
  );
  assert.match(sharedFeedback, /export function OnboardingFeedback[\s\S]*?accessibilityRole="alert"/);
  assert.doesNotMatch(source, /@undugu\/(?:ui-kit|design-tokens)/);
});

test("security setup uses only public NativeKit presentation components", () => {
  const source = readFileSync(
    new URL("../../packages/mobile-runtime/src/security-setup.tsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /@uvse\/nativekit\/components\/buttons/);
  assert.match(source, /@uvse\/nativekit\/components\/layouts/);
  assertUsesSessionActivityInputs(source);
  assert.match(source, /@uvse\/nativekit\/components\/people/);
  assert.match(source, /OnboardingCheckbox/);
  assert.match(source, /OnboardingField/);
  assert.match(source, /OnboardingFeedbackHandler/);
  assert.match(source, /from "\.\/onboarding-chrome"/);
  assert.doesNotMatch(source, /<InlineAlert/);
  assert.doesNotMatch(source, /@undugu\/(?:ui-kit|design-tokens)/);
});

test("account summary uses only public NativeKit presentation components", () => {
  const source = readFileSync(
    new URL("../../packages/mobile-runtime/src/summary-setup.tsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /@uvse\/nativekit\/components\/buttons/);
  assert.match(source, /@uvse\/nativekit\/components\/feedback/);
  assert.match(source, /@uvse\/nativekit\/components\/layouts/);
  assert.match(source, /OnboardingCheckbox, OnboardingField/);
  assert.doesNotMatch(source, /@undugu\/(?:ui-kit|design-tokens)/);
  assert.doesNotMatch(source, /@uvse\/nativekit\/(?:src|lib)\//);
});

test("completion recovery uses only public NativeKit presentation components", () => {
  const source = readFileSync(
    new URL("../../packages/mobile-runtime/src/completion-recovery-screen.tsx", import.meta.url),
    "utf8",
  );
  const chrome = readFileSync(
    new URL("../../packages/mobile-runtime/src/onboarding-chrome.tsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /@uvse\/nativekit\/components\/buttons/);
  assert.match(source, /OnboardingFeedback/);
  assertUsesSessionActivityInputs(source);
  assert.match(source, /@uvse\/nativekit\/components\/layouts/);
  assert.match(source, /@uvse\/nativekit\/components\/people/);
  assert.match(chrome, /@uvse\/nativekit\/components\/layouts/);
  assert.match(chrome, /function OnboardingFeedback/);
  assert.match(chrome, /<NKText/);
  assert.match(source, /\bTOTPInput\b/);
  assert.match(source, /\bPasswordField\b/);
  assert.doesNotMatch(source, /@undugu\/(?:ui-kit|design-tokens)/);
  assert.doesNotMatch(source, /@uvse\/nativekit\/(?:src|lib)\//);
});

test("factor recovery uses only public NativeKit presentation components", () => {
  const source = readFileSync(
    new URL("../../packages/mobile-runtime/src/factor-recovery-screen.tsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /@uvse\/nativekit\/components\/buttons/);
  assert.match(source, /@uvse\/nativekit\/components\/layouts/);
  assertUsesSessionActivityInputs(source);
  assert.match(source, /OnboardingFeedback/);
  assert.match(source, /OnboardingField/);
  assert.match(source, /from "\.\/onboarding-chrome"/);
  assert.doesNotMatch(source, /@undugu\/(?:ui-kit|design-tokens)/);
  assert.doesNotMatch(source, /@uvse\/nativekit\/(?:src|lib)\//);
});

test("invitation management uses only public NativeKit presentation components", () => {
  const source = readFileSync(
    new URL("../../packages/mobile-runtime/src/invitation-management.tsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /@uvse\/nativekit\/components\/buttons/);
  assert.match(source, /@uvse\/nativekit\/components\/feedback/);
  assertUsesSessionActivityInputs(source);
  assert.match(source, /@uvse\/nativekit\/components\/layouts/);
  assert.doesNotMatch(source, /@undugu\/(?:ui-kit|design-tokens)/);
  assert.doesNotMatch(source, /@uvse\/nativekit\/(?:src|lib)\//);
});

test("community screen uses only public NativeKit presentation components", () => {
  const source = readFileSync(
    new URL("../../packages/mobile-runtime/src/community-screen.tsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /@uvse\/nativekit\/components\/buttons/);
  assert.match(source, /@uvse\/nativekit\/components\/feedback/);
  assertUsesSessionActivityInputs(source);
  assert.match(source, /@uvse\/nativekit\/components\/layouts/);
  assert.match(source, /@uvse\/nativekit\/components\/navigation/);
  assert.doesNotMatch(source, /@undugu\/(?:ui-kit|design-tokens)/);
  assert.doesNotMatch(source, /@uvse\/nativekit\/(?:src|lib)\//);
});

test("business home uses only public NativeKit presentation components", () => {
  const source = readFileSync(
    new URL("../../packages/mobile-runtime/src/business-home.tsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /@uvse\/nativekit\/components\/buttons/);
  assert.match(source, /@uvse\/nativekit\/components\/feedback/);
  assertUsesSessionActivityInputs(source);
  assert.match(source, /@uvse\/nativekit\/components\/layouts/);
  assert.match(source, /@uvse\/nativekit\/components\/overlays/);
  assert.match(source, /@uvse\/nativekit\/providers/);
  assert.match(source, /ToggleGroup/);
  assert.match(source, /label="Organization type"/);
  assert.match(source, /label="Parent organization"/);
  assert.doesNotMatch(source, /@undugu\/(?:ui-kit|design-tokens)/);
  assert.doesNotMatch(source, /@uvse\/nativekit\/(?:src|lib)\//);
});

test("business shell uses public NativeKit layout, navigation and branding", () => {
  const source = readFileSync(
    new URL("../../packages/mobile-runtime/src/business-shell.tsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /@uvse\/nativekit\/components\/buttons/);
  assert.match(source, /@uvse\/nativekit\/components\/layouts/);
  assert.match(source, /@uvse\/nativekit\/components\/navigation/);
  assert.match(source, /@uvse\/nativekit\/components\/people/);
  assert.match(source, /@uvse\/nativekit\/providers/);
  assert.doesNotMatch(source, /@undugu\/(?:ui-kit|design-tokens)/);
  assert.doesNotMatch(source, /@uvse\/nativekit\/(?:src|lib)\//);
});

test("business screens use only public NativeKit presentation components", () => {
  const source = readFileSync(
    new URL("../../packages/mobile-runtime/src/business-screens.tsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /@uvse\/nativekit\/components\/buttons/);
  assert.match(source, /@uvse\/nativekit\/components\/data-display/);
  assert.match(source, /@uvse\/nativekit\/components\/feedback/);
  assertUsesSessionActivityInputs(source);
  assert.match(source, /@uvse\/nativekit\/components\/layouts/);
  assert.match(source, /@uvse\/nativekit\/components\/navigation/);
  assert.doesNotMatch(source, /@undugu\/(?:ui-kit|design-tokens)/);
  assert.doesNotMatch(source, /@uvse\/nativekit\/(?:src|lib)\//);
});

test("Grow uses public NativeKit controls, feedback, navigation and confirmation", () => {
  const source = readFileSync(
    new URL("../../packages/mobile-runtime/src/grow-screen.tsx", import.meta.url),
    "utf8",
  );
  for (const component of ["buttons", "feedback", "layouts", "navigation", "overlays"]) {
    assert.match(source, new RegExp(`@uvse\\/nativekit\\/components\\/${component}`));
  }
  assertUsesSessionActivityInputs(source);
  assert.match(source, /<Dialog/);
  assert.match(source, /variant="destructive"/);
  assert.match(source, /accessibilityLabel="Open Grow actions"/);
  assert.match(source, /<BottomSheet visible=\{growActionsOpen\} title="Grow actions"/);
  assert.match(source, /id: "investments", label: "Investments"/);
  assert.match(source, /accessibilityRole="tab"/);
  assert.match(source, /selectedTab === "investments"/);
  assert.match(source, /<InvestmentCatalogue\s*\/>/);
  assert.doesNotMatch(source, /@undugu\/(?:ui-kit|design-tokens)/);
  assert.doesNotMatch(source, /@uvse\/nativekit\/(?:src|lib)\//);
});

test("app and runtime dependencies and CSS no longer load the retired visual packages", () => {
  for (const path of [
    "apps/client/package.json",
    "apps/admin/package.json",
    "packages/mobile-runtime/package.json",
  ]) {
    const manifest = JSON.parse(readFileSync(new URL(`../../${path}`, import.meta.url), "utf8"));
    for (const name of ["@undugu/ui-kit", "@undugu/design-tokens"]) {
      assert.equal(manifest.dependencies?.[name], undefined, `${path}: ${name}`);
    }
  }
  for (const app of ["client", "admin"]) {
    for (const path of [`apps/${app}/global.css`, `apps/${app}/global.native.css`]) {
      const css = readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
      assert.doesNotMatch(css, /packages\/(?:ui-kit|design-tokens)/, path);
    }
    const nativeCss = readFileSync(
      new URL(`../../apps/${app}/global.native.css`, import.meta.url),
      "utf8",
    );
    assert.match(nativeCss, /@import "@uvse\/nativekit\/styles\.native\.css"/);
    assert.match(nativeCss, /@source not inline\("cursor-pointer"\)/);
  }
  assert.equal(existsSync(new URL("../../packages/ui-kit/package.json", import.meta.url)), false);
  assert.equal(existsSync(new URL("../../packages/design-tokens/package.json", import.meta.url)), false);
});

test("onboarding and invitation screens use only public NativeKit presentation components", () => {
  const source = readFileSync(
    new URL("../../packages/mobile-runtime/src/onboarding-screens.tsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /@uvse\/nativekit\/components\/buttons/);
  assert.match(source, /@uvse\/nativekit\/components\/feedback/);
  assert.match(source, /@uvse\/nativekit\/components\/layouts/);
  assert.match(source, /@uvse\/nativekit\/components\/people/);
  assert.match(source, /OnboardingProgressHeader/);
  assert.match(source, /OnboardingField/);
  assert.match(source, /from "\.\/onboarding-chrome"/);
  assert.doesNotMatch(source, /@undugu\/(?:ui-kit|design-tokens)/);
  assert.doesNotMatch(source, /@uvse\/nativekit\/(?:src|lib)\//);
});

test("shared onboarding controls use NativeKit theme tokens and public component entrypoints", () => {
  const source = readFileSync(
    new URL("../../packages/mobile-runtime/src/onboarding-chrome.tsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /@uvse\/nativekit\/components\/(?:layouts|charts|icons|patterns|motion)/);
  assert.match(source, /@uvse\/nativekit\/providers/);
  assert.match(source, /useNativeKitTheme/);
  assert.doesNotMatch(source, /@undugu\/(?:ui-kit|design-tokens)/);
  assert.doesNotMatch(source, /@uvse\/nativekit\/(?:src|lib)\//);
});

test("mobile runtime does not re-export the legacy UI kit", () => {
  const source = readFileSync(
    new URL("../../packages/mobile-runtime/src/index.ts", import.meta.url),
    "utf8",
  );
  assert.doesNotMatch(source, /from ["']\.\/ui["']/);
});

test("app entry and authorization loading states use the NativeKit public feedback surface", () => {
  for (const path of [
    "apps/client/app/index.tsx",
    "apps/admin/app/index.tsx",
    "apps/client/src/business-route.tsx",
    "apps/admin/src/business-route.tsx",
  ]) {
    const source = readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
    assert.match(source, /@uvse\/nativekit\/components\/feedback/, path);
    assert.match(source, /<LoadingScreen title=/, path);
    assert.doesNotMatch(source, /@undugu\/ui-kit/, path);
  }
});

test("Client and Admin host the approved NativeKit font families and weights", () => {
  for (const app of ["client", "admin"]) {
    const appRoot = new URL(`../../apps/${app}/`, import.meta.url);
    const config = JSON.parse(readFileSync(new URL("app.json", appRoot), "utf8")).expo;
    const fontPlugin = config.plugins.find(
      (plugin) => Array.isArray(plugin) && plugin[0] === "expo-font",
    )[1];
    const expected = [
      ["IBM Plex Sans", [400, 600, 700]],
      ["Inter", [400, 500, 600, 700]],
      ["Fira Code", [400, 500]],
    ];
    for (const [family, weights] of expected) {
      const nativeFamily = fontPlugin.android.fonts.find((font) => font.fontFamily === family);
      assert.ok(nativeFamily, `${app}: missing Android font family ${family}`);
      assert.deepEqual(
        nativeFamily.fontDefinitions.map((font) => font.weight).sort((a, b) => a - b),
        weights,
        `${app}: unexpected ${family} weights`,
      );
      for (const definition of nativeFamily.fontDefinitions) {
        assert.ok(existsSync(new URL(definition.path, appRoot)), `${app}: missing ${definition.path}`);
        assert.ok(fontPlugin.fonts.includes(definition.path), `${app}: ${definition.path} is not embedded for iOS`);
      }
    }
    const rootLayout = readFileSync(new URL(`app/_layout.tsx`, appRoot), "utf8");
    assert.match(rootLayout, /useFonts\(/, `${app}: web fonts are not registered`);
    assert.doesNotMatch(rootLayout, /@undugu\/ui-kit/, `${app}: root loading state still imports the legacy UI kit`);
  }
});

test("NativeKit runtime typography no longer inherits the legacy token package", () => {
  const provider = readFileSync(
    new URL("../../packages/mobile-runtime/src/nativekit-provider.tsx", import.meta.url),
    "utf8",
  );
  assert.doesNotMatch(provider, /@undugu\/design-tokens/);
  assert.match(provider, /IBMPlexSans_700Bold/);
  assert.match(provider, /Inter_400Regular/);
  assert.match(provider, /FiraCode_500Medium/);
});

test("Client and Admin supply their app-owned logos to NativeKit branding", () => {
  const provider = readFileSync(
    new URL("../../packages/mobile-runtime/src/nativekit-provider.tsx", import.meta.url),
    "utf8",
  );
  assert.match(provider, /BrandProvider identity=\{brand\}/);
  const clientRoot = readFileSync(
    new URL("../../apps/client/app/_layout.tsx", import.meta.url),
    "utf8",
  );
  assert.match(clientRoot, /import clientBrandLogo from "\.\.\/assets\/brand-light\.png"/);
  assert.match(clientRoot, /import clientBrandLogoDark from "\.\.\/assets\/brand-dark\.png"/);
  assert.match(clientRoot, /const clientBrand =/);
  assert.match(clientRoot, /MobileNativeKitProvider brand=\{clientBrand\}/);
  assert.match(clientRoot, /MobileSessionProvider audience="client"/);

  const adminRoot = readFileSync(
    new URL("../../apps/admin/app/_layout.tsx", import.meta.url),
    "utf8",
  );
  const adminBrand = readFileSync(
    new URL("../../apps/admin/src/admin-brand.tsx", import.meta.url),
    "utf8",
  );
  assert.match(adminRoot, /import \{ adminBrand \} from "\.\.\/src\/admin-brand"/);
  assert.match(adminRoot, /MobileNativeKitProvider brand=\{adminBrand\}/);
  assert.match(adminRoot, /MobileSessionProvider audience="admin"/);
  assert.match(adminBrand, /import adminBrandLogoDark from "\.\.\/assets\/brand-dark\.png"/);
  assert.match(adminBrand, /import adminBrandLogoLight from "\.\.\/assets\/brand-light\.png"/);
  assert.match(adminBrand, /logoRenderer: \(\{ mode, size \}\) => <AdminBrandMark mode=\{mode\} size=\{size\} \/>/);
  assert.match(adminBrand, /logo: adminBrandLogoLight/);
  assert.match(adminBrand, /logoDark: adminBrandLogoDark/);
});

test("native brand labels follow Undugu names without changing app identifiers", () => {
  const client = JSON.parse(
    readFileSync(new URL("../../apps/client/app.json", import.meta.url), "utf8"),
  ).expo;
  const admin = JSON.parse(
    readFileSync(new URL("../../apps/admin/app.json", import.meta.url), "utf8"),
  ).expo;
  const permissionFor = (config) =>
    config.plugins.find(
      (plugin) => Array.isArray(plugin) && plugin[0] === "expo-local-authentication",
    )[1].faceIDPermission;

  assert.equal(client.name, "Undugu");
  assert.equal(client.version, "0.1.1");
  assert.equal(client.android.versionCode, 11);
  assert.equal(client.slug, "undugu-client");
  assert.equal(client.scheme, "undugu-client");
  assert.equal(client.ios.bundleIdentifier, "com.nanelabs.undugu.member");
  assert.equal(client.android.package, "com.nanelabs.undugu.member");
  assert.equal(permissionFor(client), "Use Face ID to unlock your Undugu app on this device.");

  assert.equal(admin.name, "Undugu Admin");
  assert.equal(admin.version, "0.1.1");
  assert.equal(admin.android.versionCode, 12);
  assert.equal(admin.slug, "undugu-admin");
  assert.equal(admin.scheme, "undugu-admin");
  assert.equal(admin.ios.bundleIdentifier, "com.nanelabs.undugu.admin");
  assert.equal(admin.android.package, "com.nanelabs.undugu.admin");
  assert.equal(
    permissionFor(admin),
    "Use Face ID to unlock your Undugu Admin app on this device.",
  );

  const clientLayout = readFileSync(
    new URL("../../apps/client/app/_layout.tsx", import.meta.url),
    "utf8",
  );
  const adminBrand = readFileSync(
    new URL("../../apps/admin/src/admin-brand.tsx", import.meta.url),
    "utf8",
  );
  assert.match(clientLayout, /accessibilityLabel: "Undugu Vero logo"/);
  assert.match(clientLayout, /name: "UVSE"/);
  assert.match(clientLayout, /shortName: "UVSE"/);
  assert.match(adminBrand, /accessibilityLabel: "Undugu Admin logo"/);
  assert.match(adminBrand, /name: "Undugu Admin"/);
  assert.match(adminBrand, /shortName: "Undugu Admin"/);
});

test("app/runtime legacy visual imports stay within the reviewed migration allowlist", () => {
  const root = fileURLToPath(new URL("../../", import.meta.url));
  const expected = new Map();
  const roots = ["apps/client/app", "apps/client/src", "apps/admin/app", "apps/admin/src", "packages/mobile-runtime/src"];
  const files = roots.flatMap((path) => sourceFiles(join(root, path))).sort();
  const actual = new Map();
  for (const file of files) {
    const source = readFileSync(file, "utf8");
    const imports = [...source.matchAll(/from\s+["'](@undugu\/(?:ui-kit|design-tokens))(?:\/[^"']*)?["']/g)]
      .map((match) => match[1]);
    if (imports.length > 0) actual.set(relative(root, file), [...new Set(imports)].sort());
  }
  assert.deepEqual([...actual.entries()].sort(), [...expected.entries()].sort());
});
