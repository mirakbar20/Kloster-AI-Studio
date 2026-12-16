import { ArrowRight, ShieldCheck } from "lucide-react";
import { Composer } from "@/components/chat/composer";
import { Badge } from "@/components/ui/badge";
import { WORKSPACE_MODES } from "@/lib/workspace-config";
import { cn } from "@/lib/utils";
import { useUIStore } from "@/stores/ui-store";

export function HomeView() {
  const setView = useUIStore((state) => state.setView);
  const mode = useUIStore((state) => state.composerMode);
  const setMode = useUIStore((state) => state.setComposerMode);

  return (
    <div className="relative h-full overflow-y-auto scrollbar-thin">
      <div
        className="pointer-events-none absolute inset-0 bg-dotted-grid opacity-30 [mask-image:linear-gradient(to_bottom,black,transparent_65%)]"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[440px] bg-hero-glow"
        aria-hidden="true"
      />

      <div className="relative mx-auto flex min-h-full w-full max-w-3xl flex-col px-6 pb-10 pt-14 md:pt-20">
        <div className="animate-rise">
          <div className="inline-flex items-center gap-2 rounded-full border border-line bg-white/[0.03] px-2.5 py-1 text-2xs text-ink-muted">
            <span className="size-1.5 rounded-full bg-accent" aria-hidden="true" />
            AI coding workspace
            <span className="text-line-strong" aria-hidden="true">
              /
            </span>
            <span className="text-ink-subtle">Preview</span>
          </div>

          <h1 className="mt-5 max-w-2xl text-balance text-[2.5rem] font-semibold leading-[1.05] tracking-[-0.035em] text-foreground md:text-[3.1rem]">
            What are we <span className="text-accent">shipping</span> today?
          </h1>
          <p className="mt-4 max-w-xl text-balance text-[0.9375rem] leading-7 text-ink-muted">
            Describe a task. Kloster studies your project, plans the change, and stops for your
            approval before anything touches disk.
          </p>
        </div>

        <div className="mt-8 animate-rise [animation-delay:40ms]">
          <Composer variant="hero" autoFocus />
        </div>

        <div className="mt-7 grid gap-2.5 sm:grid-cols-3">
          {WORKSPACE_MODES.map((definition) => {
            const Icon = definition.icon;
            const active = mode === definition.id;

            return (
              <button
                key={definition.id}
                type="button"
                aria-pressed={active}
                onClick={() => setMode(definition.id)}
                className={cn(
                  "group rounded-xl border p-3.5 text-left transition-colors",
                  active
                    ? "border-accent/35 bg-accent/[0.055]"
                    : "border-line bg-white/[0.02] hover:border-line-strong hover:bg-white/[0.035]",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={cn(
                      "flex size-8 items-center justify-center rounded-lg border",
                      active
                        ? "border-accent/30 bg-accent/10 text-accent"
                        : "border-line bg-white/[0.03] text-ink-muted",
                    )}
                  >
                    <Icon className="size-4" aria-hidden="true" />
                  </span>
                  <Badge variant={active ? "accent" : "neutral"}>{definition.permission}</Badge>
                </div>
                <span className="mt-3 block text-sm font-semibold text-foreground">
                  {definition.label}
                </span>
                <span className="mt-1 block text-xs leading-5 text-ink-muted">
                  {definition.summary}
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-auto flex flex-col gap-3 border-t border-line pt-6 text-2xs text-ink-subtle sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-center gap-1.5">
            <ShieldCheck className="size-3.5" aria-hidden="true" />
            Local-first. Nothing leaves this device until you connect a provider.
          </p>
          <button
            type="button"
            onClick={() => setView("projects")}
            className="group inline-flex items-center gap-1.5 text-ink-muted transition-colors hover:text-foreground"
          >
            Open a local project
            <ArrowRight
              className="size-3 transition-transform group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </button>
        </div>
      </div>
    </div>
  );
}
