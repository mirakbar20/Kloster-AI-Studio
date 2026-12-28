import type { Usage } from "../account-server";

export interface Day {
  day: string;
  requests: number;
  cost: number;
}

/** Every day of the period, also those without requests. */
export function daysOf({ today, days, rows }: Usage): Day[] {
  const last = Date.parse(`${today}T00:00:00Z`);
  const all = new Map<string, Day>();

  for (let back = days - 1; back >= 0; back -= 1) {
    const day = new Date(last - back * 86_400_000).toISOString().slice(0, 10);
    all.set(day, { day, requests: 0, cost: 0 });
  }

  for (const { day, requests, cost } of rows) {
    const found = all.get(day);

    if (found) {
      found.requests += requests;
      found.cost += cost;
    }
  }

  return [...all.values()];
}

export function modelsOf({ rows }: Usage): { model: string; requests: number; cost: number }[] {
  const all = new Map<string, { model: string; requests: number; cost: number }>();

  for (const { model, requests, cost } of rows) {
    const found = all.get(model) ?? { model, requests: 0, cost: 0 };
    all.set(model, {
      model,
      requests: found.requests + requests,
      cost: found.cost + cost,
    });
  }

  return [...all.values()].sort((a, b) => b.cost - a.cost);
}

/** A round number for the top line of the chart: 1, 2, or 5 with zeros, and even above 1. */
export function topOf(value: number): number {
  const power = 10 ** Math.floor(Math.log10(Math.max(value, 1)));
  const step = [1, 2, 4, 6, 8, 10].find((times) => times * power >= value) ?? 10;
  return Math.max(step * power, 2);
}

/** Excel in Russian and Uzbek expects semicolons between columns and commas in numbers. */
export function tableFile({ rows }: Usage, head: string[], english: boolean): string {
  const text = (value: string) => `"${value.replaceAll('"', '""')}"`;
  const credits = (cost: number) => {
    const value = String(cost / 1_000);
    return english ? value : value.replace(".", ",");
  };
  const lines = rows.map(({ day, model, requests, cost }) => [
    day,
    text(model),
    String(requests),
    credits(cost),
  ]);
  return [head.map(text), ...lines].map((line) => line.join(english ? "," : ";")).join("\r\n");
}
