import type { ReactNode } from "react";
import { downloadAddress, type DownloadId } from "../downloads";
import { localPath, type Language } from "../languages";
import type { SiteConfig, SystemId } from "../site";
import { download } from "../text/download";
import type { Visitor } from "../visitor";
import { primaryButton, secondaryButton, textLink } from "./layout";
import { titleText } from "./title";

/**
 * The button for the visitor's own system. Every variant is in the page, and `client.ts` shows the
 * one that fits. Without JavaScript, the button leads to the list of all versions.
 */
export function DownloadChoice({
  site,
  language,
  withLink = false,
}: {
  site: SiteConfig;
  language: Language;
  /**
   * For the start page: adds a link to the list of all versions. On a phone, only the button is left,
   * so that the landscape is in the first screen; the header leads to the list.
   */
  withLink?: boolean;
}) {
  const t = download[language];
  const list = localPath(language, "/download/");

  if (site.installers.length === 0) {
    return (
      <div>
        <a className={primaryButton} href={localPath(language, "/guides/build-from-source/")}>
          {t.build}
        </a>
        <p className="mt-4 max-w-md text-[0.9375rem] leading-6 text-ink-muted">{t.unpublished}</p>
      </div>
    );
  }

  const allVersions = withLink ? (
    <a className={`${textLink} max-sm:hidden`} href={list}>
      {t.allVersions}
    </a>
  ) : null;
  const button = (id: DownloadId, style = primaryButton, label = t.buttons[id]) => (
    <a className={style} href={downloadAddress(site, id)}>
      {titleText(label, language)}
    </a>
  );
  const offer = (system: SystemId, buttons: ReactNode, note: string = t.systems[system].needs) =>
    site.installers.includes(system) ? (
      <Offer buttons={buttons} note={note} link={allVersions} />
    ) : (
      <Offer note={t.notYet} link={allVersions} />
    );
  const variants: Record<Visitor, ReactNode> = {
    unknown: withLink ? (
      <a className={primaryButton} href={list}>
        {t.any}
      </a>
    ) : (
      <Offer note={t.chooseBelow} />
    ),
    windows: offer("windows", button("windows")),
    macos: offer(
      "macos",
      <>
        {button("macos-arm64")}
        {button("macos-x64", secondaryButton)}
      </>,
      `${t.systems.macos.needs}${language === "zh" || language === "ja" ? "。" : ". "}${t.whichMac}`,
    ),
    "macos-arm64": offer(
      "macos",
      <>
        {button("macos-arm64")}
        {button("macos-x64", secondaryButton, t.otherMac["macos-x64"])}
      </>,
    ),
    "macos-x64": offer(
      "macos",
      <>
        {button("macos-x64")}
        {button("macos-arm64", secondaryButton, t.otherMac["macos-arm64"])}
      </>,
    ),
    linux: offer(
      "linux",
      <>
        {button("deb")}
        {button("appimage", secondaryButton, t.otherLinux)}
      </>,
    ),
    phone: (
      <>
        <p className={`mb-4 max-w-md leading-7 text-foreground ${withLink ? "max-sm:hidden" : ""}`}>
          {t.phone}
        </p>
        <Offer
          buttons={
            <button
              type="button"
              className={primaryButton}
              data-send-link={localPath(language, "/")}
              data-copied={t.linkCopied}
              data-by-hand={t.linkByHand("")}
            >
              {t.sendLink}
            </button>
          }
          link={allVersions}
        />
        <p role="status" className="mt-3 max-w-md break-words leading-7 text-ink-muted" />
      </>
    ),
  };

  return (
    <div data-download>
      {Object.entries(variants).map(([visitor, content]) => (
        <div key={visitor} data-visitor={visitor} hidden={visitor !== "unknown"}>
          {content}
        </div>
      ))}
    </div>
  );
}

function Offer({ buttons, note, link }: { buttons?: ReactNode; note?: string; link?: ReactNode }) {
  return (
    <>
      {buttons ? <div className="flex flex-wrap items-center gap-3">{buttons}</div> : null}
      {note || link ? (
        <p className="mt-4 flex max-w-xl flex-wrap gap-x-4 gap-y-1 text-[0.9375rem] leading-6 text-ink-muted">
          {note ? <span>{note}</span> : null}
          {link}
        </p>
      ) : null}
    </>
  );
}
