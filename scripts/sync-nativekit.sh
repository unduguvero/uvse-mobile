#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
nativekit_root="${UVSE_NATIVEKIT_DIR:-${repo_root}/../uvse-nativekit}"
version="$(node -e 'console.log(JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8")).version)' "${nativekit_root}/packages/nativekit/package.json")"
archive="uvse-nativekit-${version}.tgz"
source_archive="${nativekit_root}/artifacts/${archive}"
source_sums="${nativekit_root}/artifacts/SHA256SUMS"
vendor_dir="${repo_root}/vendor"

if [[ ! -f "${source_archive}" || ! -f "${source_sums}" ]]; then
  printf 'NativeKit archive or checksum manifest is missing under %s. Build it with `pnpm pack:local` in uvse-nativekit.\n' "${nativekit_root}" >&2
  exit 1
fi

expected_line="$(awk -v name="${archive}" '$2 == name { print; exit }' "${source_sums}")"
if [[ ! "${expected_line}" =~ ^[[:xdigit:]]{64}[[:space:]]+${archive}$ ]]; then
  printf 'No valid checksum entry for %s in %s.\n' "${archive}" "${source_sums}" >&2
  exit 1
fi

mkdir -p "${vendor_dir}"
printf '%s\n' "${expected_line}" | (cd "${nativekit_root}/artifacts" && sha256sum --check --status -)
if [[ -f "${vendor_dir}/${archive}" ]] && ! cmp -s "${source_archive}" "${vendor_dir}/${archive}"; then
  printf 'Refusing to replace immutable NativeKit artifact %s with different bytes.\n' "${archive}" >&2
  exit 1
fi
install -m 0644 "${source_archive}" "${vendor_dir}/${archive}"
sum_temp="$(mktemp "${vendor_dir}/SHA256SUMS.XXXXXX")"
if [[ -f "${vendor_dir}/SHA256SUMS" ]]; then
  awk -v name="${archive}" '$2 != name { print }' "${vendor_dir}/SHA256SUMS" > "${sum_temp}"
fi
printf '%s\n' "${expected_line}" >> "${sum_temp}"
mv "${sum_temp}" "${vendor_dir}/SHA256SUMS"
(cd "${vendor_dir}" && sha256sum --check --strict SHA256SUMS)
printf 'Synced verified NativeKit core archive: %s\n' "${archive}"
