import { spawnSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ADMIN_FILTER = "@undugu/admin-mobile...";
const CLIENT_FILTER = "@undugu/client-mobile...";
const PRESETS = {
  admin: {
    scope: "admin-only",
    apps: ["admin"],
    filters: [ADMIN_FILTER],
    reason: "explicit Admin target includes its Turbo dependency graph",
  },
  client: {
    scope: "client-only",
    apps: ["client"],
    filters: [CLIENT_FILTER],
    reason: "explicit Client target includes its Turbo dependency graph",
  },
  shared: {
    scope: "shared-package",
    apps: ["admin", "client"],
    filters: [ADMIN_FILTER, CLIENT_FILTER],
    reason:
      "explicit shared-package target expands through both app dependency graphs",
  },
  full: {
    scope: "full",
    apps: ["admin", "client"],
    filters: [],
    reason: "complete mobile verification",
  },
};

function normalizedPaths(paths) {
  return [
    ...new Set(
      paths
        .filter(Boolean)
        .map((path) => path.replaceAll("\\", "/").replace(/^\.\//, "")),
    ),
  ].sort();
}

function isDocumentation(path) {
  return (
    path.startsWith("docs/") ||
    /^(?:README|CHANGELOG|CONTRIBUTING)(?:\.|$)/.test(path)
  );
}

export function selectMobileScope(paths, { releaseCandidate = false } = {}) {
  const normalized = normalizedPaths(paths);
  if (releaseCandidate) {
    return {
      ...PRESETS.full,
      reason:
        "release candidate requires both app and shared-package regression",
    };
  }
  if (normalized.length === 0) {
    return {
      ...PRESETS.full,
      reason:
        "no changed paths were available; fail closed to full verification",
    };
  }

  const codePaths = normalized.filter((path) => !isDocumentation(path));
  if (codePaths.length === 0) {
    return {
      scope: "docs-only",
      apps: [],
      filters: [],
      reason:
        "documentation-only change; skip app lint, test, typecheck, and web export",
    };
  }

  if (codePaths.every((path) => path.startsWith("apps/admin/"))) {
    return {
      ...PRESETS.admin,
      reason:
        "Admin-only files changed; include its app and Turbo dependency graph",
    };
  }
  if (codePaths.every((path) => path.startsWith("apps/client/"))) {
    return {
      ...PRESETS.client,
      reason:
        "Client-only files changed; include its app and Turbo dependency graph",
    };
  }
  if (codePaths.some((path) => path.startsWith("packages/"))) {
    return {
      ...PRESETS.full,
      reason:
        "shared package changed; expand to full Admin, Client, and shared-package verification",
    };
  }
  return {
    ...PRESETS.full,
    reason:
      "root, workflow, cross-app, or unclassified change; fail closed to full verification",
  };
}

export function presetForTarget(target) {
  if (target === "affected") {
    throw new TypeError("the affected target requires a local Git comparison");
  }
  const preset = PRESETS[target];
  if (!preset) throw new TypeError(`unsupported mobile target: ${target}`);
  return structuredClone(preset);
}

function changedPaths(
  base,
  head,
  { threeDot = false, includeWorktree = false } = {},
) {
  if (!base || !head) return [];
  if (includeWorktree) {
    const tracked = spawnSync("git", ["diff", "--name-only", base, "--"], {
      cwd: ROOT,
      encoding: "utf8",
    });
    const untracked = spawnSync(
      "git",
      ["ls-files", "--others", "--exclude-standard"],
      {
        cwd: ROOT,
        encoding: "utf8",
      },
    );
    if (tracked.status !== 0 || untracked.status !== 0) return [];
    return normalizedPaths([
      ...tracked.stdout.split(/\r?\n/),
      ...untracked.stdout.split(/\r?\n/),
    ]);
  }
  const range = `${base}${threeDot ? "..." : ".."}${head}`;
  const result = spawnSync("git", ["diff", "--name-only", range], {
    cwd: ROOT,
    encoding: "utf8",
  });
  if (result.status !== 0) return [];
  return normalizedPaths(result.stdout.split(/\r?\n/));
}

function writeGithubOutput(selection) {
  const outputPath = process.env.GITHUB_OUTPUT;
  if (!outputPath) return;
  const escape = (value) =>
    String(value)
      .replaceAll("%", "%25")
      .replaceAll("\r", "%0D")
      .replaceAll("\n", "%0A");
  const lines = [
    `scope=${escape(selection.scope)}`,
    `reason=${escape(selection.reason)}`,
    `apps_json=${JSON.stringify(selection.apps)}`,
    `filters_json=${JSON.stringify(selection.filters)}`,
  ];
  appendFileSync(outputPath, `${lines.join("\n")}\n`, "utf8");
}

function runNodeTestFiles() {
  const result = spawnSync(
    process.execPath,
    [
      "--test",
      "scripts/tests/nativekit-entry-boundary.test.mjs",
      "scripts/tests/mobile-ci-selection.test.mjs",
    ],
    { cwd: ROOT, stdio: "inherit" },
  );
  return result.status ?? 1;
}

export function pnpmInvocation(args, packageManager) {
  return {
    command: packageManager || "pnpm",
    args,
  };
}

function runPnpm(args) {
  const invocation = pnpmInvocation(args, process.env.npm_execpath);
  const result = spawnSync(invocation.command, invocation.args, {
    cwd: ROOT,
    stdio: "inherit",
  });
  return result.status ?? 1;
}

function runCommand(label, args) {
  console.log(`\n[mobile-ci] ${label}: ${args.join(" ")}`);
  return runPnpm(args);
}

function runVerification(selection) {
  console.log(`Mobile verification scope: ${selection.scope}`);
  console.log(`Selection reason: ${selection.reason}`);
  console.log(
    `Selected apps: ${selection.apps.length ? selection.apps.join(", ") : "none"}`,
  );
  console.log(
    `Turbo filters: ${selection.filters.length ? selection.filters.join(", ") : "all packages or no app tasks"}`,
  );
  writeGithubOutput(selection);

  let result = runNodeTestFiles();
  if (result !== 0) return result;
  result = runCommand("generated API contract", ["run", "contracts:check"]);
  if (result !== 0) return result;

  if (selection.scope === "docs-only") {
    console.log(
      "Deferred: Expo checks, app lint/typecheck/tests, and web exports are unnecessary for this docs-only change.",
    );
    console.log(
      "Release candidates still use full verification and both Android debug builds.",
    );
    return 0;
  }

  for (const app of selection.apps) {
    const packageName =
      app === "admin" ? "@undugu/admin-mobile" : "@undugu/client-mobile";
    result = runCommand(`${app} Expo dependency compatibility`, [
      "--filter",
      packageName,
      "exec",
      "expo",
      "install",
      "--check",
    ]);
    if (result !== 0) return result;
  }

  const filters = selection.filters.flatMap((filter) => ["--filter", filter]);
  result = runCommand("lint and typecheck", [
    "exec",
    "turbo",
    "run",
    "lint",
    "typecheck",
    "--summarize",
    ...filters,
  ]);
  if (result !== 0) return result;
  result = runCommand("tests", [
    "exec",
    "turbo",
    "run",
    "test",
    "--concurrency=1",
    "--summarize",
    ...filters,
  ]);
  if (result !== 0) return result;
  return runCommand("Expo web export", [
    "exec",
    "turbo",
    "run",
    "build",
    "--concurrency=2",
    "--summarize",
    ...filters,
  ]);
}

function localSelection(target, options) {
  if (target !== "affected") return presetForTarget(target);
  const base = options.base ?? "origin/develop";
  const head = options.head ?? "HEAD";
  const paths = changedPaths(base, head, { includeWorktree: true });
  return selectMobileScope(paths);
}

function verifySelection() {
  const isPullRequest = process.env.GITHUB_EVENT_NAME === "pull_request";
  const selection = selectMobileScope(
    changedPaths(process.env.BASE_SHA, process.env.HEAD_SHA, {
      threeDot: isPullRequest,
    }),
    { releaseCandidate: process.env.MOBILE_RELEASE_CANDIDATE === "true" },
  );
  return runVerification(selection);
}

function parseFlags(values) {
  const flags = {};
  for (let index = 0; index < values.length; index += 1) {
    const value = values[index];
    if (!value.startsWith("--"))
      throw new TypeError(`unexpected argument: ${value}`);
    const [key, inlineValue] = value.slice(2).split("=", 2);
    flags[key] = inlineValue ?? values[++index];
  }
  return flags;
}

function main(argv) {
  const [command, target, ...rest] = argv;
  if (command === "verify") return verifySelection();
  if (command !== "run")
    throw new TypeError(
      "usage: mobile-ci-selection.mjs run <admin|client|shared|affected|full>",
    );
  const flags = parseFlags(rest);
  const selection =
    target === "affected"
      ? localSelection(target, { base: flags.base, head: flags.head })
      : presetForTarget(target);
  return runVerification(selection);
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (error) {
    console.error(`mobile CI selection failed: ${error.message}`);
    process.exitCode = 2;
  }
}
