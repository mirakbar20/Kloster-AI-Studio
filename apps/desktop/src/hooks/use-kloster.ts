import type { KlosterAccount, ModelInfo } from "@kloster/ai-protocol";
import { useQuery } from "@tanstack/react-query";
import {
  getKlosterAccount,
  getKlosterOffers,
  getKlosterProfile,
  listKlosterWays,
} from "@/services/kloster";
import { isDesktopRuntime } from "@/services/tauri";

export const klosterAccountKey = ["ai", "kloster", "account"] as const;

export function useKlosterAccount(enabled: boolean, refresh: number | false = false) {
  return useQuery({
    queryKey: klosterAccountKey,
    queryFn: getKlosterAccount,
    enabled: isDesktopRuntime() && enabled,
    staleTime: 10_000,
    refetchInterval: refresh,
    retry: false,
  });
}

/** Name and picture. Without them the email is shown, so a failure is not worth a message. */
export function useKlosterProfile(enabled: boolean) {
  return useQuery({
    // Under the key of the account, so that signing out forgets both.
    queryKey: [...klosterAccountKey, "profile"],
    queryFn: getKlosterProfile,
    enabled: isDesktopRuntime() && enabled,
    staleTime: 5 * 60_000,
    retry: false,
  });
}

/** Without an answer, a code from an email still works. */
export function useKlosterWays() {
  return useQuery({
    queryKey: ["ai", "kloster", "ways"],
    queryFn: listKlosterWays,
    enabled: isDesktopRuntime(),
    staleTime: 60_000,
    retry: false,
  });
}

export function useKlosterOffers(enabled: boolean) {
  return useQuery({
    queryKey: ["ai", "kloster", "offers"],
    queryFn: getKlosterOffers,
    enabled: isDesktopRuntime() && enabled,
    staleTime: 60_000,
    retry: false,
  });
}

/** Free credits work only for the cheap models. */
export function creditsFor(model: ModelInfo | undefined, { credits }: KlosterAccount): number {
  return credits.paid + (model?.freeCredits === false ? 0 : credits.free);
}
