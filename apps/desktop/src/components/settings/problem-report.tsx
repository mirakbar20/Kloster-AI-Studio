import { useCallback, useEffect, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n";
import { describeError } from "@/i18n/errors";
import {
  clearProblems,
  formatReport,
  getProblemReport,
  REPORT_ADDRESS,
  type ProblemReport as Report,
} from "@/services/problems";

type Notice = "copied" | "copyFailed" | "cleared";

/** Works without the providers of the app, because the crash screen shows it too. */
export function ProblemReport() {
  const t = useT().report;
  const id = useId();
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [story, setStory] = useState("");
  const [notice, setNotice] = useState<Notice | null>(null);

  const load = useCallback(
    () => getProblemReport().then(setReport, (reason: unknown) => setError(reason)),
    [],
  );

  useEffect(() => {
    void load();
  }, [load]);

  if (error) {
    return (
      <p role="alert" className="text-sm leading-6 text-danger">
        {describeError(error)}
      </p>
    );
  }

  const facts = report ? formatReport(report) : t.loading;
  const composed = [story.trim(), facts].filter(Boolean).join("\n\n");
  const mailtoHref = `mailto:${REPORT_ADDRESS}?subject=${encodeURIComponent("Kloster AI Studio problem report")}&body=${encodeURIComponent(composed)}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(composed);
      setNotice("copied");
    } catch {
      setNotice("copyFailed");
    }
  };

  const clear = async () => {
    try {
      await clearProblems();
      await load();
      setNotice("cleared");
    } catch (reason) {
      setError(reason);
    }
  };

  return (
    <div>
      <label htmlFor={`${id}-story`} className="text-sm font-medium text-foreground">
        {t.whatHappened}
      </label>
      <p id={`${id}-hint`} className="text-[0.8125rem] leading-5 text-ink-muted">
        {t.whatHappenedHint}
      </p>
      <p className="mt-2 text-sm leading-6 text-ink-muted">
        {t.contact}{" "}
        <a
          href={`mailto:${REPORT_ADDRESS}`}
          className="select-all break-words text-foreground underline decoration-line-strong underline-offset-4 transition-colors hover:decoration-foreground"
        >
          {REPORT_ADDRESS}
        </a>
        .
      </p>
      <textarea
        id={`${id}-story`}
        aria-describedby={`${id}-hint`}
        rows={3}
        value={story}
        onChange={(event) => {
          setStory(event.target.value);
          setNotice(null);
        }}
        className="scrollbar-thin mt-3 block w-full resize-y rounded-lg border border-line-strong bg-white/[0.03] px-3 py-2 text-sm leading-6 text-foreground"
      />

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button onClick={() => void copy()} disabled={!report}>
          {t.copy}
        </Button>
        {report ? (
          <Button asChild variant="secondary">
            <a href={mailtoHref}>{t.emailAction}</a>
          </Button>
        ) : null}
        {report && report.problems.length > 0 ? (
          <Button variant="ghost" onClick={() => void clear()}>
            {t.clear}
          </Button>
        ) : null}
      </div>
      <p role="status" className="mt-3 text-sm leading-6 text-ink-muted empty:hidden">
        {notice ? t[notice] : null}
        {notice === "copied" ? (
          <>
            {" "}
            <span className="select-all break-words text-foreground">{REPORT_ADDRESS}</span>.
          </>
        ) : null}
      </p>

      <p id={`${id}-facts`} className="mt-5 text-sm font-medium text-foreground">
        {t.contents}
      </p>
      <pre
        role="region"
        tabIndex={0}
        aria-labelledby={`${id}-facts`}
        aria-busy={report === null}
        className="scrollbar-thin mt-2 max-h-56 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-line bg-white/[0.02] p-3 font-mono text-xs leading-5 text-ink-muted"
      >
        {facts}
      </pre>
    </div>
  );
}
