import { invokeDesktop } from "./tauri";

export function isWebAddress(address: string | undefined): address is string {
  return /^https?:\/\//i.test(address ?? "");
}

/** The host shows the address in a system dialog and opens the browser only after a yes. */
export async function openLink(address: string): Promise<void> {
  await invokeDesktop<void>("open_link", { address });
}
