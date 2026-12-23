import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Container, TextPage, textLink } from "../components/layout";
import { guidePath, guides, type Guide } from "../guides";
import { formatDate } from "../site";

const topics = [
  {
    name: "Work with AI on code",
    text: "Habits that help with every coding assistant.",
  },
  {
    name: "Use Kloster",
    text: "From the first build to deleting your data.",
  },
] as const;

export function GuidesPage() {
  return (
    <Container className="pt-14 sm:pt-20">
      <h1 className="text-3xl font-semibold tracking-tight sm:text-[2.75rem] sm:leading-[1.15]">
        Guides
      </h1>
      <p className="mt-5 max-w-[42rem] text-lg leading-8 text-ink-muted">
        How to let an AI help with your code and still know what happens on your computer.
      </p>
      {topics.map((topic) => (
        <section
          key={topic.name}
          className="mt-16 grid gap-x-12 gap-y-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,8fr)]"
        >
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">{topic.name}</h2>
            <p className="mt-3 leading-7 text-ink-muted">{topic.text}</p>
          </div>
          <ul className="divide-y divide-line border-y border-line">
            {guides
              .filter((guide) => guide.topic === topic.name)
              .map((guide) => (
                <li key={guide.slug} className="py-5">
                  <a className={`text-lg font-medium ${textLink}`} href={guidePath(guide)}>
                    {guide.title}
                  </a>
                  <p className="mt-2 max-w-xl leading-7 text-ink-muted">{guide.description}</p>
                </li>
              ))}
          </ul>
        </section>
      ))}
    </Container>
  );
}

export function GuidePage({ guide }: { guide: Guide }) {
  const related = guides
    .filter((other) => other.topic === guide.topic && other.slug !== guide.slug)
    .slice(0, 3);
  const minutes = Math.max(1, Math.round(guide.body.split(/\s+/).length / 220));

  return (
    <article>
      <TextPage
        title={guide.title}
        intro={
          <>
            <p>{guide.description}</p>
            <p className="mt-3 text-sm">
              Updated {formatDate(guide.updated)}. About {minutes} minutes to read.
            </p>
          </>
        }
      >
        <Markdown
          remarkPlugins={[remarkGfm]}
          components={{
            pre: ({ children }) => (
              <pre tabIndex={0} role="group" aria-label="Code example">
                {children}
              </pre>
            ),
          }}
        >
          {guide.body}
        </Markdown>
      </TextPage>
      <Container className="mt-20">
        <nav aria-labelledby="related" className="max-w-[42rem] border-t border-line-strong pt-8">
          <h2 id="related" className="font-semibold">
            Read next
          </h2>
          <ul className="mt-4 space-y-3">
            {related.map((other) => (
              <li key={other.slug}>
                <a className={textLink} href={guidePath(other)}>
                  {other.title}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </Container>
    </article>
  );
}
