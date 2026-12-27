import { useState } from "react";
import type { Language } from "../../languages";
import { topOf, type Day } from "./days";
import { CREDIT, formats, Table, type Texts } from "./parts";

/** Credits of each day. The line above says the numbers of the day that is pointed at. */
export function DaysChart({ t, language, days }: { t: Texts; language: Language; days: Day[] }) {
  const format = formats(language);
  const [pointed, setPointed] = useState<string | null>(null);
  const cost = days.reduce((sum, day) => sum + day.cost, 0);
  const requests = days.reduce((sum, day) => sum + day.requests, 0);
  const say = (name: string, day: { cost: number; requests: number }) =>
    t.dayNumbers(
      name,
      t.inCredits(Math.ceil(day.cost / CREDIT), format.spent(day.cost)),
      t.inRequests(day.requests, format.number(day.requests)),
    );
  const total = say(t.inDays(days.length), { cost, requests });

  if (requests === 0) {
    return <p className="text-ink-muted">{t.noUse(days.length)}</p>;
  }

  const top = topOf(Math.max(...days.map((day) => day.cost)) / CREDIT);
  const shown = days.find(({ day }) => day === pointed);
  const used = days.filter((day) => day.requests > 0).reverse();

  return (
    <div>
      <p className="min-h-14 leading-7 sm:min-h-7">
        {shown ? say(format.day(shown.day), shown) : total}
      </p>
      <div
        role="img"
        aria-label={`${t.chart}. ${total}`}
        className="mt-3"
        onPointerLeave={() => setPointed(null)}
      >
        <div className="relative h-44 border-b border-line-strong">
          {[1, 0.5].map((part) => (
            <div
              key={part}
              className="absolute inset-x-0 border-t border-line text-sm text-ink-muted"
              style={{ top: `${(1 - part) * 100}%` }}
            >
              <span className="bg-background pr-2 tabular-nums">{format.number(top * part)}</span>
            </div>
          ))}
          <div className="absolute inset-y-0 left-14 right-0 flex">
            {days.map(({ day, cost: spent }) => (
              <div
                key={day}
                data-day={day}
                className={`flex h-full flex-1 items-end justify-center px-px ${day === pointed ? "bg-elevated" : ""}`}
                onPointerEnter={() => setPointed(day)}
                onPointerDown={() => setPointed(day)}
              >
                {spent > 0 ? (
                  <div
                    className="w-full max-w-8 bg-lime"
                    style={{ height: `max(2px, ${(spent / CREDIT / top) * 100}%)` }}
                  />
                ) : null}
              </div>
            ))}
          </div>
        </div>
        <div className="flex justify-between pl-14 pt-2 text-sm text-ink-muted">
          <span>{format.day(days[0].day)}</span>
          <span>{t.today}</span>
        </div>
      </div>
      <details className="mt-4">
        <summary className="inline-flex min-h-11 cursor-pointer items-center underline decoration-ink-subtle underline-offset-4 hover:decoration-foreground">
          {t.asTable}
        </summary>
        <Table
          label={t.chart}
          head={[t.day, t.requests, t.cost]}
          rows={used.map((day) => ({
            key: day.day,
            cells: [format.day(day.day), format.number(day.requests), format.spent(day.cost)],
          }))}
        />
      </details>
    </div>
  );
}
