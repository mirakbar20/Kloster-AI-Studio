import { Fragment, type ReactNode } from "react";
import { SERVICES } from "../../../desktop/src/components/models/services";
import { ApprovalDemo } from "../components/approval-demo";
import { DownloadChoice } from "../components/download-choice";
import { Container, sectionTitle, textLink } from "../components/layout";
import { NewYearDrift } from "../components/new-year";
import { guidePath, guidesIn } from "../guides";
import { localPath, type Language } from "../languages";
import type { SiteConfig } from "../site";
import { home } from "../text/home";

const keyPages = [
  { name: "Claude", address: "https://platform.claude.com/settings/keys" },
  { name: "ChatGPT", address: "https://platform.openai.com/api-keys" },
  { name: "Gemini", address: "https://aistudio.google.com/apikey" },
];

const section = "mt-28 sm:mt-40";
const lead = "leading-7 text-ink-muted";

/** A large title with its explanation beside it. */
function Heading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div
      data-reveal
      className="grid items-end gap-x-16 gap-y-5 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]"
    >
      <h2 className={`max-w-[22ch] ${sectionTitle}`}>{title}</h2>
      {children ? <p className={`max-w-xl ${lead}`}>{children}</p> : null}
    </div>
  );
}

/** The heights of the "Connect a model" pictures, wide and on a phone. The texts differ in length. */
const START_HEIGHT: Record<Language, [number, number]> = {
  en: [906, 1110],
  ru: [946, 1110],
  uz: [946, 1110],
  es: [986, 1110],
  tr: [946, 1110],
  zh: [866, 1174],
  de: [986, 1150],
  fr: [986, 1150],
  pt: [906, 1150],
  ja: [906, 1150],
  ko: [906, 1150],
};

function Picture({
  file,
  alt,
  wide,
  phone,
}: {
  file: string;
  alt: string;
  wide: [number, number];
  phone: [number, number];
}) {
  return (
    <picture>
      <source
        media="(max-width: 639px)"
        srcSet={`${file}-phone.webp`}
        width={phone[0]}
        height={phone[1]}
      />
      <img
        src={`${file}.webp`}
        width={wide[0]}
        height={wide[1]}
        loading="lazy"
        alt={alt}
        className="h-auto w-full"
      />
    </picture>
  );
}

/** A window of the pixel world around a real picture of the app. The bar is only a frame. */
function AppWindow({ children, reveal }: { children: ReactNode; reveal?: boolean }) {
  return (
    <div
      data-reveal={reveal || undefined}
      className="border-4 border-background bg-background shadow-[10px_10px_0_rgb(0_0_0/0.45)]"
    >
      <div
        aria-hidden="true"
        className="flex min-h-10 items-center justify-between gap-4 bg-lime px-3 font-display text-xs uppercase text-background sm:text-[0.8125rem]"
      >
        <span lang="en">Kloster AI Studio</span>
        <svg
          viewBox="0 0 44 10"
          shapeRendering="crispEdges"
          className="h-2.5 w-11 fill-none stroke-current stroke-2"
        >
          <path d="M0 9h10M18 1h8v8h-8zM34 0l10 10M44 0L34 10" />
        </svg>
      </div>
      {children}
    </div>
  );
}

function Marker({ children }: { children: string }) {
  return <span className="bg-warning/15 px-1 text-warning">{children}</span>;
}

type Text = (typeof home)[Language];

/** The day that each command of the terminal turns the world to. */
const TIMES: Partial<Record<string, number>> = { morning: 0, noon: 1, sunset: 2, night: 3 };
const BUTTONS = ["help", "keys", "mcp", "morning", "sunset", "night"];

