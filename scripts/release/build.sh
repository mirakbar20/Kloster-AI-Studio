#!/usr/bin/env bash
# Builds the app and its packages. Usage: build.sh <options of tauri build>
# macOS sometimes keeps the new disk image busy for too long ("Resource busy"), and the build ends there.
# Only then it is tried again. What is compiled stays.
set -euo pipefail

log=$(mktemp)
for attempt in 1 2 3; do
  if pnpm --filter @kloster/desktop tauri build --ci "$@" -- --locked 2>&1 | tee "$log"; then exit 0; fi
  if [ "$attempt" = 3 ] || ! grep -q "bundle_dmg.sh" "$log" || ! grep -q "Resource busy" "$log"; then exit 1; fi
  echo "::warning::macOS did not let go of the disk image. Trying again."
  hdiutil detach "/Volumes/Kloster AI Studio" -force || true
  sleep 15
done
