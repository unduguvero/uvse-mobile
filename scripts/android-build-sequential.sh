#!/usr/bin/env bash
set -Eeuo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
target="${1:-}"
mode="debug-arm64"
install_apk=false
shift || true

usage() {
  cat <<'USAGE'
Usage: scripts/android-build-sequential.sh client|admin|all [--debug-arm64|--release-arm64|--release-all-abis] [--install]

Default: sequential arm64 debug APK builds. --install installs each APK with
adb after that app builds; it does not launch the app or claim runtime QA.
--release-all-abis explicitly builds release APKs for armeabi-v7a, arm64-v8a,
x86 and x86_64. Release signing must be reviewed separately.
--release-arm64 builds a standalone arm64-v8a APK for the HTTPS origin in
EXPO_PUBLIC_API_URL. Verify its signer and version against the installed app.
ANDROID_SERIAL selects the device for --install; with no value, exactly one
connected device must be present. The variable is ignored for build selection.
USAGE
}

case "${target}" in
  client|admin) apps=("${target}") ;;
  all) apps=(client admin) ;;
  -h|--help) usage; exit 0 ;;
  *) usage >&2; exit 2 ;;
esac

while (($#)); do
  case "$1" in
    --debug-arm64) mode="debug-arm64" ;;
    --release-arm64) mode="release-arm64" ;;
    --release-all-abis) mode="release-all-abis" ;;
    --install) install_apk=true ;;
    -h|--help) usage; exit 0 ;;
    *) printf 'Unknown option: %s\n' "$1" >&2; usage >&2; exit 2 ;;
  esac
  shift
done

if [[ "${mode}" != "debug-arm64" && "${install_apk}" == true ]]; then
  printf '%s\n' 'Release verification APKs are not installed by this runner.' >&2
  exit 2
fi

if [[ "${mode}" == "release-arm64" ]]; then
  node -e 'const url = new URL(process.env.EXPO_PUBLIC_API_URL); if (url.protocol !== "https:" || url.username || url.password || url.pathname !== "/" || url.search || url.hash) throw new Error("Set EXPO_PUBLIC_API_URL to a bare HTTPS origin");'
  export EXPO_NO_DOTENV=1
fi

build_root="${repo_root}/_local/builds"
log_root="${build_root}/logs"
mkdir -p "${log_root}"
timestamp="$(date -u +%Y%m%dT%H%M%S%NZ)"

memory_snapshot() {
  printf '\n--- %s ---\n' "$1"
  date -u '+%Y-%m-%dT%H:%M:%SZ'
  free -h
  swapon --show
  printf '\n'
}

