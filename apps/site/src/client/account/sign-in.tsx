import { useEffect, useId, useState, type FormEvent } from "react";
import { primaryButton, textLink } from "../../components/styles";
import { localPath, type Language } from "../../languages";
import type { AccountServer, Ways as Offered } from "../account-server";
import {
  errorText,
  field,
  nameOf,
  Problem,
  quietButton,
  Section,
  waiting,
  type Texts,
} from "./parts";
import { Ways } from "./ways";

export function SignIn({
  t,
  language,
  server,
  firstProblem,
  intro,
  onSignedIn,
}: {
  t: Texts;
  language: Language;
  server: AccountServer;
  /** What went wrong at Google or GitHub, when the person comes back from there. */
  firstProblem: string | null;
  intro: string;
  onSignedIn: () => Promise<void>;
}) {
  const id = useId();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(firstProblem);
  const [offered, setOffered] = useState<Offered | null>(null);

  useEffect(() => {
    let gone = false;
    void server.ways().then((found) => {
      if (!gone) {
        setOffered(found);
      }
    });
    return () => {
      gone = true;
    };
  }, [server]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();

    if (busy) {
      return;
    }

    setBusy(true);
    setProblem(null);

    try {
      if (sentTo === null) {
        await server.sendCode(email.trim(), language);
        setSentTo(email.trim());
      } else {
        await server.signIn(sentTo, code.trim());
        await onSignedIn();
      }
    } catch (error) {
      setProblem(nameOf(error));
    } finally {
      setBusy(false);
    }
  };

  if (offered === null) {
    return <p className="text-ink-muted">{t.loading}</p>;
  }

  return (
    <Section title={t.signInTitle} detail={`${intro} ${t.signInDetail}`}>
      {offered.ways.length > 0 && sentTo === null ? (
        <Ways t={t} language={language} server={server} {...offered} />
      ) : null}
      {offered.email ? (
        <form onSubmit={(event) => void submit(event)} noValidate>
          <p role="status" className={sentTo === null ? undefined : "mb-5 break-words"}>
            {sentTo === null ? null : t.codeSent(sentTo)}
          </p>
          <label htmlFor={id} className="font-semibold">
            {sentTo === null ? t.email : t.code}
          </label>
          <div className="mt-2 flex max-w-xl flex-wrap gap-3">
            {sentTo === null ? (
              <input
                key="email"
                id={id}
                className={field}
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            ) : (
              <input
                key="code"
                id={id}
                className={field}
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
                value={code}
                onChange={(event) => setCode(event.target.value)}
              />
            )}
            <button
              type="submit"
              className={`${primaryButton} ${waiting}`}
              disabled={busy || !(sentTo === null ? email : code).trim()}
            >
              {sentTo === null ? t.getCode : t.signIn}
            </button>
          </div>
          {sentTo === null ? null : (
            <button
              type="button"
              className={`mt-3 ${quietButton}`}
              disabled={busy}
              onClick={() => {
                setSentTo(null);
                setCode("");
                setProblem(null);
              }}
            >
              {t.otherEmail}
            </button>
          )}
        </form>
      ) : null}
      {problem ? <Problem>{errorText(t, problem)}</Problem> : null}
      <p className="mt-6 max-w-xl leading-7 text-ink-muted">
        {t.accept}{" "}
        <a className={textLink} href={localPath(language, "/terms/")}>
          {t.terms}
        </a>
        ,{" "}
        <a className={textLink} href={localPath(language, "/privacy/")}>
          {t.privacy}
        </a>
      </p>
    </Section>
  );
}
