import { useCallback, useId, useState, type FormEvent } from "react";
import { secondaryButton, textLink } from "../../components/styles";
import { WAYS, type Account, type Profile, type Way, type Ways } from "../account-server";
import {
  errorText,
  field,
  formats,
  nameOf,
  Problem,
  Section,
  useLoaded,
  Waiting,
  waiting,
  type Place,
} from "./parts";
import { MARKS } from "./ways";

const COMPANIES: Record<Way, string> = { google: "Google", github: "GitHub" };

/** Runs one change after the other and keeps what went wrong. */
function useChange(onSignedOut: () => void) {
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const change = async (act: () => Promise<unknown>, message: string | null) => {
    setBusy(true);
    setRefused(null);
    setDone(null);

    try {
      await act();
      setDone(message);
      return true;
    } catch (error) {
      if (nameOf(error) === "signed_out") {
        onSignedOut();
      } else {
        setRefused(nameOf(error));
      }
      return false;
    } finally {
      setBusy(false);
    }
  };

  return { busy, refused, done, change };
}

function Card({
  t,
  language,
  server,
  onSignedOut,
  account,
  profile,
  onChanged,
}: Place & { account: Account; profile: Profile; onChanged: () => void }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(profile.name);
  // After the form closes, the keyboard goes on from the button that opened it.
  const [opened, setOpened] = useState(false);
  const { busy, refused, done, change } = useChange(onSignedOut);

  const act = async (step: () => Promise<unknown>, message: string) => {
    if (await change(step, message)) {
      setOpen(false);
      onChanged();
    }
  };

  const save = (event: FormEvent) => {
    event.preventDefault();
    void act(() => server.saveName(name), t.saved);
  };

  return (
    <Section title={t.parts.profile} detail={t.profileDetail}>
      <p role="status" className={done ? "mb-4 text-success" : undefined}>
        {done}
      </p>
      <div className="border border-line-strong bg-surface p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
          <img
            src={profile.picture ?? "/kloster-mark.svg"}
            alt=""
            width={96}
            height={96}
            className={`size-24 shrink-0 border border-line-strong ${profile.picture ? "object-cover" : "p-3"}`}
          />
          <div className="min-w-0 flex-1 basis-48">
            <p className="text-xl font-semibold [overflow-wrap:anywhere]">
              {profile.name || t.noName}
            </p>
            <p className="mt-1 text-ink-muted [overflow-wrap:anywhere]">{account.email}</p>
            <p className="mt-1 text-sm text-ink-muted">
              {t.since(formats(language).date(profile.since))}
            </p>
          </div>
          {open ? null : (
            <button
              type="button"
              className={secondaryButton}
              autoFocus={opened}
              onClick={() => {
                setName(profile.name);
                setOpen(true);
                setOpened(true);
              }}
            >
              {t.changeProfile}
            </button>
          )}
        </div>
        {open ? (
          <form onSubmit={save} className="mt-6 max-w-xl">
            <label htmlFor={id} className="font-semibold">
              {t.name}
            </label>
            <input
              id={id}
              className={`mt-2 ${field}`}
              autoComplete="name"
              autoFocus
              maxLength={60}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
            <div className="mt-4 flex flex-wrap gap-3">
              <button type="submit" className={`${secondaryButton} ${waiting}`} disabled={busy}>
                {t.save}
              </button>
              <button
                type="button"
                className={`${secondaryButton} ${waiting}`}
                disabled={busy}
                onClick={() => setOpen(false)}
              >
                {t.cancel}
              </button>
              {profile.picture ? (
                <button
                  type="button"
                  className={`${secondaryButton} ${waiting}`}
                  disabled={busy}
                  onClick={() => void act(() => server.removePicture(), t.pictureRemoved)}
                >
                  {t.removePicture}
                </button>
              ) : null}
            </div>
          </form>
        ) : null}
      </div>
      {refused ? <Problem>{errorText(t, refused)}</Problem> : null}
    </Section>
  );
}

