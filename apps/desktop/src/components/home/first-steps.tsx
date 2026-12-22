import { Check, Loader2 } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface FirstStepsProps {
  hasModel: boolean;
  addingProject: boolean;
  onChooseFolder: () => void;
  onConnectModel: () => void;
}

function Step({
  index,
  title,
  detail,
  done = false,
  current = false,
  children,
}: {
  index: number;
  title: string;
  detail: string;
  done?: boolean;
  current?: boolean;
  children?: ReactNode;
}) {
  return (
    <li
      aria-current={current ? "step" : undefined}
      className="flex flex-wrap items-center gap-x-4 gap-y-3 py-4"
    >
      <span
        className={cn(
          "flex size-7 shrink-0 items-center justify-center rounded-full border text-xs tabular-nums",
          done
            ? "border-success/40 text-success"
            : current
              ? "border-foreground text-foreground"
              : "border-line-strong text-ink-subtle",
        )}
        aria-hidden="true"
      >
        {done ? <Check className="size-3.5" /> : index}
      </span>
      <div className="min-w-0 flex-1 basis-52">
        <p className="text-sm font-medium text-foreground">
          {title}
          {done ? <span className="sr-only"> (done)</span> : null}
        </p>
        <p className="mt-0.5 text-sm leading-6 text-ink-muted">{detail}</p>
      </div>
      {children}
    </li>
  );
}

/** Shown in place of the composer until there is a project folder to work in. */
export function FirstSteps({
  hasModel,
  addingProject,
  onChooseFolder,
  onConnectModel,
}: FirstStepsProps) {
  return (
    <ol aria-label="First steps" className="divide-y divide-line border-y border-line">
      <Step
        index={1}
        title="Choose a project folder"
        detail="Kloster's file tools can only reach this folder."
        current
      >
        <Button variant="primary" disabled={addingProject} onClick={onChooseFolder}>
          {addingProject ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
          Choose folder
        </Button>
      </Step>
      <Step
        index={2}
        title="Connect a model"
        detail="Add your own provider key. It is kept in your system's credential vault."
        done={hasModel}
      >
        {hasModel ? null : (
          <Button variant="secondary" onClick={onConnectModel}>
            Add a key
          </Button>
        )}
      </Step>
      <Step
        index={3}
        title="Write your first task"
        detail="Kloster shows every change and waits for your approval before it touches a file."
      />
    </ol>
  );
}
