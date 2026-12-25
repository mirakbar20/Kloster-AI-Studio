import { useEffect, useId, useRef, type ReactNode } from "react";
import { LanguagePicker } from "@/components/settings/language-picker";
import { AutoPilotControl } from "@/components/chat/auto-pilot-control";
import { ProblemReport } from "@/components/settings/problem-report";
import { ProviderSettings } from "@/components/settings/provider-settings";
import { SettingRow } from "@/components/settings/setting-row";
import { UpdateSettings } from "@/components/settings/update-settings";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useAppInfo } from "@/hooks/use-app-info";
import { useT } from "@/i18n";
import { isDesktopRuntime } from "@/services/tauri";
import { useUIStore } from "@/stores/ui-store";

function SettingsSection({
  title,
  description,
  opened = false,
  children,
}: {
  title: string;
  description?: string;
  /** The person came here for this section. */
  opened?: boolean;
  children: ReactNode;
}) {
  const headingId = useId();
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (opened) {
      heading.current?.scrollIntoView({ block: "start" });
      heading.current?.focus({ preventScroll: true });
    }
  }, [opened]);

  return (
    <section aria-labelledby={headingId} className="border-t border-line py-8">
      <h2
        ref={heading}
        id={headingId}
        tabIndex={opened ? -1 : undefined}
        className="scroll-mt-8 text-[0.9375rem] font-semibold leading-6 text-foreground outline-none"
      >
        {title}
      </h2>
      {description ? (
        <p className="mt-1 max-w-[36rem] text-sm leading-6 text-ink-muted">{description}</p>
      ) : null}
      <div className="mt-4">{children}</div>
    </section>
  );
}

export function SettingsView() {
  const { report, settings: t, updates } = useT();
  const appInfo = useAppInfo();
  const reduceMotion = useUIStore((state) => state.reduceMotion);
  const setReduceMotion = useUIStore((state) => state.setReduceMotion);
  const resetUiPreferences = useUIStore((state) => state.resetUiPreferences);
  const openedSection = useUIStore((state) => state.settingsSection);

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

  return (
    <div className="scrollbar-thin h-full overflow-y-auto px-4 md:px-8">
      <div className="mx-auto w-full max-w-[45rem] pb-12 pt-10 md:pt-14">
        <h1 className="mb-8 text-2xl font-semibold tracking-tight text-foreground md:text-[1.75rem] md:leading-9">
          {t.title}
        </h1>

        <SettingsSection title={t.language} description={t.languageDetail}>
          <LanguagePicker className="-ml-3" />
        </SettingsSection>

        <SettingsSection title={t.modelsTitle} description={t.modelsDetail}>
          <ProviderSettings />
        </SettingsSection>

        <SettingsSection title={t.approvalsTitle}>
          <dl className="space-y-4">
            {t.approvals.map(({ title, detail }) => (
              <div key={title}>
                <dt className="text-sm font-medium text-foreground">{title}</dt>
                <dd className="max-w-[36rem] text-sm leading-6 text-ink-muted">{detail}</dd>
              </div>
            ))}
          </dl>
          <AutoPilotControl className="-ml-3 mt-4" />
        </SettingsSection>

        <SettingsSection title={t.viewTitle}>
          <div className="-my-3">
            <SettingRow title={t.reduceMotion} detail={t.reduceMotionDetail}>
              <Switch
                checked={reduceMotion}
                onCheckedChange={setReduceMotion}
                aria-label={t.reduceMotion}
              />
            </SettingRow>
            <SettingRow title={t.reset} detail={t.resetDetail}>
              <Button onClick={resetUiPreferences}>{t.resetAction}</Button>
            </SettingRow>
          </div>
        </SettingsSection>

        {isDesktopRuntime() ? (
          <SettingsSection
            title={updates.title}
            description={updates.detail}
            opened={openedSection === "updates"}
          >
            <UpdateSettings />
          </SettingsSection>
        ) : null}

        {isDesktopRuntime() ? (
          <SettingsSection title={report.title} description={report.detail}>
            <ProblemReport />
          </SettingsSection>
        ) : null}

        <SettingsSection title={t.aboutTitle} description={t.early}>
          <dl className="space-y-2 text-sm leading-6">
            {facts.map(([term, value]) => (
              <div key={term} className="flex flex-wrap gap-x-4">
                <dt className="w-36 shrink-0 text-ink-subtle">{term}</dt>
                <dd className="min-w-0 flex-1 basis-60 text-foreground">{value}</dd>
              </div>
            ))}
          </dl>
        </SettingsSection>
      </div>
    </div>
  );
}
