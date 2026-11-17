#!/usr/bin/env bash
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
nativekit_root="${UVSE_NATIVEKIT_DIR:-${repo_root}/../uvse-nativekit}"
version="0.2.0-alpha.1"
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
install -m 0644 "${source_archive}" "${vendor_dir}/${archive}"
printf '%s\n' "${expected_line}" > "${vendor_dir}/SHA256SUMS"
(cd "${vendor_dir}" && sha256sum --check --strict SHA256SUMS)
printf 'Synced verified NativeKit core archive: %s\n' "${archive}"
