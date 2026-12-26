import type { ReactNode } from "react";
import { ApprovalDemo } from "../components/approval-demo";
import { DownloadChoice } from "../components/download-choice";
import { Container, sectionTitle, textLink } from "../components/layout";
import { NewYearDrift } from "../components/new-year";
import { guidePath, guidesIn } from "../guides";
import { localPath, type Language } from "../languages";
import type { SiteConfig } from "../site";
import { home } from "../text/home";

const helpers = ["ask", "edit", "agent"];

const keyPages = [
  { name: "Claude", address: "https://platform.claude.com/settings/keys" },
  { name: "ChatGPT", address: "https://platform.openai.com/api-keys" },
  { name: "Gemini", address: "https://aistudio.google.com/apikey" },
];

const section = "mt-28 sm:mt-40";
const lead = "text-lg leading-8 text-ink-muted";

/** A large title with its explanation beside it. */
function Heading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div
      data-reveal
      className="grid items-end gap-x-16 gap-y-5 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]"
    >
      <h2 className={`max-w-[18ch] ${sectionTitle}`}>{title}</h2>
      {children ? <p className={`max-w-xl ${lead}`}>{children}</p> : null}
    </div>
  );
}

function Picture({
  file,
  alt,
  wide,
  phone,
  className = "",
  reveal,
}: {
  file: string;
  alt: string;
  wide: [number, number];
  phone: [number, number];
  className?: string;
  reveal?: boolean;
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
        data-reveal={reveal || undefined}
        className={`h-auto w-full ${className}`}
      />
    </picture>
  );
}

function Marker({ children }: { children: string }) {
  return <span className="rounded bg-warning/15 px-1 text-warning">{children}</span>;
}

type Text = (typeof home)[Language];

/** One task from start to end. The orange line parts what the model does from what you decide. */
function Run({ t }: { t: Text["run"] }) {
  return (
    <>
      <ol className="mt-12 border-t border-foreground">
        <li
          aria-hidden="true"
          className="hidden grid-cols-2 font-display text-entry font-bold md:grid"
        >
          <span className="py-4">{t.model}</span>
          <span className="border-l-[3px] border-accent py-4 pl-8">{t.you}</span>
        </li>
        {t.steps.map((step, index) => (
          <li
            key={index}
            data-reveal
            className="grid gap-y-3 border-t border-line-strong py-5 first:border-t-0 md:grid-cols-2 md:py-0"
          >
            <p
              className={`max-w-lg text-lg leading-7 md:py-5 md:pr-8 ${step.model ? "" : "max-md:hidden"}`}
            >
              {step.model ? (
                <>
                  <span className="block text-sm text-ink-muted md:sr-only">{t.model}</span>
                  {step.model}
                </>
              ) : null}
            </p>
            <p
              className={`border-l-[3px] border-accent text-lg font-semibold leading-7 max-md:pl-4 md:py-5 md:pl-8 ${step.you ? "" : "max-md:hidden"}`}
            >
              {step.you ? (
                <>
                  <span className="block text-sm font-normal text-ink-muted md:sr-only">
                    {t.you}
                  </span>
                  {step.you}
                </>
              ) : null}
            </p>
          </li>
        ))}
      </ol>
      <p className="border-t border-foreground pt-5 leading-7 text-ink-muted">{t.autopilot}</p>
    </>
  );
}

