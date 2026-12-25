export const VERIFICATION_PARSER_VERSION = "verification-parser-v1";
export const TEST_SUMMARY_PARSER_VERSION = VERIFICATION_PARSER_VERSION;

export type TestSummaryConfidence = "high" | "medium" | "low";

export interface ParsedTestSummary {
  framework: string;
  passed: number;
  failed: number;
  ignored: number;
  skipped: number;
  failureNames: string[];
  confidence: TestSummaryConfidence;
  parserVersion: string;
  truncatedInput: boolean;
}

export interface ParseTestSummaryOptions {
  truncated?: boolean;
}

interface SummaryCounts {
  passed: number;
  failed: number;
  ignored: number;
  skipped: number;
  xfailSeen: boolean;
}

const ANSI_PATTERN = new RegExp(`${String.fromCharCode(27)}\\[[0-?]*[ -/]*[@-~]`, "g");
const OUTPUT_OMITTED_PATTERN = /\[\.\.\. output omitted: \d+ (?:characters|bytes) \.\.\.\]/;
const NO_TESTS_PATTERN =
  /no tests (?:to run|found|ran|executed|collected)|\[no test files\]|\b0\s+(?:passing|examples?)\b|executed 0 tests|\btotal tests:?\s+0\b/i;
const TOKEN_COUNT_PATTERN =
  /\b(\d+)\s+(passed|failed|skipped|todo|ignored|errors?|xfailed|xpassed)\b/gi;
const CARGO_SUMMARY_PATTERN =
  /test result:\s+\w+\.\s+(\d+)\s+passed;\s+(\d+)\s+failed;\s+(\d+)\s+ignored;/g;
const CARGO_FAILURE_PATTERN = /^----\s+(.+?)\s+stdout\s+----$/;
const PYTEST_FAILURE_PATTERN = /^(?:FAILED|ERROR)\s+(.+?)(?:\s+-\s+.*)?$/;
const RUNNER_FAILURE_PATTERN = /^\s*(?:FAIL|×|✕|✗|✖|●)\s+(.+)$/;
const DURATION_SUFFIX_PATTERN = /\s+\(?\d+(?:\.\d+)?\s*m?s\)?\s*$/i;
const PYTEST_TIME_SUFFIX_PATTERN = /\bin\s+\d+(?:\.\d+)?\s*s\b/i;
const NODE_SUMMARY_LINE_PATTERN =
  /^\s*(?:ℹ|#)\s*(tests|suites|pass|fail|cancelled|skipped|todo|duration_ms)\s+(\d+(?:\.\d+)?)\s*$/;
const MAX_FAILURE_NAMES = 12;
const MAX_FAILURE_NAME_CHARS = 240;

function emptyCounts(): SummaryCounts {
  return { passed: 0, failed: 0, ignored: 0, skipped: 0, xfailSeen: false };
}

function stripAnsi(value: string): string {
  return value.replace(ANSI_PATTERN, "");
}

function addTokenCounts(counts: SummaryCounts, line: string): void {
  TOKEN_COUNT_PATTERN.lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = TOKEN_COUNT_PATTERN.exec(line)) !== null) {
    const count = Number.parseInt(match[1], 10);
    const label = match[2].toLowerCase();

    if (label === "passed" || label === "xpassed") {
      counts.passed += count;
      if (label === "xpassed") {
        counts.xfailSeen = true;
      }
    } else if (
      label === "failed" ||
      label === "error" ||
      label === "errors" ||
      label === "xfailed"
    ) {
      counts.failed += count;
      if (label === "xfailed") {
        counts.xfailSeen = true;
      }
    } else if (label === "ignored") {
      counts.ignored += count;
    } else {
      counts.skipped += count;
    }
  }
}

function hasTokenCount(line: string): boolean {
  TOKEN_COUNT_PATTERN.lastIndex = 0;
  return TOKEN_COUNT_PATTERN.test(line);
}

function addFailureName(names: string[], raw: string): void {
  const name = raw
    .replace(ANSI_PATTERN, "")
    .replace(DURATION_SUFFIX_PATTERN, "")
    .trim()
    .slice(0, MAX_FAILURE_NAME_CHARS);

  if (name && !names.includes(name) && names.length < MAX_FAILURE_NAMES) {
    names.push(name);
  }
}

function collectFailureNames(lines: string[]): string[] {
  const names: string[] = [];

  for (const raw of lines) {
    const line = stripAnsi(raw);

    const cargo = line.match(CARGO_FAILURE_PATTERN);
    if (cargo) {
      addFailureName(names, cargo[1]);
      continue;
    }

    const pytest = line.match(PYTEST_FAILURE_PATTERN);
    if (pytest) {
      addFailureName(names, pytest[1]);
      continue;
    }

    const runner = line.match(RUNNER_FAILURE_PATTERN);
    if (runner && !/^failing tests:?$/i.test(runner[1].trim())) {
      addFailureName(names, runner[1]);
    }
  }

  return names;
}

function buildSummary(
  framework: string,
  counts: SummaryCounts,
  failureNames: string[],
  confidence: TestSummaryConfidence,
): ParsedTestSummary {
  return {
    framework,
    passed: counts.passed,
    failed: counts.failed,
    ignored: counts.ignored,
    skipped: counts.skipped,
    failureNames,
    confidence,
    parserVersion: VERIFICATION_PARSER_VERSION,
    truncatedInput: false,
  };
}

function countTotal(counts: SummaryCounts): number {
  return counts.passed + counts.failed + counts.ignored + counts.skipped;
}