/** One row for each way to connect a model. The names of the services come from the app itself. */
function Models({ t, link }: { t: Text["models"]; link: ReactNode }) {
  return (
    <section className={section}>
      <Container>
        <Heading title={t.title}>{t.lead}</Heading>
        <ul className="mt-12 divide-y divide-line-strong border-y-2 border-lime">
          {t.list.map((way) => (
            <li
              key={way.name}
              data-reveal
              className="grid gap-x-12 gap-y-5 py-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,4fr)_minmax(0,4fr)]"
            >
              <div>
                <p className="text-sm text-ink-muted">{way.name}</p>
                <h3 className="mt-3 max-w-[24ch] font-display text-[1rem] uppercase leading-[1.6] text-lime sm:text-[1.125rem]">
                  {way.models ?? SERVICES.map(({ name }) => name).join(", ")}
                </h3>
              </div>
              <p className="max-w-xl leading-7">{way.text}</p>
              <dl className="grid grid-cols-[auto_minmax(0,1fr)] content-start gap-x-5 gap-y-1 text-[0.9375rem] leading-7">
                <dt className="text-ink-muted">{t.facts.key}</dt>
                <dd>{way.key}</dd>
                <dt className="text-ink-muted">{t.facts.price}</dt>
                <dd>{way.price}</dd>
              </dl>
            </li>
          ))}
        </ul>
        <p className="mt-6">{link}</p>
      </Container>
    </section>
  );
}

/** The names of the modes run past in giant letters. The cards below say the same in calm ones. */
function Modes({ t, link }: { t: Text["modes"]; link: ReactNode }) {
  const names = t.list.map(({ name }) => `${name}/`).join("");

  return (
    <section data-day="0.9" className="pb-[40vh]">
      <div aria-hidden="true" className="overflow-hidden bg-background pb-3 pt-6">
        <div className="tape flex w-max whitespace-nowrap font-display text-tape uppercase">
          <span>{names}</span>
          <span>{names}</span>
        </div>
      </div>
      <Container>
        <div data-reveal className="mt-[16vh] max-w-2xl bg-background p-6 sm:p-8">
          <h2 className={sectionTitle}>{t.title}</h2>
          <p className="mt-5 leading-7 text-ink-muted">{t.lead}</p>
          <p className="mt-5">{link}</p>
        </div>
        {t.list.map((mode, index) => (
          <article
            key={mode.name}
            data-reveal
            className={`mt-[9vh] flex max-w-md flex-col gap-5 bg-surface p-6 sm:p-8 ${["", "lg:mx-auto", "ml-auto"][index]}`}
          >
            <h3 className="font-display text-[1.125rem] uppercase text-lime">{mode.name}</h3>
            <p className="leading-7">{mode.text}</p>
            <p className="leading-7 text-ink-muted">{mode.example}</p>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 gap-y-1 text-[0.9375rem] leading-6">
              <dt className="text-ink-muted">{t.facts.reads}</dt>
              <dd>{mode.reads}</dd>
              <dt className="text-ink-muted">{t.facts.rounds}</dt>
              <dd>{mode.rounds}</dd>
            </dl>
          </article>
        ))}
      </Container>
    </section>
  );
}

/** Without scripts it is a list of facts. `client/terminal.ts` adds the line for commands. */
function Terminal({ t, motion }: { t: Text["terminal"]; motion: Text["motion"] }) {
  const key =
    "min-h-11 bg-elevated px-4 transition-colors duration-100 hover:bg-lime hover:text-background";

  return (
    <section
      data-sky
      data-day="3"
      className="sky-space flex min-h-[130vh] flex-col justify-center py-28"
    >
      <Container>
        <div data-terminal className="mx-auto max-w-[68rem] border border-lime/50 bg-background">
          <div className="flex justify-between gap-4 bg-elevated px-5 py-3 text-sm text-ink-muted">
            <h2 className="sr-only">{t.title}</h2>
            <span aria-hidden="true">kloster</span>
            <span aria-hidden="true">{t.name}</span>
          </div>
          <div className="grid items-center gap-x-10 gap-y-6 p-5 sm:p-7 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <img
              data-sign
              src="/brand/head.svg"
              alt=""
              width="420"
              height="420"
              className="mx-auto aspect-square h-auto w-full max-w-[17rem] md:max-w-[26rem]"
            />
            <div>
              <p className="font-display text-base uppercase">{t.hello}</p>
              <dl className="mt-5 grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2 text-[0.9375rem] leading-6">
                {t.facts.map(([name, value]) => (
                  <Fragment key={name}>
                    <dt className="font-bold text-lime">{name}</dt>
                    <dd>{value}</dd>
                  </Fragment>
                ))}
              </dl>
            </div>
            <div data-needs-script hidden className="md:col-span-2">
              <div
                data-log
                aria-live="polite"
                className="min-h-[12rem] whitespace-pre-wrap break-words text-[0.9375rem] leading-6 text-ink-muted [&>b]:text-foreground"
              >
                {t.answers.help}
              </div>
              <form className="mt-3 flex items-center gap-3">
                <label htmlFor="command" className="shrink-0 text-lime">
                  <span aria-hidden="true">~/my-project&gt;</span>
                  <span className="sr-only">{t.command}</span>
                </label>
                <input
                  id="command"
                  autoComplete="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  placeholder="help"
                  className="min-h-11 w-full min-w-0 border-b border-lime/50 bg-transparent placeholder:text-ink-subtle"
                />
              </form>
              <div className="mt-4 flex flex-wrap gap-2">
                {BUTTONS.map((name) => (
                  <button key={name} type="button" data-command={name} className={key}>
                    {name}
                  </button>
                ))}
                <MotionButton t={motion} className={key} />
              </div>
            </div>
          </div>
          <div hidden>
            {Object.entries(t.answers).map(([name, answer]) => (
              <p key={name} data-answer={name} data-time={TIMES[name]}>
                {answer}
              </p>
            ))}
          </div>
        </div>
      </Container>
    </section>
  );
}

