import { Channel } from "@tauri-apps/api/core";
import { invokeDesktop } from "@/services/tauri";

/** `announce`: the app says that a new version exists, and the person installs the package. */
export type UpdateMode = "off" | "announce" | "install";

export interface UpdateInfo {
  mode: UpdateMode;
  currentVersion: string;
}

export interface AvailableUpdate {
  version: string;
  notes: string | null;
}

export interface UpdateProgress {
  percent: number | null;
}

export const RELEASES_ADDRESS = "github.com/mirakbar20/Kloster-AI-Studio/releases/latest";

export async function getUpdateInfo(): Promise<UpdateInfo> {
  return invokeDesktop<UpdateInfo>("get_update_info");
}

export async function checkForUpdate(): Promise<AvailableUpdate | null> {
  return invokeDesktop<AvailableUpdate | null>("check_for_update");
}

/** Resolves only in rare cases: after a successful update, the app closes and opens again. */
export async function installUpdate(
  version: string,
  onProgress: (progress: UpdateProgress) => void,
): Promise<void> {
  const channel = new Channel<UpdateProgress>();
  channel.onmessage = onProgress;

  return invokeDesktop<void>("install_update", { version, onProgress: channel });
}
