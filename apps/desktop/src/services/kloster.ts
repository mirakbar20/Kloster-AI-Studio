import type { KlosterAccount, KlosterOffers, KlosterProfile } from "@kloster/ai-protocol";
import { invokeDesktop } from "@/services/tauri";

export async function sendKlosterCode(email: string, language: string): Promise<void> {
  return invokeDesktop<void>("send_kloster_code", { email, language });
}

/** The host keeps the token in the OS vault. It never comes here. */
export async function signInToKloster(email: string, code: string): Promise<void> {
  return invokeDesktop<void>("sign_in_to_kloster", { email, code });
}

/** Companies that can say who a person is, instead of a code from an email. */
export type Way = "google" | "github";

export interface Ways {
  ways: Way[];
  /** Whether a code from an email works too. */
  email: boolean;
}

/** The ones that the server is set up for. */
export async function listKlosterWays(): Promise<Ways> {
  return invokeDesktop<Ways>("list_kloster_ways");
}

export interface KlosterSignIn {
  /** Settles when the token is in the OS vault, or when signing in failed or was cancelled. */
  done: Promise<void>;
  cancel: () => Promise<boolean>;
}

export function startKlosterSignIn(way: Way, language: string): KlosterSignIn {
  const requestId = crypto.randomUUID();

  return {
    done: invokeDesktop<void>("sign_in_to_kloster_in_browser", { requestId, way, language }),
    cancel: () => invokeDesktop<boolean>("cancel_stream", { requestId }),
  };
}

export async function getKlosterAccount(): Promise<KlosterAccount> {
  return invokeDesktop<KlosterAccount>("get_kloster_account");
}

export async function getKlosterProfile(): Promise<KlosterProfile> {
  return invokeDesktop<KlosterProfile>("get_kloster_profile");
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
