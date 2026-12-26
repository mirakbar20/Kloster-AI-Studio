import { useEffect, useState, type CSSProperties } from "react";
import { useNewYearLook } from "@/hooks/use-new-year-look";
import { useT } from "@/i18n";

const FLAKES = Array.from({ length: 28 }, (_, index) => ({
  left: `${(index * 37 + 11) % 100}%`,
  size: `${3 + (index % 4)}px`,
  delay: `${(index * 173) % 1900}ms`,
  duration: `${2200 + ((index * 311) % 900)}ms`,
}));

/** The snow belongs to the start of the app. Coming back to Home during work does not repeat it. */
let snowed = false;
/** The longest delay and fall of a flake together stay below it. */
const SNOWFALL_MS = 5_000;

/** Lights along the top edge and a short snowfall, which ends by itself within five seconds. */
export function NewYearSky() {
  const look = useNewYearLook();
  const [snowing, setSnowing] = useState(() => !snowed);

  useEffect(() => {
    if (!look) {
      return;
    }

    const timer = window.setTimeout(() => setSnowing(false), SNOWFALL_MS);

    return () => {
      snowed = true;
      window.clearTimeout(timer);
    };
  }, [look]);

  if (!look) {
    return null;
  }

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      {snowing
        ? FLAKES.map(({ left, size, delay, duration }) => (
            <span
              key={left}
              className="snowflake"
              style={
                {
                  left,
                  width: size,
                  height: size,
                  "--delay": delay,
                  "--fall": duration,
                } as CSSProperties
              }
            />
          ))
        : null}
      <div
        data-testid="new-year-lights"
        className="absolute left-0 right-0 top-0 h-[34px] md:right-14 bg-[url(/brand/winter/garland.svg)] bg-repeat-x"
      />
    </div>
  );
}

/** The dressed crew with the wish. It closes the Home page. */
export function NewYearCrew() {
  const look = useNewYearLook();
  const t = useT().home;

  return look ? (
    <div className="mt-14 flex items-end gap-5">
      <img src="/brand/winter/crew.svg" alt="" width="181" height="80" className="shrink-0" />
      <p className="pb-1 text-sm text-ink-muted">{t.happyNewYear}</p>
    </div>
  ) : null;
}
