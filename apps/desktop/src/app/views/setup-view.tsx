import { Loader2 } from "lucide-react";
import { useEffect } from "react";
import { LogoMark } from "@/components/brand/logo-mark";
import { SetupSteps } from "@/components/home/setup-steps";
import { LanguagePicker } from "@/components/settings/language-picker";
import { Button } from "@/components/ui/button";
import { useActiveProject } from "@/hooks/use-projects";
import { useNewYearLook } from "@/hooks/use-new-year-look";
import { useSelectedModelStatus } from "@/hooks/use-selected-model-status";
import { useT } from "@/i18n";
import { describeError } from "@/i18n/errors";
import { useUIStore } from "@/stores/ui-store";

/** What a new person sees first. It closes by itself once a project and a model are in place. */
export function SetupView() {
  const t = useT();
  const { project, isPending, isError, error, refetch } = useActiveProject();
  const model = useSelectedModelStatus();
  const finishSetup = useUIStore((state) => state.finishSetup);
  const newYear = useNewYearLook();
  const ready = project !== null && model.connected;

  useEffect(() => {
    if (ready) {
      finishSetup();
    }
  }, [finishSetup, ready]);

  return (
    <div className="scrollbar-thin h-dvh overflow-y-auto bg-background px-6 pb-12 pt-6 text-foreground">
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <p className="flex items-center gap-3 text-[0.9375rem] font-semibold">
          <LogoMark className="size-7" />
          Kloster
        </p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <LanguagePicker className="max-sm:-ml-3" />
          <Button
            variant="ghost"
            size="lg"
            className="max-sm:-ml-3 max-sm:px-3"
            onClick={finishSetup}
          >
            {t.home.setup.skip}
          </Button>
        </div>
      </header>

      <main className="mx-auto mt-8 max-w-[40rem] sm:mt-12">
        <div className="flex items-end justify-between gap-8">
          <h1 className="text-balance text-2xl font-semibold tracking-tight sm:text-[1.75rem] sm:leading-9">
            {t.home.setup.title}
          </h1>
          <img
            src={newYear ? "/brand/winter/crew.svg" : "/brand/crew.svg"}
            alt=""
            width={newYear ? 226 : 184}
            height="100"
            className="helper -mt-10 shrink-0 max-sm:hidden"
          />
        </div>
        <div className="mt-8">
          {isPending || model.pending || ready ? (
            <p className="flex items-center gap-2 text-sm text-ink-subtle">
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              {t.home.loadingProject}
            </p>
          ) : isError ? (
            <div className="space-y-3">
              <p className="text-sm leading-6 text-danger" role="alert">
                {describeError(error)}
              </p>
              <Button onClick={refetch}>{t.common.tryAgain}</Button>
            </div>
          ) : (
            <SetupSteps project={project} />
          )}
        </div>
      </main>
    </div>
  );
}
