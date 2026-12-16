export interface TestSummary {
  passed: number;
  failed: number;
  ignored: number;
  skipped: number;
  failures: string[];
}

function emptySummary(): TestSummary {
  return { passed: 0, failed: 0, ignored: 0, skipped: 0, failures: [] };
}

const ANSI_PATTERN = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, "g");

function addFailure(summary: TestSummary, raw: string) {
  const name = raw
    .replace(ANSI_PATTERN, "")
    .replace(/\s+\d+(?:\.\d+)?\s*m?s\s*$/, "")
    .trim()
    .slice(0, 240);

  if (name && !summary.failures.includes(name) && summary.failures.length < 12) {
    summary.failures.push(name);
  }
}

function addFailureLines(summary: TestSummary, lines: string[]) {
  for (const raw of lines) {
    const line = raw.replace(ANSI_PATTERN, "");

    const cargo = line.match(/^----\s+(.+?)\s+stdout\s+----$/);
    if (cargo) {
      addFailure(summary, cargo[1]);
      continue;
    }

    const pytest = line.match(/^(?:FAILED|ERROR)\s+(.+?)(?:\s+-\s+.*)?$/);
    if (pytest) {
      addFailure(summary, pytest[1]);
      continue;
    }

    const runner = line.match(/^\s*(?:FAIL|×|✕|✗|●)\s+(.+)$/);
    if (runner) {
      addFailure(summary, runner[1]);
    }
  }
}

function addTokenCounts(summary: TestSummary, line: string) {
  const pattern = /(\d+)\s+(passed|failed|skipped|todo|ignored|errors?|xfailed|xpassed)\b/gi;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(line)) !== null) {
    const count = Number.parseInt(match[1], 10);
    const label = match[2].toLowerCase();

    if (label === "passed" || label === "xpassed") {
      summary.passed += count;
    } else if (
      label === "failed" ||
      label === "error" ||
      label === "errors" ||
      label === "xfailed"
    ) {
      summary.failed += count;
    } else if (label === "ignored") {
      summary.ignored += count;
    } else {
      summary.skipped += count;
    }
  }
}

export function parseTestSummary(stdout: string | null | undefined): TestSummary | null {
  if (!stdout) {
    return null;
  }

  const cargoPattern = /test result:\s+\w+\.\s+(\d+) passed;\s+(\d+) failed;\s+(\d+) ignored;/g;
  const cargo = emptySummary();
  let cargoMatch: RegExpExecArray | null;
  let cargoFound = false;

  while ((cargoMatch = cargoPattern.exec(stdout)) !== null) {
    cargoFound = true;
    cargo.passed += Number.parseInt(cargoMatch[1], 10);
    cargo.failed += Number.parseInt(cargoMatch[2], 10);
    cargo.ignored += Number.parseInt(cargoMatch[3], 10);
  }

  if (cargoFound) {
    addFailureLines(cargo, stdout.split(/\r?\n/));
    return cargo;
  }

  const lines = stdout.split(/\r?\n/);
  const testsLine = lines.find((line) => /^\s*Tests\s+/.test(line));

  if (testsLine) {
    const summary = emptySummary();
    addTokenCounts(summary, testsLine);

    if (summary.passed + summary.failed + summary.ignored + summary.skipped > 0) {
      addFailureLines(summary, lines);
      return summary;
    }
  }

  const pytestLine = [...lines]
    .reverse()
    .find(
      (line) =>
        !/^\s*Tests\s+/.test(line) &&
        /\b\d+\s+(passed|failed|skipped|error|errors|xfailed|xpassed)\b/i.test(line),
    );

  if (pytestLine) {
    const summary = emptySummary();
    addTokenCounts(summary, pytestLine);

    if (summary.passed + summary.failed + summary.ignored + summary.skipped > 0) {
      addFailureLines(summary, lines);
      return summary;
    }
  }

  return null;
}
