import type { ModelInfo } from "@kloster/ai-protocol";
import { groupModels, groupTitle } from "@/components/models/group-models";
import { useT } from "@/i18n";
import { formatRate } from "@/i18n/format";

/** The options of a list of models, in groups when there are many. */
export function ModelOptions({ models }: { models: ModelInfo[] }) {
  const { models: t, kloster } = useT();
  const groups = groupModels(models);
  const rated = (label: string, { taskCost }: ModelInfo) =>
    taskCost == null ? label : `${label} · ${formatRate(taskCost)}`;

  if (!groups) {
    return models.map((model) => (
      <option key={model.id} value={model.id}>
        {rated(model.displayName, model)}
      </option>
    ));
  }

  return groups.map((group) => (
    <optgroup key={group.id} label={groupTitle(group, { ...t, forFreeCredits: kloster.freeGroup })}>
      {group.models.map(({ model, label }) => (
        <option key={model.id} value={model.id}>
          {rated(label, model)}
        </option>
      ))}
    </optgroup>
  ));
}
