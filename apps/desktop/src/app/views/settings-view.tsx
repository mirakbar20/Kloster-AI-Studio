import {
  BookOpen,
  CircleHelp,
  CircleUser,
  Download,
  Info,
  KeyRound,
  Plug,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
import { useEffect, useId, useRef, type ReactNode, type RefObject } from "react";
import { ModeTabs } from "@/components/chat/mode-choice";
import { ModelSelector } from "@/components/chat/model-selector";
import { AccountSettings } from "@/components/settings/account-settings";
import { HistoryProtection } from "@/components/settings/history-protection";
import { LanguagePicker } from "@/components/settings/language-picker";
import { McpSettings } from "@/components/settings/mcp-settings";
import { ProblemReport } from "@/components/settings/problem-report";
import { ProviderSettings } from "@/components/settings/provider-settings";
import { SettingRow } from "@/components/settings/setting-row";
import { SkillSettings } from "@/components/settings/skill-settings";
import { UpdateSettings } from "@/components/settings/update-settings";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useAppInfo } from "@/hooks/use-app-info";
import { useKlosterProvider } from "@/hooks/use-ai";
import { useSlidingMark } from "@/hooks/use-sliding-mark";
import { useT } from "@/i18n";
import { isNewYearSeason } from "@/lib/new-year";
import { cn } from "@/lib/utils";
import { REPORT_ADDRESS } from "@/services/problems";
import { isDesktopRuntime } from "@/services/tauri";
import { useUIStore } from "@/stores/ui-store";
import type { SettingsTab } from "@/types/workspace";

