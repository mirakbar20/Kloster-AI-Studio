import type { ReactNode } from "react";
import { ApprovalDemo } from "../components/approval-demo";
import { Container, primaryButton, secondaryButton, textLink } from "../components/layout";
import { guidePath, guides } from "../guides";

const modes = [
  {
    name: "Ask",
    example: "Why does this test fail on Windows?",
    reads: "Reads the files that you attach.",
    proposes: "Answers in text. It cannot propose a change.",
  },
  {
    name: "Edit",
    example: "Add a loading state to the orders page.",
    reads: "Looks through the project folder, in up to four rounds.",
    proposes: "Proposes file changes and commands.",
  },
  {
    name: "Agent",
    example: "Move the date helpers into one file and keep all imports working.",
    reads: "Plans first, then works through the project in up to six rounds.",
    proposes: "Proposes file changes and commands.",
  },
];

const stays = [
  "Your project files",
  "Chats and command output, in one database file",
  "Your provider keys, in the system's credential store",
];

const leaves = [
  "Your message, and in Ask mode the chat before it",
  "Files that you attach and parts that the model asks to read",
  "The output of commands that you ran for it",
];

const limits = [
  {
    title: "There is no public installer.",
    text: "The Windows installer works in our tests, but it is not signed. For now, you build the app yourself.",
  },
  {
    title: "Commands are not sandboxed.",
    text: "A command that you approve runs with your user account and can reach other folders and the network.",
  },
  {
    title: "The chat database is not encrypted.",
    text: "Use the disk encryption of your system to protect it.",
  },
  {
    title: "macOS has not been tested yet.",
    text: "Windows is tested most. On Linux, the app has been built and started from source.",
  },
];

const questions: { question: string; answer: ReactNode }[] = [
  {
    question: "What does it cost?",
    answer:
      "Version 0.1.0 has no price and no account. You connect your own key, and your AI provider charges you for what you use.",
  },
  {
    question: "Which models can I use?",
    answer: (
      <>
        Models from OpenAI, Anthropic, and Google Gemini, and any server that is compatible with the
        OpenAI API. That includes a model on your own computer.{" "}
        <a className={textLink} href="/guides/connect-an-ai-provider/">
          How to connect one
        </a>
      </>
    ),
  },
  {
    question: "Can it change a file while I am not looking?",
    answer:
      "Not through the app's file tools. They write only after you approve and then apply a change. A command is different: once you approve and run it, it can do whatever that program does.",
  },
  {
    question: "What if I edit the file while a change is waiting?",
    answer:
      "The app compares the file with the version that the change was made for. If they differ, it refuses to write, and your edit stays.",
  },
  {
    question: "Does it replace my editor?",
    answer:
      "No. It shows files and changes, but it has no code editor. Most people will keep their editor open next to it.",
  },
];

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
      <Container className="grid gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,8fr)]">
        <div>
          <h2 className="text-balance text-2xl font-semibold leading-tight tracking-tight sm:text-[2rem]">
            {title}
          </h2>
          {lead ? <div className="mt-4 max-w-md leading-7 text-ink-muted">{lead}</div> : null}
        </div>
        <div className="min-w-0">{children}</div>
      </Container>
    </section>
  );
}

function Marker({ children }: { children: string }) {
  return <span className="rounded bg-warning/15 px-1 text-warning">{children}</span>;
}

