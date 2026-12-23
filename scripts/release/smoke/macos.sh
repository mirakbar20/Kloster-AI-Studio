#!/usr/bin/env bash
# Installs, starts, installs again, and removes the macOS app on a clean computer.
# Usage: macos.sh <folder with the .dmg> <folder for pictures>
set -euo pipefail

dmg=$(ls "$1"/*.dmg)
mkdir -p "$2"
pictures=$2
app="/Applications/Kloster AI Studio.app"
data="$HOME/Library/Application Support/ai.kloster.studio"
# macOS cuts the names of processes after 16 letters, so the whole path is looked for.
process="^$app/Contents/MacOS/kloster-ai-studio"

fail() {
  echo "::error::$1"
  exit 1
}

install_app() {
  local volume
  volume=$(mktemp -d)
  hdiutil attach "$dmg" -nobrowse -readonly -mountpoint "$volume" >/dev/null
  rm -rf "$app"
  ditto "$volume/Kloster AI Studio.app" "$app"
  hdiutil detach "$volume" >/dev/null
}

start_app() {
  open "$app"
  for _ in $(seq 60); do
    [ -s "$data/kloster.db" ] && pgrep -f "$process" >/dev/null && break
    sleep 1
  done
  sleep 8
  pgrep -f "$process" >/dev/null || fail "$1: the app is not running"
  [ -s "$data/kloster.db" ] || fail "$1: the app did not create its database"
  # The web view runs in processes of its own. Without them the window stays empty.
  pgrep -f "com.apple.WebKit.WebContent" >/dev/null || fail "$1: the window has no content"
  screencapture -x "$pictures/$1.png" || echo "No picture could be taken."
  osascript -e 'quit app "Kloster AI Studio"' || pkill -f "$process"
  for _ in $(seq 20); do
    pgrep -f "$process" >/dev/null || return 0
    sleep 1
  done
  fail "$1: the app did not close"
}

echo "== Install"
install_app
codesign --verify --deep --strict --verbose=2 "$app"
codesign --display --verbose=2 "$app" 2>&1 | grep -E "Signature|Authority|TeamIdentifier" || true
spctl --assess --type execute --verbose "$app" 2>&1 || echo "Not notarized: macOS will ask the person first."
lipo -archs "$app/Contents/MacOS/kloster-ai-studio"
start_app first

echo "== Install it again over the first one"
created=$(stat -f %i "$data/kloster.db")
install_app
start_app again
[ "$(stat -f %i "$data/kloster.db")" = "$created" ] || fail "The database was replaced"

echo "== Remove it"
rm -rf "$app"
[ -s "$data/kloster.db" ] || fail "Removing the program deleted the tasks of the person"
echo "Everything passed."
