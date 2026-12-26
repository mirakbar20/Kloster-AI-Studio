import { Channel } from "@tauri-apps/api/core";
import type {
  AiEvent,
  ModelCatalog,
  ProviderId,
  ProviderInfo,
  ProviderTestResult,
  StreamRequest,
} from "@kloster/ai-protocol";
import { invokeDesktop, noteCommandProblem } from "@/services/tauri";

export async function listAiProviders(): Promise<ProviderInfo[]> {
  return invokeDesktop<ProviderInfo[]>("list_ai_providers");
}

export async function saveProviderKey(provider: ProviderId, apiKey: string): Promise<void> {
  return invokeDesktop<void>("save_provider_key", { provider, apiKey });
}

export interface OpenrouterSignIn {
  /** Settles when the key is in the OS vault, or when signing in failed or was cancelled. */
  done: Promise<void>;
  cancel: () => Promise<boolean>;
}

export function startOpenrouterSignIn(): OpenrouterSignIn {
  const requestId = crypto.randomUUID();

  return {
    done: invokeDesktop<void>("sign_in_to_openrouter", { requestId }),
    cancel: () => invokeDesktop<boolean>("cancel_stream", { requestId }),
  };
}

export interface SavedBaseUrl {
  baseUrl: string | null;
  /** The stored key belonged to the previous server and was removed from the OS vault. */
  keyRemoved: boolean;
}

export async function saveProviderBaseUrl(
  provider: ProviderId,
  baseUrl: string | null,
): Promise<SavedBaseUrl> {
  return invokeDesktop<SavedBaseUrl>("save_provider_base_url", { provider, baseUrl });
}

export async function removeProviderCredentials(provider: ProviderId): Promise<void> {
  return invokeDesktop<void>("remove_provider_credentials", { provider });
}

export async function testProvider(provider: ProviderId): Promise<ProviderTestResult> {
  return invokeDesktop<ProviderTestResult>("test_provider", { provider });
}

export async function listProviderModels(
  provider: ProviderId,
  refresh = false,
): Promise<ModelCatalog> {
  return invokeDesktop<ModelCatalog>("list_provider_models", { provider, refresh });
}

export interface CompletionStreamHandle {
  requestId: string;
  started: Promise<void>;
  cancel: () => Promise<boolean>;
}

export function startCompletionStream(
  request: StreamRequest,
  onEvent: (event: AiEvent) => void,
): CompletionStreamHandle {
  const requestId = crypto.randomUUID();
  const channel = new Channel<AiEvent>();
  channel.onmessage = (event) => {
    if (event.type === "error") {
      noteCommandProblem("stream_completion", event);
    }
    onEvent(event);
  };

  const started = invokeDesktop<void>("stream_completion", {
    requestId,
    request,
    onEvent: channel,
  });

  return {
    requestId,
    started,
    cancel: () => invokeDesktop<boolean>("cancel_stream", { requestId }),
  };
}
