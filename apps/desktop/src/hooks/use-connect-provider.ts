import type { ProviderId } from "@kloster/ai-protocol";
import { useQueryClient } from "@tanstack/react-query";
import { aiKeys } from "@/hooks/use-ai";
import { saveProviderBaseUrl, saveProviderKey, testProvider } from "@/services/ai";

export interface ConnectRequest {
  provider: ProviderId;
  /** Only for a server of one's own. */
  baseUrl?: string;
  /** Goes to the OS vault through Rust. The caller must drop its own copy right after this call. */
  apiKey: string;
}

export type ConnectResult = {
  /** The address changed, so the host removed the key that belonged to the previous server. */
  keyRemoved: boolean;
} & ({ ok: true; modelCount: number } | { ok: false; error: unknown });

/** Saves the address and key, then asks the service for its models to prove that they work. */
export function useConnectProvider(): (request: ConnectRequest) => Promise<ConnectResult> {
  const queryClient = useQueryClient();

  return async ({ provider, baseUrl, apiKey }) => {
    let keyRemoved = false;

    try {
      if (baseUrl !== undefined) {
        const saved = await saveProviderBaseUrl(provider, baseUrl);
        keyRemoved = saved.keyRemoved && !apiKey;
      }

      if (apiKey) {
        await saveProviderKey(provider, apiKey);
      }

      const result = await testProvider(provider);

      return result.ok
        ? { ok: true, modelCount: result.modelCount, keyRemoved }
        : { ok: false, error: result.message, keyRemoved };
    } catch (error) {
      return { ok: false, error, keyRemoved };
    } finally {
      await queryClient.invalidateQueries({ queryKey: aiKeys.providers });
      await queryClient.invalidateQueries({ queryKey: aiKeys.models(provider) });
    }
  };
}