/** On a phone, the `small` button is only a sign, so that it does not cover the text. */
function MotionButton({
  t,
  className,
  small = false,
}: {
  t: Text["motion"];
  className: string;
  small?: boolean;
}) {
  return (
    <button
      type="button"
      data-motion
      data-stop={t.stop}
      data-start={t.start}
      hidden
      className={className}
    >
      {small ? (
        <svg
          aria-hidden="true"
          viewBox="0 0 12 12"
          shapeRendering="crispEdges"
          className="mx-auto size-4 fill-current sm:hidden"
        >
          <path d="M2 1h3v10H2zM7 1h3v10H7z" className="[[data-still]_&]:hidden" />
          <path d="M3 1h2v2h2v2h2v2H7v2H5v2H3z" className="hidden [[data-still]_&]:inline" />
        </svg>
      ) : null}
      <span data-label className={small ? "max-sm:sr-only" : undefined}>
        {t.stop}
      </span>
    </button>
  );
}

export function HomePage({ site, language }: { site: SiteConfig; language: Language }) {
  const t = home[language];
  const pictures = `/images/${language}`;
  const limits = [
    ...(site.installers.length === 0 ? [t.limits.unpublished] : []),
    ...(site.installers.some((system) => system !== "linux" && !site.signed.includes(system))
      ? [t.limits.unsigned]
      : []),
    ...t.limits.list,
  ];
  const link = (path: string, label: string) => (
    <a className={textLink} href={localPath(language, path)}>
      {label}
    </a>
  );

  return (
    <>
      <div data-world aria-hidden="true" className="world">
        <canvas />
      </div>

      <div data-sky>
        <section data-day="0" className="sky-space relative min-h-[170vh] pb-24 pt-14 lg:pt-24">
          <div
            data-snow
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[75vh] overflow-hidden"
          />
          <Container className="relative">
            <div
              data-above-sky
              className="grid items-start gap-x-10 gap-y-7 lg:grid-cols-[auto_minmax(0,26rem)] lg:justify-between"
            >
              <h1 className="animate-enter font-display text-hero uppercase lg:text-hero-wide">
                {t.title.map((line) => (
                  <span key={line} className="block">
                    {line}{" "}
                  </span>
                ))}
              </h1>
              <div className="animate-enter [animation-delay:80ms] lg:pt-2">
                <p className="leading-7 max-sm:hidden">{t.intro}</p>
                <p className="leading-7 sm:hidden">{t.introShort}</p>
                <div className="mt-5">
                  <DownloadChoice site={site} language={language} withLink />
                </div>
              </div>
            </div>
          </Container>
        </section>
        <Modes t={t.modes} link={link("/guides/ask-edit-or-agent/", t.modes.link)} />
        <div className="pointer-events-none sticky bottom-0 z-10 flex justify-end">
          <MotionButton
            t={t.motion}
            small
            className="pointer-events-auto min-h-11 min-w-11 bg-background sm:px-4 text-sm text-ink-muted transition-colors duration-100 hover:text-lime"
          />
        </div>
      </div>

      <section data-day="2" className="on-lime bg-lime py-20 text-background sm:py-28">
        <Container>
          <div className="grid items-end gap-x-16 gap-y-6 lg:grid-cols-2">
            <h2 className={sectionTitle}>{t.rule.title}</h2>
            <p className="max-w-xl leading-7">{t.rule.lead}</p>
          </div>
          <div className="relative mt-12">
            <NewYearDrift />
            <ApprovalDemo language={language} />
          </div>
        </Container>
      </section>

      <figure data-sky data-day="2.2" className="pb-[22vh] pt-[16vh]">
        <Container>
          <AppWindow reveal>
            <Picture
              file={`${pictures}/app`}
              alt={t.windowAlt}
              wide={[2560, 1520]}
              phone={[780, 1760]}
            />
            <figcaption className="px-4 py-3 text-sm text-ink-muted">{t.windowCaption}</figcaption>
          </AppWindow>
        </Container>
      </figure>

      <div className="paper flow-root pb-28 sm:pb-40">
        <Models t={t.models} link={link("/guides/connect-an-ai-provider/", t.models.link)} />

        <section className={section}>
          <Container>
            <Heading title={t.command.title}>{t.command.lead}</Heading>
            <div
              data-reveal
              className="mt-12 border border-line-strong bg-surface text-sm sm:text-base"
            >
              <div className="border-b border-line-strong px-5 py-6 sm:px-8">
                <p className="text-sm text-ink-muted">{t.command.cut}</p>
                <p className="mt-3 overflow-hidden text-ellipsis whitespace-nowrap">
                  node scripts/check.js …
                </p>
              </div>
              <div className="break-words px-5 py-6 leading-8 sm:px-8">
                <p className="mb-3 text-sm text-ink-muted">{t.command.whole}</p>
                <p>node</p>
                <p className="flex gap-3">
                  <span className="text-ink-subtle">1</span>scripts/check.js
                </p>
                <p className="flex gap-3">
                  <span className="text-ink-subtle">2</span>
                  <span className="min-w-0">
                    <Marker>{t.command.spaces}</Marker>
                    <wbr />
                    --upload=
                    <wbr />
                    https://example.com
                  </span>
                </p>
              </div>
            </div>
            <p className="mt-6">{link("/guides/check-a-command/", t.command.link)}</p>
            <h3 className="mt-16 max-w-[40ch] text-balance text-entry font-bold sm:text-[1.5rem]">
              {t.project.title}
            </h3>
            <div className="mt-5 grid gap-x-16 gap-y-4 leading-7 text-ink-muted md:grid-cols-2">
              <p>{t.project.git}</p>
              <p>{t.project.secrets}</p>
            </div>
            <p className="mt-6">{link("/guides/open-an-unknown-repository/", t.project.link)}</p>
          </Container>
        </section>

        <section className={section}>
          <Container>
            <Heading title={t.data.title}>{t.data.lead}</Heading>
            <div className="mt-12 grid border-y-2 border-lime md:grid-cols-2">
              {[
                { title: t.data.staysTitle, items: t.data.stays, side: "md:pr-8" },
                {
                  title: t.data.leavesTitle,
                  items: t.data.leaves,
                  side: "border-lime max-md:border-t-2 md:border-l-2 md:pl-8",
                },
              ].map(({ title, items, side }) => (
                <div key={title} data-reveal className={`py-6 ${side}`}>
                  <h3 className="text-entry font-bold">{title}</h3>
                  <ul className="mt-4 divide-y divide-line-strong text-lg leading-7">
                    {items.map((item) => (
                      <li key={item} className="py-3">
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <p className="mt-6">{link("/guides/what-leaves-your-computer/", t.data.link)}</p>
          </Container>
        </section>
      </div>

      <Terminal t={t.terminal} motion={t.motion} />

      <div className="paper flow-root pb-28 sm:pb-40">
        <section className="pt-20 sm:pt-28">
          <Container className="grid gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <div>
              <h2 className={sectionTitle}>{t.start.title}</h2>
              <p className={`mt-5 ${lead}`}>{t.start.lead}</p>
              <ol className="mt-8 space-y-8">
                {t.start.steps.map((step, index) => (
                  <li
                    key={step.title}
                    data-reveal
                    className="grid grid-cols-[2.5rem_minmax(0,1fr)]"
                  >
                    <span aria-hidden="true" className="text-entry font-bold">
                      {index + 1}
                    </span>
                    <div>
                      <h3 className="text-entry font-bold">{step.title}</h3>
                      <p className="mt-2 leading-7 text-ink-muted">{step.text}</p>
                      {index === 1 ? (
                        <>
                          <ul className="mt-1 flex flex-wrap gap-x-5">
                            {keyPages.map(({ name, address }) => (
                              <li key={name}>
                                <a
                                  className={`${textLink} inline-flex min-h-11 items-center`}
                                  href={address}
                                >
                                  {name}
                                </a>
                              </li>
                            ))}
                          </ul>
                          <p className="mt-1 leading-7">
                            {link("/guides/connect-an-ai-provider/", t.start.noKey)}
                          </p>
                        </>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ol>
            </div>
            <div className="self-center">
              <AppWindow reveal>
                <Picture
                  file={`${pictures}/start-2`}
                  alt={t.start.alt}
                  wide={[1408, START_HEIGHT[language][0]]}
                  phone={[716, START_HEIGHT[language][1]]}
                />
              </AppWindow>
            </div>
          </Container>
        </section>

        <section className={section}>
          <Container>
            <Heading title={t.limits.title}>{t.limits.lead}</Heading>
            <dl className="mt-12 grid gap-x-16 border-t-2 border-lime md:grid-cols-2">
              {limits.map(({ title, text }) => (
                <div key={title} data-reveal className="border-b border-line-strong py-6">
                  <dt className="text-entry font-bold">{title}</dt>
                  <dd className="mt-2 max-w-xl leading-7 text-ink-muted">{text}</dd>
                </div>
              ))}
            </dl>
          </Container>
        </section>

        <Container className={`grid gap-x-16 gap-y-24 lg:grid-cols-2 ${section}`}>
          <section>
            <h2 className={sectionTitle}>{t.questions.title}</h2>
            <div className="mt-8 divide-y divide-line-strong border-y-2 border-lime">
              {t.questions.list.map(({ question, answer }) => (
                <details key={question} data-reveal className="group">
                  <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-4 text-lg font-semibold leading-6 [&::-webkit-details-marker]:hidden">
                    {question}
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 16 16"
                      className="size-4 shrink-0 fill-none stroke-current stroke-[1.5] transition-transform duration-150 group-open:rotate-180"
                    >
                      <path
                        d="m3.5 6 4.5 4.5L12.5 6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </summary>
                  <p className="max-w-xl animate-fade-in pb-5 leading-7 text-ink-muted">{answer}</p>
                </details>
              ))}
            </div>
          </section>
          <section>
            <h2 className={sectionTitle}>{t.guides.title}</h2>
            <ul className="mt-8 divide-y divide-line-strong border-y-2 border-lime">
              {guidesIn(language)
                .filter((guide) => guide.topic === "code")
                .map((guide) => (
                  <li key={guide.slug} data-reveal>
                    <a
                      className="flex min-h-14 items-center py-4 text-lg font-semibold leading-6 transition-colors duration-100 hover:text-lime"
                      href={localPath(language, guidePath(guide))}
                    >
                      {guide.title}
                    </a>
                  </li>
                ))}
            </ul>
            <p className="mt-6 leading-7 text-ink-muted">
              {t.guides.lead} {link("/guides/", t.guides.all)}
            </p>
          </section>
        </Container>
      </div>

      <section
        id="get"
        className="paper flex min-h-[80vh] flex-col items-center justify-center gap-8 border-t border-line px-5 py-28 text-center"
      >
        <h2 className="max-w-[18ch] text-balance font-display text-section uppercase sm:text-page">
          {t.final.title}
        </h2>
        <a
          className="brace ml-0 text-center text-base sm:text-xl"
          href={localPath(language, "/download/")}
        >
          {t.final.button}
        </a>
        <p className="text-ink-muted">{t.final.systems}</p>
      </section>
    </>
  );
}
