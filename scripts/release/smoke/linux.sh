#!/usr/bin/env bash
# Installs, starts, installs again, and removes the Linux packages on a clean computer.
# Usage: linux.sh <folder with the .deb and the .AppImage> <folder for pictures>
set -euo pipefail

packages=$(realpath "$1")
pictures=$(mkdir -p "$2" && realpath "$2")
deb=$(ls "$packages"/*.deb)
appimage=$(ls "$packages"/*.AppImage)
package=$(dpkg-deb --field "$deb" Package)
data="$HOME/.local/share/ai.kloster.studio"

fail() {
  echo "::error::$1"
  exit 1
}

# Starts the app in a session of its own, waits for its window, takes a picture, and closes it.
start_app() {
  local name=$1
  shift
  dbus-run-session -- xvfb-run --auto-servernum --server-args="-screen 0 1440x900x24" \
    bash -c '
      set -euo pipefail
      picture=$1
      shift
      "$@" >"$picture.log" 2>&1 &
      app=$!
      for _ in $(seq 60); do
        window=$(xdotool search --onlyvisible --name "^Kloster AI Studio$" 2>/dev/null | head -1 || true)
        [ -n "$window" ] && break
        kill -0 "$app" 2>/dev/null || { cat "$picture.log"; echo "The app ended by itself."; exit 1; }
        sleep 1
      done
      [ -n "${window:-}" ] || { cat "$picture.log"; echo "No window appeared."; exit 1; }
      sleep 6
      import -window root "$picture.png"
      kill -0 "$app" || { cat "$picture.log"; echo "The app ended after it had started."; exit 1; }
      # An empty window has one or two colours. The first screen has text and buttons in it.
      colours=$(identify -format "%k" "$picture.png")
      echo "$(basename "$picture"): $colours colours"
      [ "$colours" -gt 40 ] || { cat "$picture.log"; echo "The window is empty."; exit 1; }
      kill "$app"
      wait "$app" 2>/dev/null || true
    ' _ "$pictures/$name" "$@" || fail "$name did not start"
}

echo "== Install the .deb"
sudo apt-get install --yes "$deb"
program=$(dpkg --listfiles "$package" | grep '^/usr/bin/' | head -1)
[ -x "$program" ] || fail "The package has no program"
ldd "$program" | grep "not found" && fail "A library is missing"
start_app deb-first "$program"
[ -s "$data/kloster.db" ] || fail "The app did not create its database"

echo "== Install it again over the first one"
created=$(stat --format=%i "$data/kloster.db")
sudo apt-get install --yes --reinstall "$deb"
start_app deb-again "$program"
[ "$(stat --format=%i "$data/kloster.db")" = "$created" ] || fail "The database was replaced"

echo "== Remove it"
sudo apt-get remove --yes "$package"
[ ! -e "$program" ] || fail "The program is still there"
[ -s "$data/kloster.db" ] || fail "Removing the program deleted the tasks of the person"

echo "== Start the AppImage"
chmod +x "$appimage"
start_app appimage env APPIMAGE_EXTRACT_AND_RUN=1 "$appimage"
echo "Everything passed."