choose_device() {
  if [[ -n "${ANDROID_SERIAL:-}" ]]; then
    adb -s "${ANDROID_SERIAL}" get-state | grep -qx device || {
      printf 'ANDROID_SERIAL is not an authorized connected device: %s\n' "${ANDROID_SERIAL}" >&2
      return 1
    }
    printf '%s' "${ANDROID_SERIAL}"
    return
  fi
  local -a devices=()
  mapfile -t devices < <(adb devices | awk -F'\t' 'NR > 1 && $2 ~ /^device([[:space:]]|$)/ { print $1 }')
  if ((${#devices[@]} != 1)); then
    printf 'Install requires exactly one connected device or an explicit ANDROID_SERIAL; found %d.\n' "${#devices[@]}" >&2
    return 1
  fi
  printf '%s' "${devices[0]}"
}

device=""
if [[ "${install_apk}" == true ]]; then
  command -v adb >/dev/null || { printf '%s\n' 'adb is required for --install.' >&2; exit 1; }
  device="$(choose_device)"
fi

for app in "${apps[@]}"; do
  app_root="${repo_root}/apps/${app}"
  android_root="${app_root}/android"
  wrapper="${android_root}/gradlew"
  [[ -d "${android_root}" ]] || { printf 'Missing native Android project: %s\n' "${android_root}" >&2; exit 1; }
  [[ -x "${wrapper}" ]] || { printf 'Missing executable Gradle wrapper: %s\n' "${wrapper}" >&2; exit 1; }

  app_id="$(node -e 'const c=require(process.argv[1]); console.log(c.expo.android.package)' "${app_root}/app.json")"
  [[ -n "${app_id}" ]] || { printf 'Missing Android package ID in %s/app.json\n' "${app_root}" >&2; exit 1; }
  workers=2
  if [[ "${mode}" == "debug-arm64" ]]; then
    task=assembleDebug
    gradle_tasks=(":app:${task}")
    variant=debug
    abi=arm64-v8a
    abi_args=(-PreactNativeArchitectures=arm64-v8a)
    apk="${android_root}/app/build/outputs/apk/debug/app-debug.apk"
  else
    task=assembleRelease
    # Gradle can miss Metro sources in sibling workspace packages.
    gradle_tasks=(:app:createBundleReleaseJsAndAssets --rerun ":app:${task}")
    variant=release
    abi=armeabi-v7a,arm64-v8a,x86,x86_64
    abi_args=(-PreactNativeArchitectures=armeabi-v7a,arm64-v8a,x86,x86_64)
    apk="${android_root}/app/build/outputs/apk/release/app-release.apk"
    if [[ "${mode}" == "release-arm64" ]]; then
      abi=arm64-v8a
      abi_args=(-PreactNativeArchitectures=arm64-v8a)
      workers=1
    fi
  fi

  log="${log_root}/uvse-${app}-${variant}-${timestamp}.log"
  resources="${log_root}/uvse-${app}-${variant}-${timestamp}-resources.log"
  artifact="${build_root}/uvse-${app}-${variant}-${timestamp}.apk"
  start_epoch="$(date +%s)"
  memory_snapshot "${app} ${variant} build start" | tee -a "${log}"
  printf 'App: %s\nTask: %s\nABIs: %s\nGradle wrapper: %s\nLog: %s\n' \
    "${app}" "${task}" "${abi}" "${wrapper}" "${log}" | tee -a "${log}"

  (
    cd "${android_root}"
    "${wrapper}" "${gradle_tasks[@]}" "${abi_args[@]}" \
      "--max-workers=${workers}" --no-parallel --no-daemon --console=plain
  ) 2>&1 | tee -a "${log}" &
  gradle_pid=$!
  (
    while kill -0 "${gradle_pid}" 2>/dev/null; do
      date -u '+%Y-%m-%dT%H:%M:%SZ'
      free -h
      swapon --show
      ps -eo pid,comm,rss,%mem --sort=-rss | head -n 10
      sleep 2
    done
  ) >"${resources}" 2>&1 &
  monitor_pid=$!
  status=0
  wait "${gradle_pid}" || status=$?
  kill "${monitor_pid}" 2>/dev/null || true
  wait "${monitor_pid}" 2>/dev/null || true
  cat "${resources}" >> "${log}"
  ((status == 0)) || { printf 'Gradle failed for %s; see %s\n' "${app}" "${log}" >&2; exit "${status}"; }
  [[ -f "${apk}" ]] || { printf 'Gradle reported success but APK is missing: %s\n' "${apk}" >&2; exit 1; }

  if [[ "${variant}" == "release" ]]; then
    bundle="${android_root}/app/build/generated/assets/react/release/index.android.bundle"
    [[ -s "${bundle}" ]] || { printf 'Fresh release bundle is missing: %s\n' "${bundle}" >&2; exit 1; }
    built_bundle_sha="$(sha256sum "${bundle}" | awk '{print $1}')"
    packaged_bundle_sha="$(unzip -p "${apk}" assets/index.android.bundle | sha256sum | awk '{print $1}')"
    [[ "${built_bundle_sha}" == "${packaged_bundle_sha}" ]] || {
      printf 'The signed APK does not contain the freshly generated bundle for %s.\n' "${app}" >&2
      exit 1
    }
    printf 'Embedded bundle SHA-256: %s\n' "${packaged_bundle_sha}" | tee -a "${log}"
  fi

  cp --update=none "${apk}" "${artifact}"
  apk_sha="$(sha256sum "${artifact}" | awk '{print $1}')"
  duration="$(( $(date +%s) - start_epoch ))"
  memory_snapshot "${app} ${variant} build complete" | tee -a "${log}"
  printf 'BUILD SUCCESSFUL\nDuration seconds: %s\nAPK: %s\nSHA-256: %s\n' \
    "${duration}" "${artifact}" "${apk_sha}" | tee -a "${log}"

  if [[ "${install_apk}" == true ]]; then
    adb -s "${device}" install -r "${artifact}" | tee -a "${log}"
    printf 'Installed on device: %s\nApp ID: %s\nRuntime launch/logcat QA: not performed by this runner.\n' \
      "${device}" "${app_id}" | tee -a "${log}"
  fi
done
