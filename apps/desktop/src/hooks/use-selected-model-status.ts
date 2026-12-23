import { useAiProviders } from "@/hooks/use-ai";
import { useUIStore } from "@/stores/ui-store";

/** Whether the chosen model can be used now, which needs a saved key or address for its service. */
export function useSelectedModelStatus(): {
  name: string | null;
  connected: boolean;
  /** Only the very first check. A later one must not take away what is already on the screen. */
  pending: boolean;
} {
  const providers = useAiProviders();
  const selectedModel = useUIStore((state) => state.selectedModel);

  return {
    name: selectedModel?.displayName ?? null,
    connected:
      selectedModel !== null &&
      (providers.data ?? []).some(
        (provider) => provider.id === selectedModel.provider && provider.configured,
      ),
    pending: providers.isPending && providers.errorUpdateCount === 0,
  };
}
