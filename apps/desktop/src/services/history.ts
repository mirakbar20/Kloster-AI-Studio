import { invokeDesktop } from "@/services/tauri";

export type HistoryProtection = "encrypted" | "noPasswordStore" | "notConverted";

export async function getHistoryProtection(): Promise<HistoryProtection> {
  return invokeDesktop<HistoryProtection>("get_history_protection");
}

/** Says whether a file was written. The key never comes to the page. */
export async function saveRecoveryFile(): Promise<boolean> {
  return invokeDesktop<boolean>("save_recovery_file");
}
