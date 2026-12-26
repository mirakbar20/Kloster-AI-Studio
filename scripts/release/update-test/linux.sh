#!/usr/bin/env bash
# Lets an old version update itself, with real clicks, and looks at what runs afterwards.
# Usage: linux.sh <folder of the old version> <folder of the new version> <new version> <folder for pictures>
set -euo pipefail

old=$(realpath "$1")
new=$(realpath "$2")
version=$3
pictures=$(mkdir -p "$4" && realpath "$4")
here=$(realpath "$(dirname "$0")")
appimage="$HOME/Applications/Kloster.AppImage"

mkdir -p "$(dirname "$appimage")"
cp "$old"/*.AppImage "$appimage"
chmod +x "$appimage"
sudo apt-get install --yes "$old"/*.deb
deb=$(dpkg --listfiles "$(dpkg-deb --field "$old"/*.deb Package)" | grep '^/usr/bin/' | head -1)

node "$here/server.mjs" "$new" "$version" >"$pictures/server.log" 2>&1 &
server=$!
trap 'kill $server 2>/dev/null || true; cat "$pictures/server.log"' EXIT

export APPIMAGE_EXTRACT_AND_RUN=1 HERE="$here" PICTURES="$pictures" VERSION="$version" APPIMAGE_FILE="$appimage" DEB="$deb"
dbus-run-session -- xvfb-run --auto-servernum --server-args="-screen 0 1440x900x24" bash -c '
  set -euo pipefail
  picture() { import -window root "$PICTURES/$1.png"; }
  window() { /usr/bin/python3 "$HERE/press.py" "$@" || { picture failed; exit 1; }; }

  echo "== The .deb only tells about the new version"
  "$DEB" >"$PICTURES/deb.log" 2>&1 &
  app=$!
  window press "Skip for now"
  window press "Update to $VERSION"
  window text "Download the .deb file"
  picture deb
  window absent "Update and restart"
  kill "$app"
  wait "$app" 2>/dev/null || true

  echo "== The AppImage installs it"
  before=$(sha256sum "$APPIMAGE_FILE")
  "$APPIMAGE_FILE" >"$PICTURES/appimage.log" 2>&1 &
  window press "Update to $VERSION"
  window press "Update and restart"
  for _ in $(seq 60); do
    [ "$(sha256sum "$APPIMAGE_FILE")" != "$before" ] && break
    sleep 1
  done
  [ "$(sha256sum "$APPIMAGE_FILE")" != "$before" ] || { picture failed; echo "::error::The file is still the old one."; exit 1; }
  sleep 5
  window press "Settings"
  window press "Updates"
  window text "You have the newest version."
  window press "About Kloster"
  window text "$VERSION"
  picture appimage
'
cmp "$appimage" "$new"/*.AppImage
echo "Everything passed."
