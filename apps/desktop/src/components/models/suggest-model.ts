import type { ModelInfo, ProviderId } from "@kloster/ai-protocol";

const SPECIAL_PURPOSE =
  /audio|realtime|transcribe|tts|image|search|instruct|embed|moderation|live/i;

const GENERAL_FAMILY: Partial<Record<ProviderId, RegExp>> = {
  anthropic: /claude.*sonnet/i,
  // Google gives new keys free use of Flash, but not of every Pro model.
  google: /gemini-[\d.]+-flash(?!-lite)/i,
  // A new account has only free credits, and they work for the cheap models.
  kloster: /^deepseek\/deepseek-v[\d.]+-flash$/i,
  openai: /(^|\/)gpt-\d+(\.\d+)?$/i,
  // A new account has no money, so a paid model would refuse the first question. This entry of the
  // list passes each request to a free model.
  openrouter: /^openrouter\/free$/,
};

function versionOf(id: string): number[] {
  return (id.match(/\d+/g) ?? []).map(Number).filter((part) => part < 1_000);
}

function compareNewest(left: ModelInfo, right: ModelInfo): number {
  const preview = Number(/preview|exp/i.test(left.id)) - Number(/preview|exp/i.test(right.id));

  if (preview !== 0) {
    return preview;
  }

  const [a, b] = [versionOf(left.id), versionOf(right.id)];

  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    const difference = (b[index] ?? -1) - (a[index] ?? -1);

    if (difference !== 0) {
      return difference;
    }
  }

  return left.id.length - right.id.length || left.id.localeCompare(right.id);
}

/**
 * A starting point for someone who does not know the names: the newest general model of the main
 * family, picked only from what the service reported. Null when there is no clear choice.
 */
export function suggestModel(provider: ProviderId, models: ModelInfo[]): ModelInfo | null {
  if (models.length === 1) {
    return models[0];
  }

  const family = GENERAL_FAMILY[provider];

  if (!family) {
    return null;
  }

  return (
    models
      .filter((model) => family.test(model.id) && !SPECIAL_PURPOSE.test(model.id))
      .sort(compareNewest)[0] ?? null
  );
}
