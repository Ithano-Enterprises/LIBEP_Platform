#!/usr/bin/env bash
# Checks tool availability and that versions match the CI pins.
# Never starts/resets a database or prints keys.
# A tool's own --version command may initialize its local CLI configuration.
set -u
root="$(cd "$(dirname "$0")/.." && pwd)"
workflow="$root/.github/workflows/db-migrations.yml"
missing=0

# Pins are read from the CI workflow so there is one source of truth.
pin_after() {
  # Print the first version value following the given setup action in the workflow.
  awk -v action="$1" '
    index($0, action) { found = 1; next }
    found && /(deno-)?version:/ { sub(/.*version:[[:space:]]*/, ""); sub(/^v/, ""); print; exit }
  ' "$workflow" 2>/dev/null
}
deno_pin="$(pin_after denoland/setup-deno)"
supabase_pin="$(pin_after supabase/setup-cli)"
if [ -z "$deno_pin" ] || [ -z "$supabase_pin" ]; then
  echo "Cannot read pinned Deno/Supabase CLI versions from $workflow."
  missing=1
fi

check_tool() {
  local name="$1" executable="$2" variable="$3" pin="$4" output version
  if ! command -v "$executable" >/dev/null 2>&1; then
    echo "Missing: $name. Install it on PATH or set $variable to its executable."
    missing=1
    return
  fi
  if ! output="$("$executable" --version 2>/dev/null)"; then
    echo "Cannot run $name. Check its executable and local configuration permissions."
    missing=1
    return
  fi
  # First dotted version number in the output, e.g. "deno 2.9.6 (stable, ...)".
  version="$(printf '%s\n' "$output" | grep -Eo '[0-9]+\.[0-9]+\.[0-9]+' | head -n 1)"
  if [ -z "$pin" ]; then
    echo "$name $version (pin unknown)"
  elif [ "$version" = "$pin" ]; then
    echo "$name $version matches CI pin."
  else
    echo "Wrong version: $name ${version:-unknown}; CI pins $pin."
    missing=1
  fi
}
check_tool deno "${DENO_BIN:-deno}" DENO_BIN "$deno_pin"
check_tool supabase "${SUPABASE_BIN:-supabase}" SUPABASE_BIN "$supabase_pin"

docker_bin="${DOCKER_BIN:-docker}"
if ! command -v "$docker_bin" >/dev/null 2>&1; then
  echo "Missing: docker. Install it on PATH or set DOCKER_BIN to its executable."
  missing=1
elif server="$("$docker_bin" version --format '{{.Server.Version}}' 2>/dev/null)" && [ -n "$server" ]; then
  echo "Docker daemon is available (server $server)."
else
  echo 'Docker daemon is unavailable. Start Docker before local database tests.'
  missing=1
fi
exit "$missing"
