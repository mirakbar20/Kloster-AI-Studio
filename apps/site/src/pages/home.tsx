import type { ReactNode } from "react";
import { ApprovalDemo } from "../components/approval-demo";
import { DownloadChoice } from "../components/download-choice";
import { Container, textLink } from "../components/layout";
import { guidePath, guidesIn } from "../guides";
import { localPath, type Language } from "../languages";
import type { SiteConfig } from "../site";
import { home } from "../text/home";

const keyPages = [
  { name: "Claude", address: "https://platform.claude.com/settings/keys" },
  { name: "ChatGPT", address: "https://platform.openai.com/api-keys" },
  { name: "Gemini", address: "https://aistudio.google.com/apikey" },
];

const stepPictures = [
  { wide: [1408, 652], phone: [748, 852] },
  { wide: [1408, 770], phone: [748, 1058] },
  { wide: [1568, 732], phone: [780, 1060] },
];

const sectionTitle =
  "text-balance text-2xl font-semibold leading-tight tracking-tight sm:text-[2rem]";
const columns = "grid gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,8fr)]";

function Section({
  title,
  children,
  lead,
}: {
  title: string;
  lead?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="mt-24 sm:mt-32">
      <Container className={columns}>
        <div>
          <h2 className={sectionTitle}>{title}</h2>
          {lead ? <div className="mt-4 max-w-md leading-7 text-ink-muted">{lead}</div> : null}
        </div>
        <div className="min-w-0">{children}</div>
      </Container>
    </section>
  );
}

function Picture({
  file,
  alt,
  wide,
  phone,
  className,
  eager = false,
}: {
  file: string;
  alt: string;
  wide: number[];
  phone: number[];
  className: string;
  eager?: boolean;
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
        loading={eager ? undefined : "lazy"}
        fetchPriority={eager ? "high" : undefined}
        alt={alt}
        className={`h-auto w-full ${className}`}
      />
    </picture>
  );
}

