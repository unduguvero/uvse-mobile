import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import test from "node:test";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const nativeKitVersion = "0.2.0-alpha.11";
const archiveName = `uvse-nativekit-${nativeKitVersion}.tgz`;
const archivePath = join(root, "vendor", archiveName);

function readJson(path) {
  return JSON.parse(readFileSync(join(root, path), "utf8"));
}

test("Client and Admin consume the same checksummed NativeKit archive", () => {
  assert.equal(existsSync(archivePath), true, "vendor the built NativeKit archive");
  const sums = readFileSync(join(root, "vendor/SHA256SUMS"), "utf8");
  const expectedHash = sums
    .split(/\r?\n/)
    .find((line) => line.endsWith(`  ${archiveName}`))
    ?.slice(0, 64);
  assert.match(expectedHash ?? "", /^[a-f0-9]{64}$/);
  const actualHash = createHash("sha256")
    .update(readFileSync(archivePath))
    .digest("hex");
  assert.equal(actualHash, expectedHash);

  for (const app of ["client", "admin"]) {
    assert.equal(
      readJson(`apps/${app}/package.json`).dependencies["@uvse/nativekit"],
      `file:../../vendor/${archiveName}`,
    );
  }
  assert.equal(
    readJson("packages/mobile-runtime/package.json").dependencies[
      "@uvse/nativekit"
    ],
    `file:../../vendor/${archiveName}`,
  );
});

test("Client and Admin use NativeWind v5 and one React Native CSS runtime", () => {
  const workspace = readFileSync(join(root, "pnpm-workspace.yaml"), "utf8");
  assert.match(workspace, /nativewind: "5\.0\.0-rc\.1"/);
  assert.match(workspace, /react-native-css: "3\.1\.0-rc\.1"/);
  assert.match(workspace, /tailwindcss: "4\.1\.12"/);
  assert.doesNotMatch(workspace, /react-native-css-interop/);

  for (const app of ["client", "admin"]) {
    const manifest = readJson(`apps/${app}/package.json`);
    assert.equal(manifest.dependencies.nativewind, "catalog:native");
    assert.equal(manifest.dependencies["react-native-css"], "catalog:native");
    assert.equal(manifest.devDependencies.tailwindcss, "catalog:native");
    assert.equal(manifest.devDependencies["@tailwindcss/postcss"], "catalog:native");
    assert.equal(
      manifest.dependencies["@uvse/nativekit"],
      `file:../../vendor/${archiveName}`,
    );
  }
  assert.equal(
    readJson("packages/mobile-runtime/package.json").dependencies[
      "react-native-css"
    ],
    "catalog:native",
  );
});

test("onboarding step counters do not collide with NativeWind's ordinal utility", () => {
  const source = readFileSync(join(root, "packages/mobile-runtime/src/onboarding-screens.tsx"), "utf8");
  assert.doesNotMatch(source, /\bordinal\b/);
});

test("mobile six-digit codes use NativeKit TOTPInput and Wallet PIN uses PasswordField", () => {
  const runtimeRoot = join(root, "packages/mobile-runtime/src");
  const sources = [];
  const visit = (directory) => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) visit(path);
      else if (entry.isFile() && /\.tsx?$/.test(entry.name)) sources.push(readFileSync(path, "utf8"));
    }
  };
  visit(runtimeRoot);
  const combined = sources.join("\n");
  assert.doesNotMatch(combined, /\bOTPInput\b/);
  assert.match(combined, /TOTPInput/);
  assert.match(combined, /<PasswordField[\s\S]{0,220}label="Wallet PIN"/);
});

test("Client and Admin install Expo's native splash screen module", () => {
  const workspace = readFileSync(join(root, "pnpm-workspace.yaml"), "utf8");
  assert.match(workspace, /expo-splash-screen: "~58\.0\.14"/);
  for (const app of ["client", "admin"]) {
    assert.equal(
      readJson(`apps/${app}/package.json`).dependencies["expo-splash-screen"],
      "catalog:native",
      `${app} must autolink the SplashScreenManager used by Expo Dev Client`,
    );
  }
});

test("Expo hosts compile NativeKit CSS and avoid the old Babel transformer", () => {
  for (const app of ["client", "admin"]) {
    const css = readFileSync(join(root, `apps/${app}/global.css`), "utf8");
    const nativeCss = readFileSync(
      join(root, `apps/${app}/global.native.css`),
      "utf8",
    );
    const metro = readFileSync(join(root, `apps/${app}/metro.config.js`), "utf8");
    const babel = readFileSync(join(root, `apps/${app}/babel.config.js`), "utf8");
    assert.match(css, /@import "nativewind\/theme"/);
    assert.match(css, /@import "@uvse\/nativekit\/styles\.css"/);
    assert.match(nativeCss, /@import "@uvse\/nativekit\/styles\.css"/);
    assert.doesNotMatch(nativeCss, /preflight\.css/);
    assert.match(metro, /withNativewind\(config\)/);
    assert.match(metro, /react-native-css/);
    assert.match(babel, /babel-preset-expo/);
    assert.doesNotMatch(babel, /nativewind\/babel|jsxImportSource/);
    assert.equal(existsSync(join(root, `apps/${app}/postcss.config.mjs`)), true);
    assert.equal(existsSync(join(root, `apps/${app}/app/nativekit-probe.tsx`)), true);
  }

  const appearance = readFileSync(
    join(root, "packages/mobile-runtime/src/appearance.tsx"),
    "utf8",
  );
  const mobileRuntime = readJson("packages/mobile-runtime/package.json");
  assert.equal(
    mobileRuntime.exports["./nativekit-provider"],
    "./src/nativekit-provider.tsx",
  );
  assert.equal(
    mobileRuntime.exports["./nativekit-integration-probe"],
    "./src/nativekit-integration-probe.tsx",
  );
  assert.match(appearance, /MobileAppearanceContext\.Provider/);
  for (const app of ["client", "admin"]) {
    const layout = readFileSync(join(root, `apps/${app}/app/_layout.tsx`), "utf8");
    assert.match(layout, /MobileNativeKitProvider/);
    assert.match(layout, /MobileSessionProvider audience=/);
  }
  const provider = readFileSync(
    join(root, "packages/mobile-runtime/src/nativekit-provider.tsx"),
    "utf8",
  );
  assert.match(provider, /NativeKitUIProvider/);
  assert.match(provider, /mode=\{mode\}/);
  assert.match(provider, /palette="uvse"/);
  const probe = readFileSync(
    join(root, "packages/mobile-runtime/src/nativekit-integration-probe.tsx"),
    "utf8",
  );
  assert.match(probe, /@uvse\/nativekit\/components\/buttons/);
  assert.match(probe, /@uvse\/nativekit\/components\/inputs/);
  assert.match(probe, /@uvse\/nativekit\/components\/layouts/);
  assert.match(probe, /@uvse\/nativekit\/components\/feedback/);
  assert.match(probe, /useNativeKitTheme/);
  assert.match(probe, /backgroundColor: theme\.colors\.canvas/);
});

