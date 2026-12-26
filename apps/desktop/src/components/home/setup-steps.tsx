import { Check, Loader2 } from "lucide-react";
import type { ReactNode } from "react";
import { ConnectModel } from "@/components/models/connect-model";
import { Button } from "@/components/ui/button";
import { useAddProject } from "@/hooks/use-projects";
import { useAiProviders } from "@/hooks/use-ai";
import { useSelectedModelStatus } from "@/hooks/use-selected-model-status";
import { useT } from "@/i18n";
import { describeError } from "@/i18n/errors";
import { cn } from "@/lib/utils";
import { useUIStore } from "@/stores/ui-store";
import type { Project } from "@/types/project";

type StepState = "done" | "current" | "later";

function Step({
  index,
  state,
  title,
  detail,
  mono = false,
  action,
  children,
}: {
  index: number;
  state: StepState;
  title: string;
  detail: string;
  mono?: boolean;
  action?: ReactNode;
  children?: ReactNode;
}) {
  const t = useT().home.setup;

  return (
    <li aria-current={state === "current" ? "step" : undefined} className="flex gap-4 py-5">
      <span
        className={cn(
          "flex size-7 shrink-0 items-center justify-center rounded-full border text-[0.8125rem] font-medium tabular-nums",
          state === "done" && "border-success text-success",
          state === "current" && "border-foreground text-foreground",
          state === "later" && "border-line-strong text-ink-subtle",
        )}
        aria-hidden="true"
      >
        {state === "done" ? <Check className="size-4 animate-pop" /> : index}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <div className="min-w-0 flex-1 basis-64 pt-0.5">
            <h2 className="text-[0.9375rem] font-semibold leading-6 text-foreground">
              {title}
              {state === "done" ? <span className="sr-only"> ({t.done})</span> : null}
            </h2>
            <p
              className={cn(
                "mt-0.5 break-words leading-6 text-ink-muted",
                mono ? "font-mono text-[0.8125rem]" : "text-sm",
              )}
            >
              {detail}
            </p>
          </div>
          {action}
        </div>
        {children ? <div className="mt-4">{children}</div> : null}
      </div>
    </li>
  );
}

/** The way to the first answer: a folder, a model, a task. Only the next step is open. */
export function SetupSteps({ project }: { project: Project | null }) {
  const t = useT();
  const addProject = useAddProject();
  const setSelectedModel = useUIStore((state) => state.setSelectedModel);
  const model = useSelectedModelStatus();
  const kloster = (useAiProviders().data ?? []).some(({ id }) => id === "kloster");
  const chooseFolder = () => addProject.mutate();
  const spinner = addProject.isPending ? (
    <Loader2 className="animate-spin" aria-hidden="true" />
  ) : null;

  return (
    <ol
      aria-label={t.home.setup.steps}
      className="stagger divide-y divide-line border-y border-line"
    >
      <Step
        index={1}
        state={project ? "done" : "current"}
        title={project ? t.home.setup.folderChosen : t.home.setup.chooseFolder}
        detail={project ? project.rootPath : t.home.setup.chooseFolderDetail}
        mono={project !== null}
        action={
          <Button
            variant={project ? "secondary" : "decision"}
            size="lg"
            disabled={addProject.isPending}
            onClick={chooseFolder}
          >
            {spinner}
            {project ? t.home.setup.changeFolder : t.home.setup.chooseFolderAction}
          </Button>
        }
      >
        {addProject.isError ? (
          <p className="text-sm leading-6 text-danger" role="alert">
            {describeError(addProject.error)}
          </p>
        ) : null}
      </Step>
      <Step
        index={2}
        state={model.connected ? "done" : project ? "current" : "later"}
        title={model.connected ? t.models.connectedTitle : t.models.connectTitle}
        detail={
          model.connected
            ? (model.name ?? "")
            : kloster
              ? t.kloster.connectDetail
              : t.models.connectDetail
        }
        action={
          model.connected ? (
            <Button size="lg" onClick={() => setSelectedModel(null)}>
              {t.models.changeKey}
            </Button>
          ) : null
        }
      >
        {project && !model.connected ? <ConnectModel /> : null}
      </Step>
      <Step
        index={3}
        state="later"
        title={t.home.setup.firstTask}
        detail={t.home.setup.firstTaskDetail}
      />
    </ol>
  );
}
