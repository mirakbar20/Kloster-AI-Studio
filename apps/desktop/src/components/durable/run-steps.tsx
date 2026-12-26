import { Check, X } from "lucide-react";
import { readToolStep, type ToolStep } from "@/components/durable/timeline-text";
import { useT } from "@/i18n";
import type { TimelineItem } from "@/types/durable-agent";

const MAX_STEPS = 5;
const MAX_SUBJECTS = 6;

interface StepGroup {
  key: string;
  kind: ToolStep["kind"];
  failed: boolean;
  count: number;
  subjects: string[];
}

/** Neighbouring steps of one kind become one line, such as three files read in a row. */
function groupSteps(activity: TimelineItem[]): StepGroup[] {
  const groups: StepGroup[] = [];

  for (const item of activity) {
    const step = item.kind === "tool" ? readToolStep(item.title) : null;

    if (!step) {
      continue;
    }

    const failed = item.status === "error";
    const last = groups.at(-1);

    if (last?.kind === step.kind && last.failed === failed) {
      last.count += 1;

      if (step.subject && !last.subjects.includes(step.subject)) {
        last.subjects.push(step.subject);
      }
    } else {
      groups.push({
        key: item.id,
        kind: step.kind,
        failed,
        count: 1,
        subjects: step.subject ? [step.subject] : [],
      });
    }
  }

  return groups;
}

export function RunSteps({ activity }: { activity: TimelineItem[] }) {
  const { extensions, run: t } = useT();
  const groups = groupSteps(activity).slice(-MAX_STEPS);

  if (groups.length === 0) {
    return null;
  }

  const title = ({ kind, count, subjects }: StepGroup) => {
    switch (kind) {
      case "read":
        return t.steps.read(Math.max(1, subjects.length));
      case "looked":
        return t.steps.looked(Math.max(1, subjects.length));
      case "searched":
        return t.steps.searched(count);
      case "skill":
        return extensions.skillsRead;
      case "tool":
        return extensions.toolsRead;
      case "project":
        return t.steps.project;
    }
  };

  return (
    <ol aria-label={t.stepsLabel} className="space-y-2">
      {groups.map((group) => {
        const hidden = group.subjects.length - MAX_SUBJECTS;

        return (
          <li key={group.key} className="flex animate-rise items-start gap-3">
            {group.failed ? (
              <X className="mt-0.5 size-4 shrink-0 animate-pop text-danger" aria-hidden="true" />
            ) : (
              <Check
                className="mt-0.5 size-4 shrink-0 animate-pop text-success"
                aria-hidden="true"
              />
            )}
            <div className="min-w-0 text-sm leading-5">
              <p className="text-foreground">
                {title(group)}
                {group.failed ? <span className="text-danger"> ({t.mark.error})</span> : null}
              </p>
              {group.subjects.length > 0 ? (
                <p className="break-words font-mono text-xs leading-5 text-ink-muted">
                  {group.subjects.slice(0, MAX_SUBJECTS).join(", ")}
                  {hidden > 0 ? ` +${hidden}` : ""}
                </p>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
