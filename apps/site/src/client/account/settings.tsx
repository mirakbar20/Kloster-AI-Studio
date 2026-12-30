import { useCallback, useState } from "react";
import { secondaryButton, textLink } from "../../components/styles";
import { localPath } from "../../languages";
import type { Account, Device } from "../account-server";
import {
  errorText,
  formats,
  nameOf,
  Problem,
  Section,
  useLoaded,
  Waiting,
  waiting,
  type Place,
  type Texts,
} from "./parts";
import { Limit } from "./limit";
import { Remove } from "./remove";

const NAMES: Record<string, string> = {
  windows: "Windows",
  macos: "macOS",
  linux: "Linux",
  android: "Android",
  ios: "iOS",
  chrome: "Chrome",
  edge: "Edge",
  firefox: "Firefox",
  opera: "Opera",
  safari: "Safari",
  yandex: "Yandex Browser",
};

const deviceName = (t: Texts, { kind, system, browser }: Device) =>
  [kind === "app" ? t.theApp : (NAMES[browser] ?? t.aBrowser), NAMES[system]]
    .filter(Boolean)
    .join(", ");

function Devices({ t, language, server, onSignedOut }: Place) {
  const format = formats(language);
  const load = useCallback(() => server.devices(), [server]);
  const { data, problem, again } = useLoaded(load, onSignedOut);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const signOut = async (name?: string) => {
    setBusy(true);
    setRefused(null);
    setDone(false);

    try {
      await server.signOutDevice(name);
      setDone(true);
      again();
    } catch (error) {
      if (nameOf(error) === "signed_out") {
        onSignedOut();
      } else {
        setRefused(nameOf(error));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section title={t.devices} detail={t.devicesDetail}>
      <p role="status" className={done ? "mb-4 text-success" : undefined}>
        {done ? t.deviceSignedOut : null}
      </p>
      {data ? (
        <>
          <ul className="divide-y divide-line border-y border-line-strong">
            {data.devices.map((device) => {
              const name = deviceName(t, device);
              const since = format.date(device.created_at);
              return (
                <li key={device.name} className="flex flex-wrap items-center gap-x-6 gap-y-3 py-4">
                  <div className="min-w-0 flex-1 basis-52">
                    <p className="font-semibold">{name}</p>
                    <p className="text-sm leading-6 text-ink-muted">
                      {device.current
                        ? t.thisDevice
                        : t.deviceUsed(since, format.day(device.last_day))}
                    </p>
                  </div>
                  {device.current ? null : (
                    <button
                      type="button"
                      className={`${secondaryButton} ${waiting}`}
                      aria-label={t.signOutName(name, since)}
                      disabled={busy}
                      onClick={() => void signOut(device.name)}
                    >
                      {t.signOutDevice}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          {data.devices.length > 2 ? (
            <button
              type="button"
              className={`mt-5 ${secondaryButton} ${waiting}`}
              disabled={busy}
              onClick={() => void signOut()}
            >
              {t.signOutOthers}
            </button>
          ) : null}
        </>
      ) : (
        <Waiting t={t} problem={problem} again={again} />
      )}
      {refused ? <Problem>{errorText(t, refused)}</Problem> : null}
    </Section>
  );
}

export function SettingsView({
  account,
  onRemoved,
  onSaved,
  ...place
}: Place & { account: Account; onRemoved: () => void; onSaved: () => Promise<void> }) {
  const { t, language } = place;

  return (
    <>
      {account.models ? <Limit {...place} account={account} onSaved={onSaved} /> : null}
      <Devices {...place} />
      <Section title={t.help}>
        <p className="max-w-2xl leading-7">
          {account.models ? t.helpDetail : t.accountsOnly.helpDetail}{" "}
          <a className={textLink} href={localPath(language, "/contact/")}>
            {t.contact}
          </a>
        </p>
      </Section>
      <Remove {...place} account={account} onRemoved={onRemoved} />
    </>
  );
}