function WaysIn({
  t,
  language,
  server,
  onSignedOut,
  account,
  profile,
  offered,
  firstProblem,
  onChanged,
}: Place & {
  account: Account;
  profile: Profile;
  offered: Ways;
  firstProblem: string | null;
  onChanged: () => void;
}) {
  const { busy, refused, done, change } = useChange(onSignedOut);
  const problem = refused ?? (done ? null : firstProblem);
  // One that the server no longer offers can still be taken off.
  const shown = WAYS.filter((way) => offered.ways.includes(way) || profile.ways.includes(way));

  return (
    <Section title={t.waysIn} detail={t.waysInDetail}>
      <p role="status" className={done ? "mb-4 text-success" : undefined}>
        {done}
      </p>
      <ul className="divide-y divide-line border-y border-line-strong">
        {shown.map((way) => {
          const connected = profile.ways.includes(way);
          const company = COMPANIES[way];
          return (
            <li key={way} className="flex flex-wrap items-center gap-x-6 gap-y-3 py-4">
              <span className="grid size-9 shrink-0 place-items-center bg-white">{MARKS[way]}</span>
              <div className="min-w-0 flex-1 basis-32">
                <p className="font-semibold">{company}</p>
                <p className="text-sm leading-6 text-ink-muted">
                  {connected ? t.connected : t.notConnected}
                </p>
              </div>
              <button
                type="button"
                className={`${secondaryButton} ${waiting}`}
                aria-label={connected ? t.disconnectName(company) : t.connectName(company)}
                disabled={busy}
                onClick={() =>
                  void (connected
                    ? change(() => server.disconnect(way), t.disconnected).then(
                        (worked) => worked && onChanged(),
                      )
                    : change(
                        async () => location.assign(await server.connectPage(way, language)),
                        null,
                      ))
                }
              >
                {connected ? t.disconnect : t.connect}
              </button>
            </li>
          );
        })}
        {offered.email ? (
          <li className="py-4">
            <p className="font-semibold">{t.code}</p>
            <p className="text-sm leading-6 text-ink-muted [overflow-wrap:anywhere]">
              {account.email}
            </p>
          </li>
        ) : null}
      </ul>
      {problem ? <Problem>{errorText(t, problem)}</Problem> : null}
    </Section>
  );
}

function YourData({ t, server, onSignedOut }: Place) {
  const { busy, refused, change } = useChange(onSignedOut);

  const download = async () => {
    const text = JSON.stringify(await server.data(), null, 2);
    const address = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = address;
    link.download = "kloster-account.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(address), 1_000);
  };

  return (
    <Section title={t.yourData} detail={t.yourDataDetail}>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <button
          type="button"
          className={`${secondaryButton} ${waiting}`}
          disabled={busy}
          onClick={() => void change(download, null)}
        >
          {t.downloadCopy}
        </button>
        <a className={`${textLink} inline-flex min-h-11 items-center`} href="#settings">
          {t.remove}
        </a>
      </div>
      {refused ? <Problem>{errorText(t, refused)}</Problem> : null}
    </Section>
  );
}

export function ProfileView({
  account,
  firstProblem,
  ...place
}: Place & { account: Account; firstProblem: string | null }) {
  const { t, server, onSignedOut } = place;
  const load = useCallback(async () => {
    const [profile, offered] = await Promise.all([server.profile(), server.ways()]);
    return { profile, offered };
  }, [server]);
  const { data, problem, again } = useLoaded(load, onSignedOut);

  if (!data) {
    return <Waiting t={t} problem={problem} again={again} />;
  }

  return (
    <>
      <Card {...place} account={account} profile={data.profile} onChanged={again} />
      <WaysIn
        {...place}
        account={account}
        {...data}
        firstProblem={firstProblem}
        onChanged={again}
      />
      <YourData {...place} />
    </>
  );
}
