import {
  Database,
  LockKeyhole,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  SquareTerminal,
  Timer,
} from "lucide-react";
import type { ReactNode } from "react";
import { ProviderSettings } from "@/components/settings/provider-settings";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useAppInfo } from "@/hooks/use-app-info";
import { PREVIEW_MILESTONES, type Milestone } from "@/lib/workspace-config";
import { useUIStore } from "@/stores/ui-store";

const MILESTONE_BADGE: Record<
  Milestone["state"],
  { label: string; variant: NonNullable<BadgeProps["variant"]> }
> = {
  preview: { label: "In preview", variant: "neutral" },
  next: { label: "Next", variant: "warning" },
  planned: { label: "Planned", variant: "planned" },
};

const GUARDRAILS = [
  {
    icon: ShieldCheck,
    title: "File writes require review",
    detail: "Every patch is staged as a diff until you accept it.",
  },
  {
    icon: SquareTerminal,
    title: "Commands need approval",
    detail: "Package installs, destructive commands, and network access stay gated.",
  },
  {
    icon: Timer,
    title: "Bounded execution",
    detail: "Step, time, and tool limits stop runaway agent loops.",
  },
  {
    icon: Database,
    title: "Full audit trail",
    detail: "Agent runs, tool calls, and approvals are persisted locally.",
  },
];

function SettingsSection({
  title,
  description,
  badge,
  children,
}: {
  title: string;
  description?: string;
  badge?: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-xl border border-line bg-surface/60 p-5 md:p-6">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-foreground">{title}</h2>
          {badge ? <Badge variant="planned">{badge}</Badge> : null}
        </div>
        {description ? (
          <p className="mt-1 max-w-xl text-xs leading-5 text-ink-muted">{description}</p>
        ) : null}
      </div>
      <div className="mt-5">{children}</div>
    </section>
  );
}

export function SettingsView() {
  const appInfo = useAppInfo();
  const reduceMotion = useUIStore((state) => state.reduceMotion);
  const setReduceMotion = useUIStore((state) => state.setReduceMotion);
  const resetUiPreferences = useUIStore((state) => state.resetUiPreferences);

  const version = appInfo.data?.version ?? __APP_VERSION__;
  const runtime = appInfo.isPending
    ? "Detecting…"
    : appInfo.data?.runtime === "desktop"
      ? "Tauri desktop"
      : "Browser preview";
  const platform = appInfo.data?.platform ?? "—";

  return (
    <div className="h-full overflow-y-auto scrollbar-thin">
      <div className="mx-auto w-full max-w-3xl px-6 py-8 md:px-10">
        <header className="mb-8">
          <p className="text-2xs font-medium uppercase tracking-[0.16em] text-ink-subtle">
            Workspace
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-foreground">Settings</h1>
          <p className="mt-2 text-sm leading-6 text-ink-muted">
            Local preferences, provider connections, and the security boundaries of the agent.
          </p>
        </header>

        <div className="space-y-4 pb-10">
          <SettingsSection
            title="Appearance"
            description="Interface preferences are stored on this device and restore on launch."
          >
            <div className="divide-y divide-line">
              <div className="flex items-center justify-between gap-4 pb-4">
                <div>
                  <p className="text-sm text-foreground">Reduce motion</p>
                  <p className="mt-0.5 text-xs leading-5 text-ink-muted">
                    Minimize transitions and animations across the workspace.
                  </p>
                </div>
                <Switch
                  checked={reduceMotion}
                  onCheckedChange={setReduceMotion}
                  aria-label="Reduce motion"
                />
              </div>

              <div className="flex items-center justify-between gap-4 py-4">
                <div>
                  <p className="text-sm text-foreground">Theme</p>
                  <p className="mt-0.5 text-xs leading-5 text-ink-muted">
                    The 0.1 preview is dark-first. A light theme is planned.
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Badge variant="neutral">Dark</Badge>
                  <Badge variant="planned">Light soon</Badge>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-4">
                <div>
                  <p className="text-sm text-foreground">Reset interface preferences</p>
                  <p className="mt-0.5 text-xs leading-5 text-ink-muted">
                    Restore sidebar, panel, mode, and motion defaults.
                  </p>
                </div>
                <Button variant="secondary" size="sm" onClick={resetUiPreferences}>
                  <RotateCcw aria-hidden="true" />
                  Reset
                </Button>
              </div>
            </div>
          </SettingsSection>

          <SettingsSection
            title="AI providers"
            description="Bring your own API keys. Keys live in the operating system credential vault and are never returned to the renderer, database, or logs."
          >
            <ProviderSettings />
            <p className="mt-3 flex items-start gap-1.5 text-2xs leading-4 text-ink-subtle">
              <LockKeyhole className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              BYOK stays fully local. Managed models through the Kloster backend are a future option
              and are not implemented in this preview.
            </p>
          </SettingsSection>

          <SettingsSection
            title="Agent permissions"
            description="Guardrails are part of the engine design, not optional toggles."
            badge="Active"
          >
            <ul className="space-y-2.5">
              {GUARDRAILS.map((guardrail) => {
                const Icon = guardrail.icon;

                return (
                  <li
                    key={guardrail.title}
                    className="flex items-start gap-3 rounded-lg border border-line bg-white/[0.02] px-3 py-2.5"
                  >
                    <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md border border-line bg-white/[0.03]">
                      <Icon className="size-3.5 text-ink-muted" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-foreground">{guardrail.title}</p>
                      <p className="mt-0.5 text-2xs leading-4 text-ink-subtle">
                        {guardrail.detail}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </SettingsSection>

          <SettingsSection
            title="Preview status"
            description="What is real in this build, and what comes next."
          >
            <ul className="space-y-2">
              {PREVIEW_MILESTONES.map((milestone) => {
                const state = MILESTONE_BADGE[milestone.state];

                return (
                  <li
                    key={milestone.title}
                    className="flex items-start justify-between gap-3 rounded-lg border border-line bg-white/[0.02] px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-foreground">{milestone.title}</p>
                      <p className="mt-0.5 text-2xs leading-4 text-ink-subtle">
                        {milestone.detail}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="text-2xs text-ink-subtle">{milestone.phase}</span>
                      <Badge variant={state.variant}>{state.label}</Badge>
                    </div>
                  </li>
                );
              })}
            </ul>
          </SettingsSection>

          <SettingsSection
            title="About"
            description="Runtime details reported by the application shell."
          >
            <dl className="grid grid-cols-[6.5rem_1fr] gap-x-4 gap-y-2.5 text-xs">
              <dt className="text-ink-subtle">Version</dt>
              <dd className="font-mono text-ink-muted">{version}</dd>
              <dt className="text-ink-subtle">Runtime</dt>
              <dd className="text-ink-muted">{runtime}</dd>
              <dt className="text-ink-subtle">Platform</dt>
              <dd className="text-ink-muted">{platform}</dd>
              <dt className="text-ink-subtle">Stack</dt>
              <dd className="text-ink-muted">Tauri 2 · React · TypeScript</dd>
              <dt className="text-ink-subtle">Data</dt>
              <dd className="text-ink-muted">Local only · no cloud account</dd>
            </dl>
            <div className="mt-4 flex items-start gap-2 rounded-lg border border-dashed border-line-strong px-3 py-2.5 text-2xs leading-5 text-ink-subtle">
              <Sparkles className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              <p>
                Architecture notes live in{" "}
                <span className="font-mono text-ink-muted">docs/architecture.md</span>; agent
                conventions live in <span className="font-mono text-ink-muted">AGENTS.md</span>.
              </p>
            </div>
          </SettingsSection>
        </div>
      </div>
    </div>
  );
}
