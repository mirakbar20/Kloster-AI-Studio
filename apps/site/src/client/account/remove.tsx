import { useId, useState, type FormEvent } from "react";
import { secondaryButton } from "../../components/styles";
import type { Language } from "../../languages";
import type { Account, AccountServer } from "../account-server";
import {
  CREDIT,
  errorText,
  field,
  formats,
  nameOf,
  Problem,
  Section,
  waiting,
  type Texts,
} from "./parts";

export function Remove({
  t,
  language,
  server,
  account,
  onRemoved,
  onSignedOut,
}: {
  t: Texts;
  language: Language;
  server: AccountServer;
  account: Account;
  onRemoved: () => void;
  onSignedOut: () => void;
}) {
  const id = useId();
  const format = formats(language);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const { credits, email, subscription } = account;
  const left = Math.floor(credits.paid / CREDIT);
  const matches = typed.trim().toLowerCase() === email;

  const submit = async (event: FormEvent) => {
    event.preventDefault();

    if (!matches || busy) {
      return;
    }

    setBusy(true);
    setProblem(null);

    try {
      await server.remove();
      onRemoved();
    } catch (error) {
      if (nameOf(error) === "signed_out") {
        onSignedOut();
      } else {
        setProblem(nameOf(error));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section title={t.remove}>
      {subscription && !subscription.ends ? (
        <p className="max-w-xl leading-7">{t.removePlanFirst}</p>
      ) : (
        <form onSubmit={(event) => void submit(event)} noValidate>
          <p className="max-w-xl leading-7">
            {account.models ? t.removeDetail : t.accountsOnly.removeDetail}
          </p>
          {left > 0 ? (
            <p className="mt-3 max-w-xl font-semibold leading-7">
              {t.removeLoses(t.inCredits(left, format.number(left)))}
            </p>
          ) : null}
          <label htmlFor={id} className="mt-5 block break-words font-semibold">
            {t.removeConfirm(email)}
          </label>
          <div className="mt-2 flex max-w-xl flex-wrap gap-3">
            <input
              id={id}
              className={field}
              type="email"
              autoComplete="off"
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
            />
            <button
              type="submit"
              className={`${secondaryButton} ${waiting}`}
              disabled={!matches || busy}
            >
              {t.removeForever}
            </button>
          </div>
        </form>
      )}
      {problem ? <Problem>{errorText(t, problem)}</Problem> : null}
    </Section>
  );
}
