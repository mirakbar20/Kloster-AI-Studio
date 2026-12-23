// The one list of what a release contains. File names carry no version, so that a link of the form
// releases/latest/download/<name> always leads to the newest installer.
const PRODUCT = "Kloster-AI-Studio";

/** `updater` names the entry of latest.json that the app on that system looks for. */
export const PACKAGES = [
  {
    target: "windows-x64",
    folder: "nsis",
    ending: "-setup.exe",
    name: `${PRODUCT}-windows-x64-setup.exe`,
    updater: "windows-x86_64",
  },
  {
    target: "macos-arm64",
    folder: "dmg",
    ending: ".dmg",
    name: `${PRODUCT}-macos-arm64.dmg`,
  },
  {
    target: "macos-arm64",
    folder: "macos",
    ending: ".app.tar.gz",
    name: `${PRODUCT}-macos-arm64.app.tar.gz`,
    updater: "darwin-aarch64",
    onlyWithUpdates: true,
  },
  {
    target: "macos-x64",
    folder: "dmg",
    ending: ".dmg",
    name: `${PRODUCT}-macos-x64.dmg`,
  },
  {
    target: "macos-x64",
    folder: "macos",
    ending: ".app.tar.gz",
    name: `${PRODUCT}-macos-x64.app.tar.gz`,
    updater: "darwin-x86_64",
    onlyWithUpdates: true,
  },
  {
    target: "linux-x64",
    folder: "appimage",
    ending: ".AppImage",
    name: `${PRODUCT}-linux-x64.AppImage`,
    updater: "linux-x86_64-appimage",
  },
  {
    target: "linux-x64",
    folder: "deb",
    ending: ".deb",
    name: `${PRODUCT}-linux-x64.deb`,
    updater: "linux-x86_64-deb",
  },
];

export const TARGETS = [...new Set(PACKAGES.map(({ target }) => target))];
