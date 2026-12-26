import type { ModelInfo } from "@kloster/ai-protocol";

/** A longer list is shown in groups, so that a name can be found without reading all of it. */
const LONG_LIST = 60;

export interface ModelGroup {
  id: string;
  /** The company, or null for the groups that the interface names itself. */
  maker: string | null;
  models: { model: ModelInfo; label: string }[];
}

function isFree({ id, freeCredits }: ModelInfo): boolean {
  return freeCredits === true || id.endsWith(":free") || id === "openrouter/free";
}

function splitName(model: ModelInfo): { maker: string | null; label: string } {
  const [maker, ...rest] = model.displayName.split(": ");

  if (rest.length > 0) {
    return { maker, label: rest.join(": ") };
  }

  return {
    maker: model.id.startsWith("openrouter/") ? "OpenRouter" : null,
    label: model.displayName,
  };
}

/**
 * The models of a service that sells those of many companies: the free ones first, then by company,
 * then the ones without a company. Null when the list is short enough to be shown as it is.
 */
export function groupModels(models: ModelInfo[]): ModelGroup[] | null {
  if (models.length <= LONG_LIST) {
    return null;
  }

  const free: ModelGroup = { id: "free", maker: null, models: [] };
  const other: ModelGroup = { id: "other", maker: null, models: [] };
  const makers = new Map<string, ModelGroup>();

  for (const model of models) {
    if (isFree(model)) {
      free.models.push({ model, label: model.displayName });
      continue;
    }

    const { maker, label } = splitName(model);

    if (!maker) {
      other.models.push({ model, label });
      continue;
    }

    const group = makers.get(maker) ?? { id: `maker:${maker}`, maker, models: [] };
    group.models.push({ model, label });
    makers.set(maker, group);
  }

  const groups = [
    free,
    ...[...makers.values()].sort((a, b) => a.id.localeCompare(b.id, "en")),
    other,
  ].filter((group) => group.models.length > 0);

  return groups.length > 1 ? groups : null;
}

export function groupTitle(
  group: ModelGroup,
  titles: { freeModels: string; otherModels: string; forFreeCredits: string },
): string {
  if (group.models.some(({ model }) => model.freeCredits)) {
    return titles.forFreeCredits;
  }

  return group.maker ?? (group.id === "free" ? titles.freeModels : titles.otherModels);
}