function parseCargo(lines: string[], original: string): ParsedTestSummary | null {
  const counts = emptyCounts();
  CARGO_SUMMARY_PATTERN.lastIndex = 0;
  let match: RegExpExecArray | null;
  let found = false;

  while ((match = CARGO_SUMMARY_PATTERN.exec(original)) !== null) {
    found = true;
    counts.passed += Number.parseInt(match[1], 10);
    counts.failed += Number.parseInt(match[2], 10);
    counts.ignored += Number.parseInt(match[3], 10);
  }

  if (!found) {
    return null;
  }

  return buildSummary("cargo", counts, collectFailureNames(lines), "high");
}

function parseJsRunner(lines: string[]): ParsedTestSummary | null {
  const summaryLines: Array<{ framework: "vitest" | "jest"; line: string }> = [];

  for (const line of lines) {
    if (/^\s*Tests:\s+/.test(line)) {
      summaryLines.push({ framework: "jest", line });
    } else if (/^\s*Tests\s+/.test(line)) {
      summaryLines.push({ framework: "vitest", line });
    }
  }

  if (summaryLines.length === 0) {
    return null;
  }

  const counts = emptyCounts();
  for (const summary of summaryLines) {
    addTokenCounts(counts, summary.line);
  }

  if (countTotal(counts) === 0) {
    return null;
  }

  const framework = summaryLines[0].framework;
  const mixed =
    summaryLines.length > 1 || summaryLines.some((entry) => entry.framework !== framework);
  const confidence: TestSummaryConfidence = mixed || counts.xfailSeen ? "low" : "high";

  return buildSummary(framework, counts, collectFailureNames(lines), confidence);
}

function parsePytest(lines: string[]): ParsedTestSummary | null {
  const framedLines = lines.filter((line) => {
    const trimmed = line.trim();
    return /^=+.*=+$/.test(trimmed) && hasTokenCount(line);
  });

  if (framedLines.length > 0) {
    const counts = emptyCounts();
    addTokenCounts(counts, framedLines[framedLines.length - 1]);
    if (countTotal(counts) === 0) {
      return null;
    }
    const confidence: TestSummaryConfidence =
      framedLines.length > 1 || counts.xfailSeen ? "low" : "high";
    return buildSummary("pytest", counts, collectFailureNames(lines), confidence);
  }

  const unframedLine = [...lines].reverse().find((line) => {
    const trimmed = line.trim();
    return (
      !/^\s*Tests\b/.test(line) &&
      PYTEST_TIME_SUFFIX_PATTERN.test(trimmed) &&
      hasTokenCount(trimmed)
    );
  });

  if (!unframedLine) {
    return null;
  }

  const counts = emptyCounts();
  addTokenCounts(counts, unframedLine);
  if (countTotal(counts) === 0) {
    return null;
  }
  const confidence: TestSummaryConfidence = counts.xfailSeen ? "low" : "medium";
  return buildSummary("pytest", counts, collectFailureNames(lines), confidence);
}

function parseNodeRunner(lines: string[]): ParsedTestSummary | null {
  const counts = emptyCounts();
  let hasTestsTotal = false;
  let sawPass = false;
  let sawFail = false;
  let summaryLines = 0;

  for (const line of lines) {
    const match = line.match(NODE_SUMMARY_LINE_PATTERN);
    if (!match) {
      continue;
    }
    const label = match[1];
    const value = Number.parseInt(match[2], 10);
    if (!Number.isFinite(value)) {
      continue;
    }
    if (label === "tests") {
      hasTestsTotal = true;
    } else if (label === "pass") {
      counts.passed += value;
      sawPass = true;
      summaryLines += 1;
    } else if (label === "fail") {
      counts.failed += value;
      sawFail = true;
      summaryLines += 1;
    } else if (label === "cancelled" || label === "skipped" || label === "todo") {
      counts.skipped += value;
    }
  }

  if (!hasTestsTotal || !sawPass || !sawFail) {
    return null;
  }

  const confidence: TestSummaryConfidence = summaryLines > 2 ? "low" : "high";
  return buildSummary("node", counts, collectFailureNames(lines), confidence);
}

function parseGeneric(lines: string[]): ParsedTestSummary | null {
  const counts = emptyCounts();

  for (const line of lines) {
    if (
      /^\s*Test Files\b/.test(line) ||
      /^\s*Test Suites:/.test(line) ||
      /^\s*Tests(?::|\s)/.test(line) ||
      /^\s*test result:/.test(line)
    ) {
      continue;
    }
    addTokenCounts(counts, line);
  }

  if (countTotal(counts) === 0) {
    return null;
  }
  return buildSummary("generic", counts, [], "low");
}

export function parseTestSummaryDetailed(
  output: string | null | undefined,
  options?: ParseTestSummaryOptions,
): ParsedTestSummary | null {
  if (!output) {
    return null;
  }

  const cleaned = stripAnsi(output);
  if (!cleaned.trim()) {
    return null;
  }

  const truncatedInput = Boolean(options?.truncated) || OUTPUT_OMITTED_PATTERN.test(cleaned);
  const lines = cleaned.split(/\r?\n/);

  const parsed =
    parseCargo(lines, cleaned) ??
    parseJsRunner(lines) ??
    parsePytest(lines) ??
    parseNodeRunner(lines) ??
    parseGeneric(lines) ??
    (NO_TESTS_PATTERN.test(cleaned)
      ? buildSummary("generic", emptyCounts(), collectFailureNames(lines), "low")
      : null);

  if (!parsed) {
    return null;
  }

  if (truncatedInput) {
    return { ...parsed, confidence: "low", truncatedInput: true };
  }

  return parsed;
}
