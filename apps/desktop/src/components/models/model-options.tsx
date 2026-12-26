import type { ModelInfo } from "@kloster/ai-protocol";
import { groupModels, groupTitle } from "@/components/models/group-models";
import { useT } from "@/i18n";
import { formatPrice } from "@/i18n/format";

/** The options of a list of models, in groups when there are many. */
export function ModelOptions({ models }: { models: ModelInfo[] }) {
  const { models: t, kloster } = useT();
  const groups = groupModels(models);
  const priced = (label: string, { taskCost }: ModelInfo) =>
    taskCost == null ? label : `${label} · ≈ ${formatPrice(taskCost)}`;

  if (!groups) {
    return models.map((model) => (
      <option key={model.id} value={model.id}>
        {priced(model.displayName, model)}
      </option>
    ));
  }

  return groups.map((group) => (
    <optgroup key={group.id} label={groupTitle(group, { ...t, forFreeCredits: kloster.freeGroup })}>
      {group.models.map(({ model, label }) => (
        <option key={model.id} value={model.id}>
          {priced(label, model)}
        </option>
      ))}
    </optgroup>
  ));
}
