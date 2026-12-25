import { Badge } from "@/components/ui/badge";
import { useT } from "@/i18n";
import type { TestSummary } from "@/lib/test-summary";
import { cn } from "@/lib/utils";

const MAX_FAILURES = 8;

interface CommandTestSummaryProps {
  summary: TestSummary;
  /** The output was cut off, so the counts may be incomplete. */
  truncated?: boolean;
  /** The output format was not recognised for sure. */
  uncertain?: boolean;
  /** Green is only for results that Kloster saw itself and that are still up to date. */
  evidenceSafe?: boolean;
  className?: string;
}

export function CommandTestSummary({
  summary,
  truncated = false,
  uncertain = false,
  evidenceSafe = true,
  className,
}: CommandTestSummaryProps) {
  const { commands: t, workflow } = useT();
  const good =
    evidenceSafe && !truncated && !uncertain && summary.passed > 0 && summary.failed === 0;
  const note = truncated
    ? workflow.checks.countsCut
    : uncertain
      ? workflow.checks.countsUnclear
      : workflow.checks.countsNote;

  return (
    <div role="group" aria-label={t.testSummary} className={cn("space-y-1.5", className)}>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-xs text-ink-subtle">{t.tests}</span>
        <Badge variant={good ? "success" : "neutral"}>{t.passed(summary.passed)}</Badge>
        {summary.failed > 0 ? <Badge variant="danger">{t.failed(summary.failed)}</Badge> : null}
        {summary.ignored > 0 ? <Badge variant="neutral">{t.ignored(summary.ignored)}</Badge> : null}
        {summary.skipped > 0 ? <Badge variant="warning">{t.skipped(summary.skipped)}</Badge> : null}
      </div>
      <p
        className={cn(
          "text-xs leading-5",
          truncated || uncertain ? "text-warning" : "text-ink-subtle",
        )}
      >
        {note}
      </p>
      {summary.failures.length > 0 ? (
        <div>
          <p className="text-xs text-ink-subtle">{t.failedTests}</p>
          <ul aria-label={t.failedTests} className="mt-1 space-y-0.5">
            {summary.failures.slice(0, MAX_FAILURES).map((failure) => (
              <li key={failure} className="break-all font-mono text-xs leading-5 text-danger">
                {failure}
              </li>
            ))}
          </ul>
          {summary.failures.length > MAX_FAILURES ? (
            <p className="mt-1 text-xs text-ink-subtle">
              {t.moreFailures(summary.failures.length - MAX_FAILURES)}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
