import { useQuery } from "@tanstack/react-query";
import type { ProviderId } from "@kloster/ai-protocol";
import { listAiProviders, listProviderModels } from "@/services/ai";
import { isDesktopRuntime } from "@/services/tauri";

export const aiKeys = {
  providers: ["ai", "providers"] as const,
  models: (provider: ProviderId) => ["ai", "models", provider] as const,
};

export function useAiProviders() {
  return useQuery({
    queryKey: aiKeys.providers,
    queryFn: listAiProviders,
    enabled: isDesktopRuntime(),
    staleTime: 10_000,
    retry: false,
  });
}

export function useProviderModels(provider: ProviderId | null, enabled = true) {
  return useQuery({
    queryKey: provider ? aiKeys.models(provider) : ["ai", "models", "none"],
    queryFn: () => listProviderModels(provider as ProviderId, false),
    enabled: isDesktopRuntime() && provider !== null && enabled,
    staleTime: 60_000,
    retry: false,
  });
}