test("Expo selects platform CSS entrypoints for web and native", () => {
  for (const app of ["client", "admin"]) {
    const nativeStylesPath = join(root, `apps/${app}/styles.native.ts`);
    const webStylesPath = join(root, `apps/${app}/styles.web.ts`);
    const fallbackStylesPath = join(root, `apps/${app}/styles.ts`);
    const layout = readFileSync(join(root, `apps/${app}/app/_layout.tsx`), "utf8");

    assert.equal(existsSync(nativeStylesPath), true);
    assert.equal(existsSync(webStylesPath), true);
    assert.equal(existsSync(fallbackStylesPath), true);
    assert.match(readFileSync(nativeStylesPath, "utf8"), /global\.native\.css/);
    assert.match(readFileSync(webStylesPath, "utf8"), /global\.css/);
    assert.match(readFileSync(fallbackStylesPath, "utf8"), /global\.css/);
    assert.match(layout, /import "\.\.\/styles"/);
    assert.doesNotMatch(layout, /import "\.\.\/global\.css"/);
  }
});

test("NativeKit font families are embedded and web fonts load through Expo Font", () => {
  const expectedFontFiles = [
    "IBMPlexSans_400Regular.ttf",
    "IBMPlexSans_600SemiBold.ttf",
    "IBMPlexSans_700Bold.ttf",
    "Inter_400Regular.ttf",
    "Inter_500Medium.ttf",
    "Inter_600SemiBold.ttf",
    "Inter_700Bold.ttf",
    "FiraCode_400Regular.ttf",
    "FiraCode_500Medium.ttf",
  ];
  const expectedFamilies = [
    ["IBM Plex Sans", [400, 600, 700]],
    ["Inter", [400, 500, 600, 700]],
    ["Fira Code", [400, 500]],
  ];

  for (const app of ["client", "admin"]) {
    const appConfig = readJson(`apps/${app}/app.json`).expo;
    const fontPlugin = appConfig.plugins.find(
      (plugin) => Array.isArray(plugin) && plugin[0] === "expo-font",
    );
    assert.ok(fontPlugin, `${app} embeds its fonts using expo-font`);
    for (const filename of expectedFontFiles) {
      assert.equal(
        fontPlugin[1].fonts.some((path) => path.includes(filename)),
        true,
        `${app} embeds ${filename}`,
      );
    }
    for (const [family, weights] of expectedFamilies) {
      const definition = fontPlugin[1].android.fonts.find(
        (font) => font.fontFamily === family,
      );
      assert.ok(definition, `${app} maps ${family}`);
      assert.deepEqual(
        definition.fontDefinitions.map((font) => font.weight).sort((a, b) => a - b),
        weights,
        `${app} embeds the supported ${family} weights`,
      );
    }
    assert.equal(
      fontPlugin[1].fonts.some((path) => path.includes("packages/design-tokens")),
      false,
      `${app} does not package the retired font source`,
    );
    const ioniconsFontPath =
      "node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/Ionicons.ttf";
    assert.equal(
      fontPlugin[1].fonts.some((path) => path.endsWith("Ionicons.ttf")),
      true,
      `${app} embeds Ionicons so Expo Font does not load its asset at runtime`,
    );
    const ioniconsDefinition = fontPlugin[1].android.fonts.find(
      (font) => font.fontFamily === "ionicons",
    );
    assert.ok(ioniconsDefinition, `${app} maps the bundled Ionicons font family`);
    const ioniconsPaths = [
      ioniconsDefinition.path,
      ...((ioniconsDefinition.fontDefinitions ?? []).map((font) => font.path)),
    ];
    assert.equal(
      ioniconsPaths.includes(ioniconsFontPath),
      true,
      `${app} uses the installed Ionicons font asset`,
    );

    const layout = readFileSync(join(root, `apps/${app}/app/_layout.tsx`), "utf8");
    assert.match(layout, /Platform\.OS === "web" \? fontAssets : \{\}/);
    assert.doesNotMatch(layout, /mobileFontAssets|design-tokens/);
    assert.match(layout, /const fontsLoaded = Platform\.OS !== "web"/);
  }
});
