import type { Language } from "../languages";
import { demo } from "../text/demo";

const before = [
  "export async function submitLogin(form) {",
  '  track("login");',
  '  return api.post("/login", form);',
  "}",
];

const added = [
  "  if (!isEmail(form.email)) {",
  '    return fail("email", "Enter a valid email address");',
  "  }",
];

function Line({
  number,
  sign = "",
  children,
  className = "",
}: {
  number: number;
  sign?: string;
  children: string;
  className?: string;
}) {
  return (
    <span className={`flex min-w-max pr-4 ${className}`}>
      <span
        aria-hidden="true"
        className="w-10 shrink-0 select-none pr-3 text-right text-ink-subtle"
      >
        {number}
      </span>
      <span className="w-4 shrink-0 select-none">{sign}</span>
      <span className="whitespace-pre">{children}</span>
    </span>
  );
}

const codeBlock =
  "scrollbar-thin overflow-x-auto py-3 font-mono text-[0.8125rem] leading-6 text-ink-muted";

/**
 * The rule of the product, made tangible: approving leaves the file on the right alone, and only
 * writing changes it. `client/demo.ts` moves `data-step` between pending, approved, applied, rejected.
 */
export function ApprovalDemo({ language }: { language: Language }) {
  const t = demo[language];

  return (
    <figure data-demo data-step="pending" className="group/demo">
      <div className="grid overflow-hidden rounded-xl border border-line-strong bg-surface md:grid-cols-2">
        <section
          aria-label={t.change}
          className="flex min-w-0 flex-col border-b border-line-strong md:border-b-0 md:border-r"
        >
          <header className="flex min-h-12 flex-wrap items-center justify-between gap-x-4 border-b border-line px-4 py-2 text-sm">
            <h3 className="font-medium">{t.change}</h3>
            <span className="font-mono text-xs text-ink-muted">login-form.ts</span>
          </header>
          <div className={codeBlock} tabIndex={0} role="group" aria-label={t.changeCode}>
            <Line number={1}>{before[0]}</Line>
            <Line number={2}>{before[1]}</Line>
            {added.map((line, index) => (
              <Line key={line} number={index + 3} sign="+" className="bg-success/10 text-success">
                {line}
              </Line>
            ))}
            <Line number={6}>{before[2]}</Line>
            <Line number={7}>{before[3]}</Line>
          </div>
          <div className="mt-auto flex flex-wrap items-center gap-3 border-t border-line px-4 py-3">
            <button
              type="button"
              data-demo-next
              data-first={t.approve}
              data-second={t.write}
              className="min-h-11 rounded-lg bg-accent px-4 text-sm font-medium text-accent-foreground transition-colors hover:bg-accent-strong group-data-[step=applied]/demo:hidden group-data-[step=rejected]/demo:hidden"
            >
              {t.approve}
            </button>
            <button
              type="button"
              data-demo-reject
              data-first={t.reject}
              data-second={t.doNotWrite}
              className="min-h-11 rounded-lg border border-line-strong bg-elevated px-4 text-sm font-medium transition-colors hover:bg-line-strong group-data-[step=applied]/demo:hidden group-data-[step=rejected]/demo:hidden"
            >
              {t.reject}
            </button>
            <button
              type="button"
              data-demo-reset
              className="hidden min-h-11 rounded-lg border border-line-strong bg-elevated px-4 text-sm font-medium transition-colors hover:bg-line-strong group-data-[step=applied]/demo:block group-data-[step=rejected]/demo:block"
            >
              {t.again}
            </button>
          </div>
        </section>
        <section aria-label={t.disk} className="flex min-w-0 flex-col bg-background/60">
          <header className="flex min-h-12 flex-wrap items-center justify-between gap-x-4 border-b border-line px-4 py-2 text-sm">
            <h3 className="font-medium">{t.disk}</h3>
            <span className="font-mono text-xs text-ink-muted">login-form.ts</span>
          </header>
          <div className={codeBlock} tabIndex={0} role="group" aria-label={t.diskCode}>
            <div data-demo-file="before">
              {before.map((line, index) => (
                <Line key={line} number={index + 1}>
                  {line}
                </Line>
              ))}
            </div>
            <div data-demo-file="after" hidden>
              {[...before.slice(0, 2), ...added, ...before.slice(2)].map((line, index) => (
                <Line
                  key={line}
                  number={index + 1}
                  className={added.includes(line) ? "bg-white/[0.06] text-foreground" : ""}
                >
                  {line}
                </Line>
              ))}
            </div>
          </div>
          <p
            role="status"
            data-demo-status
            data-pending={t.status.pending}
            data-approved={t.status.approved}
            data-applied={t.status.applied}
            data-rejected={t.status.rejected}
            className="mt-auto flex min-h-[4.25rem] items-center border-t border-line px-4 py-3 text-sm leading-6 text-foreground"
          >
            {t.status.pending}
          </p>
        </section>
      </div>
      <figcaption className="mt-3 text-sm text-ink-muted">{t.caption}</figcaption>
    </figure>
  );
}
