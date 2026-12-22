import { describe, expect, it } from "vitest";
import {
  parseTestSummaryDetailed,
  TEST_SUMMARY_PARSER_VERSION,
  VERIFICATION_PARSER_VERSION,
  type ParsedTestSummary,
} from "@kloster/agent-core";
import fixturesJson from "../../../../packages/agent-core/src/verification-parser-fixtures.json";

interface ParserFixture {
  id: string;
  input: string;
  truncated: boolean;
  expected: ParsedTestSummary | null;
}

const fixtures = fixturesJson as ParserFixture[];

describe("test summary parser fixture parity", () => {
  it("publishes the shared verification parser version", () => {
    expect(VERIFICATION_PARSER_VERSION).toBe("verification-parser-v1");
    expect(TEST_SUMMARY_PARSER_VERSION).toBe(VERIFICATION_PARSER_VERSION);
  });

  it("matches every frozen native fixture exactly", () => {
    expect(fixtures.length).toBeGreaterThan(0);

    for (const fixture of fixtures) {
      const actual = parseTestSummaryDetailed(fixture.input, { truncated: fixture.truncated });
      expect(actual, fixture.id).toEqual(fixture.expected);
    }
  });

  it("strips ANSI escapes before parsing summaries and failure names", () => {
    const escape = String.fromCharCode(27);
    const output = [
      `${escape}[31m---- auth::rejects_expired stdout ----${escape}[0m`,
      `${escape}[2mtest result: FAILED. 2 passed; 1 failed; 0 ignored;${escape}[0m`,
    ].join("\n");

    expect(parseTestSummaryDetailed(output)).toEqual({
      framework: "cargo",
      passed: 2,
      failed: 1,
      ignored: 0,
      skipped: 0,
      failureNames: ["auth::rejects_expired"],
      confidence: "high",
      parserVersion: "verification-parser-v1",
      truncatedInput: false,
    });
  });

  it("detects omitted output even without the truncation option", () => {
    const output =
      "[... output omitted: 800 characters ...]\ntest result: ok. 1 passed; 0 failed; 0 ignored;";
    expect(parseTestSummaryDetailed(output)).toMatchObject({
      framework: "cargo",
      passed: 1,
      confidence: "low",
      truncatedInput: true,
    });
    expect(parseTestSummaryDetailed(output, { truncated: false })).toMatchObject({
      confidence: "low",
      truncatedInput: true,
    });
  });
});
