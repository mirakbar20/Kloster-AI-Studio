import { PACKAGES } from "../../../scripts/release/packages.mjs";
import type { SiteConfig, SystemId } from "./site";

export type DownloadId = "windows" | "macos-arm64" | "macos-x64" | "deb" | "appimage";

const files: { id: DownloadId; system: SystemId; target: string; folder: string }[] = [
  { id: "windows", system: "windows", target: "windows-x64", folder: "nsis" },
  { id: "macos-arm64", system: "macos", target: "macos-arm64", folder: "dmg" },
  { id: "macos-x64", system: "macos", target: "macos-x64", folder: "dmg" },
  { id: "deb", system: "linux", target: "linux-x64", folder: "deb" },
  { id: "appimage", system: "linux", target: "linux-x64", folder: "appimage" },
];

export const SYSTEMS: SystemId[] = ["windows", "macos", "linux"];

export const downloadsOf = (system: SystemId) =>
  files.filter((file) => file.system === system).map(({ id }) => id);

/** Always leads to the newest release, so the site needs no change for a new version. */
export const releaseFile = (site: SiteConfig, name: string) =>
  `${site.repositoryUrl}/releases/latest/download/${name}`;

export function downloadAddress(site: SiteConfig, id: DownloadId): string {
  const { target, folder } = files.find((file) => file.id === id)!;
  const { name } = PACKAGES.find((item) => item.target === target && item.folder === folder)!;

  return releaseFile(site, name);
}