/** The roles keep the table a table for screen readers where phones show it as a grid. */
function Modes({ t }: { t: Text["modes"] }) {
  const answer = (allowed: boolean) => (
    <span className={allowed ? "font-semibold" : "text-ink-subtle"}>{allowed ? t.yes : t.no}</span>
  );
  const rows = [
    { label: t.facts.reads, cells: t.list.map((mode) => mode.reads) },
    ...[t.facts.changes, t.facts.commands, t.facts.extensions].map((label) => ({
      label,
      cells: t.list.map((_, index) => answer(index > 0)),
    })),
    { label: t.facts.rounds, cells: t.list.map((mode) => mode.rounds) },
  ];
  const row =
    "grid grid-cols-3 gap-x-4 border-t border-line-strong py-4 md:grid-cols-[minmax(0,3fr)_repeat(3,minmax(0,4fr))] md:gap-x-8";
  const label = "max-md:col-span-3 max-md:pb-1 text-left font-normal text-ink-muted";

  return (
    <table role="table" className="mt-12 block w-full border-b border-foreground leading-6">
      <thead role="rowgroup" className="block">
        <tr role="row" className={`${row} !border-foreground`}>
          <td role="cell" className="max-md:hidden" />
          {t.list.map((mode, index) => (
            <th
              key={mode.name}
              role="columnheader"
              scope="col"
              className="text-left font-display text-[1.5rem] font-bold leading-tight sm:text-[2.25rem]"
            >
              <img
                src={`/brand/${helpers[index]}.svg`}
                data-winter={`/brand/winter/${helpers[index]}.svg`}
                alt=""
                width="96"
                height="96"
                data-reveal
                className="helper mb-3 size-20 object-contain object-left-bottom sm:size-24"
              />
              {mode.name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody role="rowgroup" className="block">
        {rows.map(({ label: name, cells }) => (
          <tr key={name} role="row" data-reveal className={row}>
            <th role="rowheader" scope="row" className={label}>
              {name}
            </th>
            {cells.map((cell, index) => (
              <td key={index} role="cell" className="min-w-0 hyphens-auto break-words">
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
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
      <div className="relative">
        <div
          data-snow
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[75vh] overflow-hidden"
        />
      </div>
      <Container className="relative pt-10 sm:pt-16">
        <div className="grid items-end gap-x-16 gap-y-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
          <h1 className="text-balance font-display text-hero font-extrabold animate-enter">
            {t.title}
          </h1>
          <div className="animate-enter [animation-delay:80ms] lg:pb-3">
            <p className={`max-w-xl ${lead}`}>{t.intro}</p>
            <div className="mt-7">
              <DownloadChoice site={site} language={language} withLink />
            </div>
          </div>
        </div>
        <div className="relative mt-12 animate-enter [animation-delay:160ms] sm:mt-16">
          <NewYearDrift />
          <ApprovalDemo language={language} />
        </div>
      </Container>

      <section className={section}>
        <Container>
          <Heading title={t.run.title}>{t.run.lead}</Heading>
          <Run t={t.run} />
        </Container>
      </section>

      <figure className={`app-window bg-sidebar py-12 text-foreground sm:py-20 ${section}`}>
        <Container>
          <Picture
            file={`${pictures}/app`}
            alt={t.windowAlt}
            reveal
            wide={[2560, 1520]}
            phone={[780, 1760]}
            className="rounded-xl border border-line-strong"
          />
          <figcaption className="mt-4 text-sm text-ink-muted">{t.windowCaption}</figcaption>
        </Container>
      </figure>

      <section className={section}>
        <Container>
          <Heading title={t.modes.title}>{t.modes.lead}</Heading>
          <Modes t={t.modes} />
          <ul className="mt-6 space-y-1 leading-7">
            {t.modes.list.map((mode) => (
              <li key={mode.name}>
                <span className="font-semibold">{mode.name}</span>{" "}
                <span className="text-ink-muted">{mode.example}</span>
              </li>
            ))}
          </ul>
          <p className="mt-6">{link("/guides/ask-edit-or-agent/", t.modes.link)}</p>
        </Container>
      </section>

      <section className={section}>
        <Container>
          <Heading title={t.command.title}>{t.command.lead}</Heading>
          <div
            data-reveal
            className="app-window mt-12 overflow-hidden rounded-xl bg-surface font-mono text-sm text-foreground sm:text-base"
          >
            <div className="border-b border-line-strong px-5 py-6 sm:px-8">
              <p className="font-sans text-sm text-ink-muted">{t.command.cut}</p>
              <p className="mt-3 overflow-hidden text-ellipsis whitespace-nowrap">
                node scripts/check.js …
              </p>
            </div>
            <div className="break-words px-5 py-6 leading-8 sm:px-8">
              <p className="mb-3 font-sans text-sm text-ink-muted">{t.command.whole}</p>
              <p>node</p>
              <p>
                <span className="mr-3 text-ink-subtle">1</span>scripts/check.js
              </p>
              <p>
                <span className="mr-3 text-ink-subtle">2</span>
                <Marker>{t.command.spaces}</Marker>
                <span className="break-all">--upload=https://example.com</span>
              </p>
            </div>
          </div>
          <p className="mt-6">{link("/guides/check-a-command/", t.command.link)}</p>
          <h3 className="mt-16 max-w-[28ch] text-balance font-display text-entry font-bold sm:text-[2.25rem]">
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
          <div className="mt-12 grid border-y border-foreground md:grid-cols-2">
            {[
              { title: t.data.staysTitle, items: t.data.stays, side: "md:pr-8" },
              {
                title: t.data.leavesTitle,
                items: t.data.leaves,
                side: "border-accent max-md:border-t-[3px] md:border-l-[3px] md:pl-8",
              },
            ].map(({ title, items, side }) => (
              <div key={title} data-reveal className={`py-6 ${side}`}>
                <h3 className="font-display text-entry font-bold">{title}</h3>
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

      <section className={section}>
        <Container className="grid gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <div>
            <h2 className={sectionTitle}>{t.start.title}</h2>
            <p className={`mt-5 ${lead}`}>{t.start.lead}</p>
            <ol className="mt-8 space-y-8">
              {t.start.steps.map((step, index) => (
                <li key={step.title} data-reveal className="grid grid-cols-[2.5rem_minmax(0,1fr)]">
                  <span aria-hidden="true" className="font-display text-entry font-bold">
                    {index + 1}
                  </span>
                  <div>
                    <h3 className="font-display text-entry font-bold">{step.title}</h3>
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
          <div
            data-reveal
            className="app-window self-center overflow-hidden rounded-xl bg-background sm:p-6"
          >
            <Picture
              file={`${pictures}/start-2`}
              alt={t.start.alt}
              wide={[1408, 906]}
              phone={[716, 1174]}
            />
          </div>
        </Container>
      </section>

      <section className={section}>
        <Container>
          <Heading title={t.limits.title}>{t.limits.lead}</Heading>
          <dl className="mt-12 grid gap-x-16 border-t border-foreground md:grid-cols-2">
            {limits.map(({ title, text }) => (
              <div key={title} data-reveal className="border-b border-line-strong py-6">
                <dt className="font-display text-entry font-bold">{title}</dt>
                <dd className="mt-2 max-w-xl leading-7 text-ink-muted">{text}</dd>
              </div>
            ))}
          </dl>
        </Container>
      </section>

      <Container className={`grid gap-x-16 gap-y-24 lg:grid-cols-2 ${section}`}>
        <section>
          <h2 className={sectionTitle}>{t.questions.title}</h2>
          <div className="mt-8 divide-y divide-line-strong border-y border-foreground">
            {t.questions.list.map(({ question, answer }) => (
              <details key={question} data-reveal className="group">
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-4 text-lg font-semibold leading-6 [&::-webkit-details-marker]:hidden">
                  {question}
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 16 16"
                    className="size-4 shrink-0 fill-none stroke-current stroke-[1.5] transition-transform duration-150 group-open:rotate-180"
                  >
                    <path d="m3.5 6 4.5 4.5L12.5 6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </summary>
                <p className="max-w-xl animate-fade-in pb-5 leading-7 text-ink-muted">{answer}</p>
              </details>
            ))}
          </div>
        </section>
        <section>
          <h2 className={sectionTitle}>{t.guides.title}</h2>
          <ul className="mt-8 divide-y divide-line-strong border-y border-foreground">
            {guidesIn(language)
              .filter((guide) => guide.topic === "code")
              .map((guide) => (
                <li key={guide.slug} data-reveal>
                  <a
                    className="flex min-h-14 items-center py-4 text-lg font-semibold leading-6 underline-offset-4 hover:underline"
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
    </>
  );
}
