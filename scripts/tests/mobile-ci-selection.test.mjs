import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import test from "node:test";

import {
  pnpmInvocation,
  presetForTarget,
  selectMobileScope,
} from "../mobile-ci-selection.mjs";

const readJson = (path) =>
  JSON.parse(readFileSync(new URL(`../../${path}`, import.meta.url), "utf8"));
const require = createRequire(import.meta.url);

test("nested pnpm commands execute the package manager path directly", () => {
  assert.deepEqual(pnpmInvocation(["run", "contracts:check"], "/cache/pnpm"), {
    command: "/cache/pnpm",
    args: ["run", "contracts:check"],
  });
  assert.deepEqual(pnpmInvocation(["run", "contracts:check"], null), {
    command: "pnpm",
    args: ["run", "contracts:check"],
  });
});

test("Admin-only changes expand to Admin and its Turbo dependency graph", () => {
  const scope = selectMobileScope([
    "apps/admin/app/(auth)/sign-in.tsx",
    "docs/mobile.md",
  ]);

  assert.equal(scope.scope, "admin-only");
  assert.deepEqual(scope.apps, ["admin"]);
  assert.deepEqual(scope.filters, ["@undugu/admin-mobile..."]);
  assert.equal(scope.reason.includes("dependency"), true);
});

test("Client-only changes expand to Client and its Turbo dependency graph", () => {
  const scope = selectMobileScope(["apps/client/src/routes/home.tsx"]);

  assert.equal(scope.scope, "client-only");
  assert.deepEqual(scope.apps, ["client"]);
  assert.deepEqual(scope.filters, ["@undugu/client-mobile..."]);
});

test("shared packages force automatic full verification and remain available as a local target", () => {
  const scope = selectMobileScope(["packages/auth/src/mobile-secure-store.ts"]);
  const target = presetForTarget("shared");

  assert.equal(scope.scope, "full");
  assert.match(scope.reason, /shared package/i);
  assert.deepEqual(target.filters, [
    "@undugu/admin-mobile...",
    "@undugu/client-mobile...",
  ]);
  assert.deepEqual(target.apps, ["admin", "client"]);
});

test("unknown and root toolchain changes fail closed to complete verification", () => {
  for (const path of [
    "new-root-tool.py",
    "pnpm-lock.yaml",
    "turbo.json",
    ".github/workflows/mobile-ci.yml",
  ]) {
    assert.equal(selectMobileScope([path]).scope, "full", path);
  }
});

test("documentation-only changes defer app tasks and an empty diff fails closed", () => {
  assert.equal(
    selectMobileScope(["docs/operations/ci.md", "README.md"]).scope,
    "docs-only",
  );
  assert.equal(selectMobileScope([]).scope, "full");
});

test("automatic release-candidate selection includes both apps and all shared dependencies", () => {
  const scope = selectMobileScope(["docs/operations/ci.md"], {
    releaseCandidate: true,
  });

  assert.equal(scope.scope, "full");
  assert.deepEqual(scope.apps, ["admin", "client"]);
  assert.deepEqual(scope.filters, []);
});

test("Expo web build outputs and environment inputs are included in Turbo cache keys", () => {
  const turbo = readJson("turbo.json");
  assert.ok(turbo.tasks.build.dependsOn.includes("^build"));
  assert.equal(turbo.tasks.build.outputs, undefined);
  assert.ok(turbo.globalDependencies.includes("**/.env*"));
  for (const app of ["admin", "client"]) {
    const build = turbo.tasks[`@undugu/${app}-mobile#build`];

    assert.ok(build.outputs.includes("dist/**"));
    assert.ok(build.env.includes("EXPO_PUBLIC_API_URL"));
    assert.match(
      readJson(`apps/${app}/package.json`).scripts.build,
      /expo export --platform web/,
    );
  }
});

test("Metro transform caches are scoped to ignored app-local directories", () => {
  class ObservedFileStore {
    constructor(options) {
      this.options = options;
    }
  }

  for (const app of ["admin", "client"]) {
    const appRequire = createRequire(
      new URL(`../../apps/${app}/metro.config.js`, import.meta.url),
    );
    const config = appRequire(`../../apps/${app}/metro.config.js`);
    const stores = config.cacheStores({ FileStore: ObservedFileStore });

    assert.equal(stores.length, 1);
    assert.deepEqual(stores[0].options, {
      root: join(
        new URL("../..", import.meta.url).pathname,
        "apps",
        app,
        ".metro-cache",
      ),
    });
  }
});

test("workspace packages are reachable from each app filter through declared dependencies", () => {
  for (const app of ["admin", "client"]) {
    const manifest = readJson(`apps/${app}/package.json`);
    const dependencies = {
      ...manifest.dependencies,
      ...manifest.devDependencies,
    };
    for (const shared of [
      "@undugu/auth",
      "@undugu/config",
      "@undugu/contracts",
      "@undugu/mobile-runtime",
    ]) {
      assert.ok(
        dependencies[shared],
        `${app} must include ${shared} in its Turbo graph`,
      );
    }
    assert.ok(presetForTarget(app).filters[0].endsWith("..."));
  }
});
