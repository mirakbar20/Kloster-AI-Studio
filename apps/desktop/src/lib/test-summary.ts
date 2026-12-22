import {
  parseTestSummaryDetailed,
  TEST_SUMMARY_PARSER_VERSION,
  VERIFICATION_PARSER_VERSION,
  type ParseTestSummaryOptions,
  type ParsedTestSummary,
  type TestSummaryConfidence,
} from "@kloster/agent-core";

export {
  parseTestSummaryDetailed,
  TEST_SUMMARY_PARSER_VERSION,
  VERIFICATION_PARSER_VERSION,
};
export type { ParseTestSummaryOptions, ParsedTestSummary, TestSummaryConfidence };

export interface TestSummary {
  passed: number;
  failed: number;
  ignored: number;
  skipped: number;
  failures: string[];
}

export function parseTestSummary(
  stdout: string | null | undefined,
  options?: ParseTestSummaryOptions,
): TestSummary | null {
  const parsed = parseTestSummaryDetailed(stdout, options);

  if (!parsed) {
    return null;
  }

  return {
    passed: parsed.passed,
    failed: parsed.failed,
    ignored: parsed.ignored,
    skipped: parsed.skipped,
    failures: parsed.failureNames,
  };
}