function Marker({ children }: { children: string }) {
  return <span className="rounded bg-warning/15 px-1 text-warning">{children}</span>;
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
      <Container className="pt-14 sm:pt-20">
        <h1 className="max-w-[18ch] text-balance text-[2.375rem] font-semibold leading-[1.1] tracking-tight sm:max-w-[22ch] sm:text-[3.5rem] sm:leading-[1.08]">
          {t.title}
        </h1>
        <p className="mt-6 max-w-[38rem] text-lg leading-8 text-ink-muted">{t.intro}</p>
        <div className="mt-8">
          <DownloadChoice site={site} language={language} withLink />
        </div>
        <figure className="mt-14">
          <Picture
            file={`${pictures}/app`}
            alt={t.windowAlt}
            wide={[2560, 1520]}
            phone={[780, 1760]}
            className="rounded-xl border border-line-strong"
            eager
          />
          <figcaption className="mt-3 text-sm text-ink-muted">{t.windowCaption}</figcaption>
        </figure>
      </Container>

      <section className="mt-24 sm:mt-32">
        <Container>
          <h2 className={sectionTitle}>{t.start.title}</h2>
          <p className="mt-4 max-w-xl leading-7 text-ink-muted">{t.start.lead}</p>
          <ol className="mt-10 space-y-14 sm:space-y-20">
            {t.start.steps.map((step, index) => (
              <li key={step.title} className={`${columns} items-center`}>
                <div className="max-w-md">
                  <h3 className="text-xl font-semibold">
                    {index + 1}. {step.title}
                  </h3>
                  <p className="mt-3 leading-7 text-ink-muted">{step.text}</p>
                  {index === 1 ? (
                    <>
                      <ul className="mt-2 flex flex-wrap gap-x-5">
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
                      <p className="mt-2 leading-7">
                        {link("/guides/connect-an-ai-provider/", t.start.noKey)}
                      </p>
                    </>
                  ) : null}
                </div>
                <Picture
                  file={`${pictures}/start-${index + 1}`}
                  alt={step.alt}
                  {...stepPictures[index]}
                  className="rounded-xl border border-line"
                />
              </li>
            ))}
          </ol>
        </Container>
      </section>

      <section className="mt-24 sm:mt-32">
        <Container>
          <h2 className={sectionTitle}>{t.decide.title}</h2>
          <p className="mt-4 max-w-xl leading-7 text-ink-muted">{t.decide.lead}</p>
          <div className="mt-8">
            <ApprovalDemo language={language} />
          </div>
        </Container>
      </section>

      <Section title={t.modes.title} lead={t.modes.lead}>
        <ul className="divide-y divide-line-strong border-y border-line-strong">
          {t.modes.list.map((mode) => (
            <li
              key={mode.name}
              className="grid gap-x-8 gap-y-2 py-6 sm:grid-cols-[7rem_minmax(0,1fr)]"
            >
              <h3 className="text-xl font-semibold">{mode.name}</h3>
              <div className="leading-7">
                <p>{mode.example}</p>
                <p className="mt-2 text-ink-muted">{mode.text}</p>
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-6">{link("/guides/ask-edit-or-agent/", t.modes.link)}</p>
      </Section>

      <Section title={t.command.title} lead={t.command.lead}>
        <div className="space-y-4 text-sm">
          <div className="rounded-xl border border-line px-5 py-4">
            <p className="text-ink-muted">{t.command.cut}</p>
            <p className="mt-3 overflow-hidden text-ellipsis whitespace-nowrap font-mono">
              node scripts/check.js …
            </p>
          </div>
          <div className="rounded-xl border border-line-strong bg-surface px-5 py-4">
            <p className="text-ink-muted">{t.command.whole}</p>
            <div className="mt-3 break-words font-mono leading-7">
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
        </div>
        <p className="mt-6">{link("/guides/check-a-command/", t.command.link)}</p>
      </Section>

      <Section title={t.data.title} lead={t.data.lead}>
        <div className="grid gap-8 sm:grid-cols-2">
          {[
            { title: t.data.staysTitle, items: t.data.stays },
            { title: t.data.leavesTitle, items: t.data.leaves },
          ].map(({ title, items }) => (
            <div key={title}>
              <h3 className="font-semibold">{title}</h3>
              <ul className="mt-3 space-y-3 leading-7 text-ink-muted">
                {items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <p className="mt-8">{link("/guides/what-leaves-your-computer/", t.data.link)}</p>
      </Section>

      <Section title={t.project.title}>
        <div className="max-w-xl space-y-4 leading-7 text-ink-muted">
          <p>{t.project.git}</p>
          <p>{t.project.secrets}</p>
          <p>{link("/guides/open-an-unknown-repository/", t.project.link)}</p>
        </div>
      </Section>

      <Section title={t.limits.title} lead={t.limits.lead}>
        <dl className="space-y-6">
          {limits.map(({ title, text }) => (
            <div key={title} className="max-w-xl">
              <dt className="font-semibold">{title}</dt>
              <dd className="mt-1 leading-7 text-ink-muted">{text}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <Section
        title={t.guides.title}
        lead={
          <>
            {t.guides.lead} {link("/guides/", t.guides.all)}
          </>
        }
      >
        <ul className="divide-y divide-line border-y border-line">
          {guidesIn(language)
            .filter((guide) => guide.topic === "code")
            .map((guide) => (
              <li key={guide.slug} className="py-5 text-lg font-medium">
                {link(guidePath(guide), guide.title)}
                <p className="mt-2 max-w-xl text-base font-normal leading-7 text-ink-muted">
                  {guide.description}
                </p>
              </li>
            ))}
        </ul>
      </Section>

      <Section title={t.questions.title}>
        <div className="divide-y divide-line border-y border-line">
          {t.questions.list.map(({ question, answer }) => (
            <details key={question} className="group">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-4 font-medium [&::-webkit-details-marker]:hidden">
                {question}
                <svg
                  aria-hidden="true"
                  viewBox="0 0 16 16"
                  className="size-4 shrink-0 fill-none stroke-current stroke-[1.5] text-ink-muted group-open:rotate-180"
                >
                  <path d="m3.5 6 4.5 4.5L12.5 6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </summary>
              <p className="max-w-xl pb-5 leading-7 text-ink-muted">{answer}</p>
            </details>
          ))}
        </div>
      </Section>
    </>
  );
}
