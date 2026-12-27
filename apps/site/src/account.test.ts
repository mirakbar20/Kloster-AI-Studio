import { describe, expect, it } from "vitest";
import type { Usage } from "./client/account-server";
import { nextMonth, readLimit } from "./client/account/limit";
import { daysOf, modelsOf, tableFile, topOf } from "./client/account/days";

const usage: Usage = {
  today: "2027-01-02",
  days: 7,
  rows: [
    { day: "2026-12-30", model: "a/b", requests: 2, cost: 1_500 },
    { day: "2027-01-02", model: "a/b", requests: 1, cost: 1_000 },
    { day: "2027-01-02", model: 'c/"d"', requests: 1, cost: 9_000 },
  ],
};

describe("the use of an account", () => {
  it("has every day once, also across the end of a year", () => {
    const days = daysOf(usage);
    expect(days.map(({ day }) => day)).toEqual([
      "2026-12-27",
      "2026-12-28",
      "2026-12-29",
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
    ]);
    expect(days.at(-1)).toEqual({ day: "2027-01-02", requests: 2, cost: 10_000 });
    expect(days[0].cost).toBe(0);
  });

  it("adds up the models, the dearest first", () => {
    expect(modelsOf(usage)).toEqual([
      { model: 'c/"d"', requests: 1, cost: 9_000 },
      { model: "a/b", requests: 3, cost: 2_500 },
    ]);
  });

  it("ends the chart at a round number with a whole half", () => {
    for (const [value, top] of [
      [0.2, 2],
      [2, 2],
      [3, 4],
      [140, 200],
      [401, 600],
      [1_200, 2_000],
      [9_999, 10_000],
    ]) {
      expect(topOf(value)).toBe(top);
    }
  });

  it("writes a table that Excel opens in each language", () => {
    const head = ["Day", "Model", "Requests", "Credits"];
    expect(tableFile(usage, head, true).split("\r\n").slice(1)).toEqual([
      '2026-12-30,"a/b",2,1.5',
      '2027-01-02,"a/b",1,1',
      '2027-01-02,"c/""d""",1,9',
    ]);
    expect(tableFile(usage, head, false)).toContain('2026-12-30;"a/b";2;1,5');
  });
});

describe("the limit of a month", () => {
  it("reads numbers as people write them", () => {
    for (const [text, limit] of [
      ["", null],
      [" ", null],
      ["1000", 1_000_000],
      ["10\u00a0000", 10_000_000],
      ["1,000", 1_000_000],
    ] as const) {
      expect(readLimit(text)).toBe(limit);
    }
    for (const text of ["0", "-5", "ten", ".", "1e3", "10.5", "1,00", "99999999999"]) {
      expect(readLimit(text)).toBeUndefined();
    }
  });

  it("starts again on the first day, also after December", () => {
    expect(nextMonth(new Date("2026-12-31T23:59:00Z"))).toBe("2027-01-01T00:00:00.000Z");
  });
});
