#!/usr/bin/env bash
# Lets an old version update itself, with real clicks, and looks at what runs afterwards.
# Usage: macos.sh <folder of the old version> <folder of the new version> <new version> <folder for pictures>
set -euo pipefail

version=$3
mkdir -p "$4"
pictures=$4
here=$(cd "$(dirname "$0")" && pwd)
app="/Applications/Kloster AI Studio.app"
data="$HOME/Library/Application Support/ai.kloster.studio"
# macOS cuts the names of processes after 16 letters, so the whole path is looked for.
process="^$app/Contents/MacOS/kloster-ai-studio"

window() {
  osascript "$here/press.applescript" "$@" || {
    screencapture -x "$pictures/failed.png" || true
    exit 1
  }
}
installed() { defaults read "$app/Contents/Info" CFBundleShortVersionString; }

node "$here/server.mjs" "$2" "$version" >"$pictures/server.log" 2>&1 &
server=$!
trap 'kill $server 2>/dev/null || true; cat "$pictures/server.log"' EXIT

volume=$(mktemp -d)
hdiutil attach "$1"/*.dmg -nobrowse -readonly -mountpoint "$volume" >/dev/null
ditto "$volume/Kloster AI Studio.app" "$app"
hdiutil detach "$volume" >/dev/null
echo "Installed: $(installed)"

open "$app"
window press "Skip for now"
window press "Update to $version"
screencapture -x "$pictures/before.png" || true
created=$(stat -f %i "$data/kloster.db")
old=$(pgrep -f "$process")
window press "Update and restart"

for _ in $(seq 60); do
  now=$(pgrep -f "$process" || true)
  [ "$(installed)" = "$version" ] && [ -n "$now" ] && [ "$now" != "$old" ] && break
  sleep 1
done
[ "$(installed)" = "$version" ] || { screencapture -x "$pictures/failed.png"; echo "::error::The new version was not installed."; exit 1; }
[ -n "$now" ] && [ "$now" != "$old" ] || { echo "::error::The new version did not open by itself."; exit 1; }
codesign --verify --deep --strict "$app"
window press "Settings"
window press "Updates"
window text "You have the newest version."
window press "About Kloster"
window text "$version"
screencapture -x "$pictures/after.png" || true
[ "$(stat -f %i "$data/kloster.db")" = "$created" ] || { echo "::error::The database was replaced."; exit 1; }
echo "Everything passed."
