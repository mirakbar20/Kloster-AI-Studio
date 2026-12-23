import { Button } from "@/components/ui/button";
import { SettingRow } from "@/components/settings/setting-row";
import { Switch } from "@/components/ui/switch";
import { useAvailableUpdate, useInstallUpdate, useUpdateInfo } from "@/hooks/use-updates";
import { useT } from "@/i18n";
import { describeError } from "@/i18n/errors";
import { RELEASES_ADDRESS, type AvailableUpdate } from "@/services/updates";
import { useUIStore } from "@/stores/ui-store";

function NewVersion({ update, byHand }: { update: AvailableUpdate; byHand: boolean }) {
  const t = useT().updates;
  const { install, isInstalling, error, percent } = useInstallUpdate();

  return (
    <div className="mt-3 rounded-lg border border-line-strong bg-white/[0.03] p-4">
      <h3 className="text-sm font-semibold text-foreground">{t.available(update.version)}</h3>
      {update.notes ? (
        <details className="mt-2">
          <summary className="w-fit cursor-pointer rounded text-sm text-ink-muted hover:text-foreground">
            {t.whatsNew}
          </summary>
          <p
            tabIndex={0}
            role="region"
            aria-label={t.whatsNew}
            className="scrollbar-thin mt-2 max-h-48 overflow-y-auto whitespace-pre-wrap break-words text-sm leading-6 text-ink-muted"
          >
            {update.notes}
          </p>
        </details>
      ) : null}
      {byHand ? (
        <p className="mt-2 text-sm leading-6 text-ink-muted">
          {t.byHand}{" "}
          <span className="select-all break-words text-foreground">{RELEASES_ADDRESS}</span>
        </p>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          <Button variant="primary" onClick={() => install(update.version)} disabled={isInstalling}>
            {t.install}
          </Button>
          <p role="status" className="min-w-0 flex-1 basis-52 text-sm leading-6 text-ink-muted">
            {!isInstalling
              ? t.installDetail
              : percent === 100
                ? t.installing
                : t.downloading(percent)}
          </p>
        </div>
      )}
      {error ? (
        <p role="alert" className="mt-3 text-sm leading-6 text-danger">
          {describeError(error)}
        </p>
      ) : null}
    </div>
  );
}

export function UpdateSettings() {
  const t = useT().updates;
  const info = useUpdateInfo();
  const update = useAvailableUpdate();
  const { isInstalling } = useInstallUpdate();
  const lookForUpdates = useUIStore((state) => state.lookForUpdates);
  const setLookForUpdates = useUIStore((state) => state.setLookForUpdates);

  if (!info.data) {
    return info.isError ? (
      <p className="text-sm leading-6 text-ink-muted">{describeError(info.error)}</p>
    ) : null;
  }

  if (info.data.mode === "off") {
    return <p className="max-w-[36rem] text-sm leading-6 text-ink-muted">{t.off}</p>;
  }

  const status = update.isFetching
    ? t.checking
    : update.isError
      ? describeError(update.error)
      : update.data
        ? t.current(info.data.currentVersion)
        : update.isSuccess
          ? t.newest
          : t.notChecked;

  return (
    <>
      <div className="-my-3">
        <SettingRow title={t.look} detail={t.lookDetail}>
          <Switch
            checked={lookForUpdates}
            onCheckedChange={setLookForUpdates}
            aria-label={t.look}
          />
        </SettingRow>
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3">
          <p role="status" className="min-w-0 flex-1 basis-52 text-sm leading-6 text-ink-muted">
            {status}
          </p>
          <Button
            onClick={() => void update.refetch()}
            disabled={update.isFetching || isInstalling}
          >
            {t.checkNow}
          </Button>
        </div>
      </div>
      {update.data ? (
        <NewVersion update={update.data} byHand={info.data.mode === "announce"} />
      ) : null}
    </>
  );
}