function SettingsSection({
  title,
  description,
  level = 2,
  headingRef,
  children,
}: {
  title: string;
  description?: string;
  level?: 2 | 3;
  headingRef?: RefObject<HTMLHeadingElement | null>;
  children: ReactNode;
}) {
  const headingId = useId();

  return (
    <section
      aria-labelledby={headingId}
      className={level === 2 ? "" : "mt-8 border-t border-line pt-6"}
    >
      {level === 2 ? (
        <h2
          ref={headingRef}
          id={headingId}
          tabIndex={-1}
          className="text-[0.9375rem] font-semibold leading-6 text-foreground outline-none"
        >
          {title}
        </h2>
      ) : (
        <h3 id={headingId} className="text-sm font-semibold leading-6 text-foreground">
          {title}
        </h3>
      )}
      {description ? (
        <p className="mt-1 max-w-[36rem] text-sm leading-6 text-ink-muted">{description}</p>
      ) : null}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function SettingsGroup({
  title,
  detail,
  children,
}: {
  title: string;
  detail?: string;
  children: ReactNode;
}) {
  const id = useId();

  return (
    <section
      aria-labelledby={id}
      className="border-t border-line py-6 first:border-t-0 first:pt-0 last:pb-0"
    >
      <h3 id={id} className="text-sm font-semibold leading-6 text-foreground">
        {title}
      </h3>
      {detail ? (
        <p className="mt-1 max-w-[36rem] text-sm leading-6 text-ink-muted">{detail}</p>
      ) : null}
      <div className="mt-3">{children}</div>
    </section>
  );
}

export function SettingsView() {
  const { common, extensions, history, kloster, report, settings: t, updates } = useT();
  const appInfo = useAppInfo();
  const desktop = isDesktopRuntime();
  const klosterProvider = useKlosterProvider();
  const klosterOffered = klosterProvider !== undefined;
  const reduceMotion = useUIStore((state) => state.reduceMotion);
  const setReduceMotion = useUIStore((state) => state.setReduceMotion);
  const newYearLook = useUIStore((state) => state.newYearLook);
  const setNewYearLook = useUIStore((state) => state.setNewYearLook);
  const resetUiPreferences = useUIStore((state) => state.resetUiPreferences);
  const composerMode = useUIStore((state) => state.composerMode);
  const setComposerMode = useUIStore((state) => state.setComposerMode);
  const autoPilot = useUIStore((state) => state.autoPilot !== null);
  const openedSection = useUIStore((state) => state.settingsSection);
  const openSettings = useUIStore((state) => state.openSettings);
  const tabHeading = useRef<HTMLHeadingElement>(null);
  const mounted = useRef(false);

  const tabs: { id: SettingsTab; label: string; icon: typeof SlidersHorizontal }[] = [
    { id: "general", label: t.tabGeneral, icon: SlidersHorizontal },
    ...(klosterOffered
      ? [{ id: "account" as const, label: kloster.account, icon: CircleUser }]
      : []),
    { id: "models", label: t.modelsTitle, icon: KeyRound },
    { id: "mcp", label: extensions.mcpTitle, icon: Plug },
    { id: "skills", label: extensions.skillsTitle, icon: BookOpen },
    { id: "safety", label: t.tabSafety, icon: ShieldCheck },
    ...(desktop ? [{ id: "updates" as const, label: updates.title, icon: Download }] : []),
    { id: "help", label: t.tabHelp, icon: CircleHelp },
    { id: "about", label: t.aboutTitle, icon: Info },
  ];
  const requested = openedSection && tabs.some((item) => item.id === openedSection);
  const activeTab: SettingsTab = requested ? openedSection : "general";
  const tabGroup = useSlidingMark<HTMLDivElement>(activeTab);

  useEffect(() => {
    const shouldFocus = mounted.current || openedSection !== null;
    mounted.current = true;
    if (shouldFocus) {
      tabHeading.current?.focus({ preventScroll: true });
    }
  }, [activeTab, openedSection]);

  const facts = [
    [t.version, appInfo.data?.version ?? __APP_VERSION__],
    [
      t.runsAs,
      appInfo.isPending
        ? t.checking
        : appInfo.data?.runtime === "desktop"
          ? t.desktopApp
          : t.browserPreview,
    ],
    [t.system, appInfo.data?.platform ?? "—"],
    [t.data, t.dataDetail],
  ];

  const shortcuts = [
    ["Ctrl/⌘ + N", t.shortcutNewTask],
    ["Ctrl/⌘ + ,", t.shortcutSettings],
    ["Ctrl/⌘ + B", t.shortcutSidebar],
    ["Ctrl/⌘ + Shift + B", t.shortcutSidePanel],
  ];

  return (
    <div className="scrollbar-thin h-full overflow-y-auto px-4 md:px-8">
      <div className="mx-auto w-full max-w-5xl pb-12 pt-10 md:pt-14">
        <h1 className="mb-8 text-2xl font-semibold tracking-tight text-foreground md:text-[1.75rem] md:leading-9">
          {t.title}
        </h1>

        <div className="md:grid md:grid-cols-[14rem_minmax(0,1fr)] md:gap-8">
          <nav aria-label={t.tabsLabel} className="md:sticky md:top-8 md:self-start">
            <div
              ref={tabGroup}
              className="scrollbar-thin relative flex gap-1 overflow-x-auto border-b border-line pb-2 md:flex-col md:border-b-0 md:border-r md:pb-0 md:pr-4"
            >
              {tabs.map(({ id, label, icon: Icon }) => {
                const active = id === activeTab;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-current={active ? "page" : undefined}
                    onClick={() => openSettings(id)}
                    className={cn(
                      "relative flex shrink-0 items-center gap-2 whitespace-nowrap rounded-md px-3 py-2 text-left text-sm transition-colors first:mt-0 md:mt-0.5",
                      active
                        ? "font-medium text-foreground"
                        : "text-ink-muted hover:bg-white/[0.04] hover:text-foreground",
                    )}
                  >
                    {active ? (
                      <span
                        data-mark
                        aria-hidden="true"
                        className="absolute inset-0 origin-top-left rounded-md bg-white/[0.07]"
                      />
                    ) : null}
                    <Icon className="relative size-3.5 shrink-0" aria-hidden="true" />
                    <span className="relative">{label}</span>
                  </button>
                );
              })}
            </div>
          </nav>

          <div key={activeTab} className="min-w-0 animate-fade-in pt-6 md:pt-0">
            {activeTab === "general" ? (
              <SettingsSection title={t.tabGeneral} headingRef={tabHeading}>
                <SettingsGroup title={t.language} detail={t.languageDetail}>
                  <LanguagePicker className="-ml-3" />
                </SettingsGroup>
                <SettingsGroup title={t.defaultMode} detail={t.defaultModeDetail}>
                  <ModeTabs value={composerMode} onChange={setComposerMode} />
                </SettingsGroup>
                <div className="border-t border-line py-3">
                  <SettingRow title={t.reduceMotion} detail={t.reduceMotionDetail}>
                    <Switch
                      checked={reduceMotion}
                      onCheckedChange={setReduceMotion}
                      aria-label={t.reduceMotion}
                    />
                  </SettingRow>
                  {isNewYearSeason(new Date()) ? (
                    <SettingRow title={t.newYearLook} detail={t.newYearLookDetail}>
                      <Switch
                        checked={newYearLook}
                        onCheckedChange={setNewYearLook}
                        aria-label={t.newYearLook}
                      />
                    </SettingRow>
                  ) : null}
                </div>
                <SettingsGroup title={t.shortcutsTitle}>
                  <dl className="divide-y divide-line">
                    {shortcuts.map(([keys, label]) => (
                      <div key={label} className="flex items-center justify-between gap-4 py-2">
                        <dt className="text-sm text-ink-muted">{label}</dt>
                        <dd className="shrink-0">
                          <kbd className="whitespace-nowrap rounded border border-line-strong bg-white/[0.04] px-1.5 py-0.5 font-mono text-[0.6875rem] text-foreground">
                            {keys}
                          </kbd>
                        </dd>
                      </div>
                    ))}
                  </dl>
                </SettingsGroup>
                <div className="border-t border-line pt-3">
                  <SettingRow title={t.reset} detail={t.resetDetail}>
                    <Button onClick={resetUiPreferences}>{t.resetAction}</Button>
                  </SettingRow>
                </div>
              </SettingsSection>
            ) : null}

            {activeTab === "account" ? (
              <SettingsSection
                title={kloster.account}
                description={
                  klosterProvider?.accountOnly ? kloster.accountOnly.detail : kloster.accountDetail
                }
                headingRef={tabHeading}
              >
                <AccountSettings />
              </SettingsSection>
            ) : null}

            {activeTab === "models" ? (
              <SettingsSection
                title={t.modelsTitle}
                description={t.modelsDetail}
                headingRef={tabHeading}
              >
                <SettingsGroup title={t.currentModel} detail={t.currentModelDetail}>
                  <ModelSelector variant="secondary" />
                </SettingsGroup>
                <div className="border-t border-line pt-6">
                  <ProviderSettings />
                </div>
              </SettingsSection>
            ) : null}

            {activeTab === "mcp" ? (
              <SettingsSection
                title={extensions.mcpTitle}
                description={extensions.mcpDetail}
                headingRef={tabHeading}
              >
                <McpSettings />
              </SettingsSection>
            ) : null}

            {activeTab === "skills" ? (
              <SettingsSection
                title={extensions.skillsTitle}
                description={extensions.skillsDetail}
                headingRef={tabHeading}
              >
                <SkillSettings />
              </SettingsSection>
            ) : null}

            {activeTab === "safety" ? (
              <SettingsSection title={t.tabSafety} headingRef={tabHeading}>
                <SettingsGroup title={t.approvalsTitle}>
                  <dl className="space-y-4">
                    {t.approvals.map(({ title, detail }) => (
                      <div key={title}>
                        <dt className="text-sm font-medium text-foreground">{title}</dt>
                        <dd className="max-w-[36rem] text-sm leading-6 text-ink-muted">{detail}</dd>
                      </div>
                    ))}
                  </dl>
                </SettingsGroup>
                {desktop ? (
                  <SettingsGroup title={history.title}>
                    <HistoryProtection />
                  </SettingsGroup>
                ) : null}
                <SettingsGroup title={t.limitsTitle}>
                  <ul className="space-y-2 text-sm leading-6 text-ink-muted">
                    <li>{t.limitsEdit}</li>
                    <li>{t.limitsAgent}</li>
                  </ul>
                </SettingsGroup>
                <div
                  className={cn(
                    "rounded-lg border px-3 py-2.5 text-sm leading-6",
                    autoPilot
                      ? "border-warning/30 bg-warning/[0.06] text-warning"
                      : "border-line bg-white/[0.02] text-ink-muted",
                  )}
                >
                  {autoPilot ? t.safetyAutopilotOn : t.safetyAutopilotNote}
                </div>
              </SettingsSection>
            ) : null}

            {activeTab === "updates" && desktop ? (
              <SettingsSection
                title={updates.title}
                description={updates.detail}
                headingRef={tabHeading}
              >
                <UpdateSettings />
              </SettingsSection>
            ) : null}

            {activeTab === "help" ? (
              <SettingsSection title={t.tabHelp} headingRef={tabHeading}>
                <SettingsGroup title={t.supportTitle} detail={t.supportDetail}>
                  <a
                    href={`mailto:${REPORT_ADDRESS}`}
                    className="select-all break-words text-sm text-foreground underline decoration-line-strong underline-offset-4 transition-colors hover:decoration-foreground"
                  >
                    {REPORT_ADDRESS}
                  </a>
                </SettingsGroup>
                {desktop ? (
                  <SettingsSection level={3} title={report.title} description={report.detail}>
                    <ProblemReport />
                  </SettingsSection>
                ) : (
                  <p className="mt-8 border-t border-line pt-6 text-sm leading-6 text-ink-muted">
                    {common.desktopOnly}
                  </p>
                )}
                <SettingsGroup title={t.privacyTitle}>
                  <ul className="list-disc space-y-2 pl-5 text-sm leading-6 text-ink-muted">
                    <li>{t.privacyLocal}</li>
                    <li>{t.privacyNoTracking}</li>
                    <li>{t.privacyNetwork}</li>
                    <li>
                      {klosterProvider === undefined
                        ? kloster.networkNothing
                        : klosterProvider.accountOnly
                          ? kloster.networkSignedIn
                          : kloster.privacy}
                    </li>
                  </ul>
                </SettingsGroup>
              </SettingsSection>
            ) : null}

            {activeTab === "about" ? (
              <SettingsSection title={t.aboutTitle} description={t.early} headingRef={tabHeading}>
                <dl className="space-y-2 text-sm leading-6">
                  {facts.map(([term, value]) => (
                    <div key={term} className="flex flex-wrap gap-x-4">
                      <dt className="w-36 shrink-0 text-ink-subtle">{term}</dt>
                      <dd className="min-w-0 flex-1 basis-60 text-foreground">{value}</dd>
                    </div>
                  ))}
                </dl>
              </SettingsSection>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