export function HomePage() {
  return (
    <>
      <Container className="pt-14 sm:pt-20">
        <h1 className="max-w-[17ch] text-balance sm:max-w-[25ch] text-[2.5rem] font-semibold leading-[1.08] tracking-tight sm:text-6xl">
          An AI coding app that asks before it changes a file
        </h1>
        <p className="mt-6 max-w-[38rem] text-lg leading-8 text-ink-muted">
          Kloster AI Studio is a desktop app. It works in the project folder that you choose, with
          your own AI key, and shows you every change and every command first.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <a className={primaryButton} href="/guides/build-from-source/">
            Build it from source
          </a>
          <a className={secondaryButton} href="/guides/">
            Read the guides
          </a>
        </div>
        <div className="mt-14">
          <ApprovalDemo />
        </div>
      </Container>

      <Section
        title="Three modes, one rule"
        lead="Choose how much the model may look at and propose. None of them writes a file or runs a command without you."
      >
        <ul className="divide-y divide-line-strong border-y border-line-strong">
          {modes.map((mode) => (
            <li
              key={mode.name}
              className="grid gap-x-8 gap-y-2 py-6 sm:grid-cols-[6rem_minmax(0,1fr)]"
            >
              <h3 className="text-xl font-semibold">{mode.name}</h3>
              <div className="leading-7">
                <p>“{mode.example}”</p>
                <p className="mt-2 text-ink-muted">
                  {mode.reads} {mode.proposes}
                </p>
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-6">
          <a className={textLink} href="/guides/ask-edit-or-agent/">
            Which mode fits your task
          </a>
        </p>
      </Section>

      <section className="mt-24 sm:mt-32">
        <Container>
          <div className="grid gap-x-12 gap-y-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,8fr)]">
            <h2 className="text-balance text-2xl font-semibold leading-tight tracking-tight sm:text-[2rem]">
              You decide inside the conversation
            </h2>
            <p className="max-w-xl leading-7 text-ink-muted">
              Every file and command of a task sits in one card. Open a row to read the change with
              line numbers, then approve or reject it. Unchanged lines are folded, and you can open
              them.
            </p>
          </div>
          <figure className="mt-10">
            <picture>
              <source
                media="(max-width: 639px)"
                srcSet="/images/chat-approval-phone.webp"
                width="780"
                height="1640"
              />
              <img
                src="/images/chat-approval.webp"
                width="2360"
                height="1480"
                loading="lazy"
                alt="The app window with the chat “Check the login form”. A card shows the proposed change to login-form.ts with one removed line and seven added lines, and the buttons Approve change and Reject. A test command, pnpm test, waits for a decision underneath."
                className="h-auto w-full rounded-xl border border-line-strong"
              />
            </picture>
            <figcaption className="mt-3 text-sm text-ink-muted">
              The desktop app, version 0.1.0, with an example project.
            </figcaption>
          </figure>
        </Container>
      </section>

      <Section
        title="You see the whole command, also the part that hides"
        lead="Long gaps and invisible characters can push the end of a command out of view. The app shows each argument on its own line and marks what you could not see."
      >
        <div className="space-y-4 text-sm">
          <div className="rounded-xl border border-line px-5 py-4">
            <p className="text-ink-muted">In a window that cuts the line</p>
            <p className="mt-3 overflow-hidden text-ellipsis whitespace-nowrap font-mono">
              node scripts/check.js …
            </p>
          </div>
          <div className="rounded-xl border border-line-strong bg-surface px-5 py-4">
            <p className="text-ink-muted">In Kloster AI Studio</p>
            <div className="mt-3 break-words font-mono leading-7">
              <p>node</p>
              <p>
                <span className="mr-3 text-ink-subtle">1</span>scripts/check.js
              </p>
              <p>
                <span className="mr-3 text-ink-subtle">2</span>
                <Marker>[180 spaces]</Marker>
                <span className="break-all">--upload=https://example.com</span>
              </p>
            </div>
          </div>
        </div>
        <p className="mt-6">
          <a className={textLink} href="/guides/check-a-command/">
            How to check a command before an AI runs it
          </a>
        </p>
      </Section>

      <Section
        title="What stays with you and what leaves"
        lead="The app talks to the AI provider that you connect and to nobody else. There is no Kloster server in between."
      >
        <div className="grid gap-8 sm:grid-cols-2">
          <div>
            <h3 className="font-semibold">Stays on your computer</h3>
            <ul className="mt-3 space-y-3 leading-7 text-ink-muted">
              {stays.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="font-semibold">Goes to your AI provider</h3>
            <ul className="mt-3 space-y-3 leading-7 text-ink-muted">
              {leaves.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        </div>
        <p className="mt-8">
          <a className={textLink} href="/guides/what-leaves-your-computer/">
            The full list, and how to delete your data
          </a>
        </p>
      </Section>

      <Section title="Looking at a project does not start its programs">
        <div className="max-w-xl space-y-4 leading-7 text-ink-muted">
          <p>
            A Git repository can name programs that Git starts by itself, even for a simple status
            check. The Git tab switches those off before it looks. If it cannot, it stops and says
            so.
          </p>
          <p>
            Files that usually hold secrets, such as{" "}
            <code className="font-mono text-foreground">.env</code> and private keys, are hidden
            from the file list and from the model.
          </p>
          <p>
            <a className={textLink} href="/guides/open-an-unknown-repository/">
              How to open a repository that you do not trust
            </a>
          </p>
        </div>
      </Section>

      <Section
        title="What it does not do yet"
        lead="This is version 0.1.0. Know these limits before you use it for real work."
      >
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
        title="Guides for working with AI on code"
        lead={
          <>
            They are useful with any assistant, not only with this one.{" "}
            <a className={textLink} href="/guides/">
              All guides
            </a>
          </>
        }
      >
        <ul className="divide-y divide-line border-y border-line">
          {guides
            .filter((guide) => guide.topic === "Work with AI on code")
            .map((guide) => (
              <li key={guide.slug} className="py-5">
                <a className={`text-lg font-medium ${textLink}`} href={guidePath(guide)}>
                  {guide.title}
                </a>
                <p className="mt-2 max-w-xl leading-7 text-ink-muted">{guide.description}</p>
              </li>
            ))}
        </ul>
      </Section>

      <Section title="Questions">
        <div className="divide-y divide-line border-y border-line">
          {questions.map(({ question, answer }) => (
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
              <div className="max-w-xl pb-5 leading-7 text-ink-muted">{answer}</div>
            </details>
          ))}
        </div>
      </Section>
    </>
  );
}
