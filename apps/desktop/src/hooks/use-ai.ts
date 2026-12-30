import { useQuery } from "@tanstack/react-query";
import type { ProviderId, ProviderInfo } from "@kloster/ai-protocol";
import { listAiProviders, listProviderModels } from "@/services/ai";
import { isDesktopRuntime } from "@/services/tauri";

export const aiKeys = {
  providers: ["ai", "providers"] as const,
  models: (provider: ProviderId) => ["ai", "models", provider] as const,
};

const providersQuery = () => ({
  queryKey: aiKeys.providers,
  queryFn: listAiProviders,
  enabled: isDesktopRuntime(),
  staleTime: 10_000,
  retry: false,
});

const withModels = (providers: ProviderInfo[]) =>
  providers.filter(({ accountOnly }) => !accountOnly);

/** The services that have models. */
export function useAiProviders() {
  return useQuery({ ...providersQuery(), select: withModels });
}

/** Missing in a version of the app that was built without a Kloster server. */
export function useKlosterProvider() {
  return useQuery(providersQuery()).data?.find(({ id }) => id === "kloster");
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
