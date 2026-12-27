import { useId, useState, type FormEvent } from "react";
import { primaryButton } from "../../components/styles";
import type { Account } from "../account-server";
import {
  CREDIT,
  errorText,
  field,
  formats,
  nameOf,
  Problem,
  Section,
  waiting,
  type Place,
} from "./parts";

const MOST = 1_000_000_000;

/** A whole number of credits, also with spaces or commas between thousands. Nothing means no limit. */
export function readLimit(text: string): number | null | undefined {
  const written = text.trim();

  if (written === "") {
    return null;
  }

  const whole = /^(\d+|\d{1,3}([\s,.]\d{3})+)$/.test(written);
  const credits = whole ? Number(written.replace(/\D/g, "")) : 0;
  return credits >= 1 && credits <= MOST ? credits * CREDIT : undefined;
}

/** The first day of the next month. The server counts months in UTC. */
export function nextMonth(now: Date): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toISOString();
}

export function Limit({
  t,
  language,
  server,
  onSignedOut,
  account,
  onSaved,
}: Place & { account: Account; onSaved: () => Promise<void> }) {
  const format = formats(language);
  const id = useId();
  const { month, spent, mail } = account.limit;
  const [text, setText] = useState(month === null ? "" : format.credits(month));
  const [send, setSend] = useState(mail);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    const limit = readLimit(text);
    setDone(false);

    if (limit === undefined) {
      setProblem(t.limitWrong);
      return;
    }

    setBusy(true);
    setProblem(null);

    try {
      await server.saveSettings(limit, send, language);
      setText(limit === null ? "" : format.credits(limit));
      setDone(true);
      await onSaved();
    } catch (error) {
      if (nameOf(error) === "signed_out") {
        onSignedOut();
      } else {
        setProblem(errorText(t, nameOf(error)));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section title={t.limit} detail={t.limitDetail}>
      <form onSubmit={(event) => void save(event)} noValidate>
        <label htmlFor={id} className="block font-semibold">
          {t.limitField}
        </label>
        <input
          id={id}
          className={`mt-2 max-w-xs ${field}`}
          inputMode="numeric"
          autoComplete="off"
          value={text}
          aria-invalid={problem === t.limitWrong}
          aria-describedby={`${id}-hint`}
          onChange={(event) => setText(event.target.value)}
        />
        <p id={`${id}-hint`} className="mt-2 text-sm leading-6 text-ink-muted">
          {t.limitHint(format.spent(spent))}
        </p>
        <label className="mt-5 flex min-h-11 max-w-2xl cursor-pointer items-start gap-3 leading-7">
          <input
            type="checkbox"
            className="mt-1 size-5 shrink-0 accent-lime"
            checked={send}
            onChange={(event) => setSend(event.target.checked)}
          />
          {t.sendMail}
        </label>
        {problem ? <Problem>{problem}</Problem> : null}
        <div className="mt-4 flex flex-wrap items-center gap-x-6">
          <button type="submit" className={`${primaryButton} ${waiting}`} disabled={busy}>
            {t.save}
          </button>
          <p role="status" className="text-success">
            {done ? t.saved : null}
          </p>
        </div>
      </form>
    </Section>
  );
}
