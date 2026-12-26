import type { ModelInfo, ReasoningLevel } from "@kloster/ai-protocol";

/** The chosen level, or the one the model uses by itself when nothing or something unknown is chosen. */
export function reasoningLevelOf(
  model: ModelInfo | undefined,
  chosen: ReasoningLevel | undefined,
): ReasoningLevel | null {
  const reasoning = model?.reasoning;

  if (!reasoning) {
    return null;
  }

  return reasoning.levels.some(({ level }) => level === chosen)
    ? (chosen ?? null)
    : reasoning.standard;
}

/** What a usual task costs with the chosen level, in micro-dollars. */
export function taskCostOf(
  model: ModelInfo | undefined,
  chosen: ReasoningLevel | undefined,
): number | null {
  const level = reasoningLevelOf(model, chosen);
  const cost = model?.reasoning?.levels.find((entry) => entry.level === level)?.taskCost;
  return cost ?? model?.taskCost ?? null;
}
