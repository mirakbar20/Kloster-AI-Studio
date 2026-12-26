import { describe, expect, it } from "vitest";
import { isNewYearSeason } from "@/lib/new-year";

describe("the New Year season", () => {
  it.each([
    [new Date(2026, 11, 19, 23, 59), false],
    [new Date(2026, 11, 20), true],
    [new Date(2027, 0, 14, 23, 59), true],
    [new Date(2027, 0, 15), false],
    [new Date(2027, 6, 1), false],
  ])("%s", (date, expected) => {
    expect(isNewYearSeason(date)).toBe(expected);
  });
});
