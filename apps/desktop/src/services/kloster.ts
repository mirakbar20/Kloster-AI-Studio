import type { KlosterAccount, KlosterOffers } from "@kloster/ai-protocol";
import { invokeDesktop } from "@/services/tauri";

export async function sendKlosterCode(email: string, language: string): Promise<void> {
  return invokeDesktop<void>("send_kloster_code", { email, language });
}

/** The host keeps the token in the OS vault. It never comes here. */
export async function signInToKloster(email: string, code: string): Promise<void> {
  return invokeDesktop<void>("sign_in_to_kloster", { email, code });
}

export async function getKlosterAccount(): Promise<KlosterAccount> {
  return invokeDesktop<KlosterAccount>("get_kloster_account");
}

export async function getKlosterOffers(): Promise<KlosterOffers> {
  return invokeDesktop<KlosterOffers>("get_kloster_offers");
}

/** Opens the page to pay on in the browser. */
export async function buyFromKloster(item: string): Promise<void> {
  return invokeDesktop<void>("buy_from_kloster", { item });
}

/** Opens the page where a plan is ended, a card is changed, and receipts are. */
export async function openKlosterPortal(): Promise<void> {
  return invokeDesktop<void>("open_kloster_portal");
}

/** Deletes the account on the server for good and signs out here. */
export async function deleteKlosterAccount(): Promise<void> {
  return invokeDesktop<void>("delete_kloster_account");
}
