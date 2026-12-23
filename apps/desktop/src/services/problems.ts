import { invokeDesktop, noteProblem } from "@/services/tauri";

export interface Problem {
  lastAt: number;
  count: number;
  version: string;
  kind: "command" | "screen" | "crash" | "start";
  place: string;
  code: string;
}

export interface ProblemReport {
  version: string;
  system: string;
  architecture: string;
  package: string;
  webView: string | null;
  problems: Problem[];
}

export const REPORT_ADDRESS = "github.com/mirakbar20/Kloster-AI-Studio/issues";

export function noteScreenProblem(error: unknown): void {
  const name = error instanceof Error && /^[A-Za-z]{1,40}$/.test(error.name) ? error.name : "Error";
  const place =
    error instanceof Error ? /[\w-]{1,80}\.js:\d{1,7}:\d{1,7}/.exec(error.stack ?? "") : null;

  noteProblem("screen", place?.[0] ?? "unknown", name);
}

export async function getProblemReport(): Promise<ProblemReport> {
  return invokeDesktop<ProblemReport>("get_problem_report");
}

export async function clearProblems(): Promise<void> {
  return invokeDesktop<void>("clear_problems");
}

/** The report stays in English, like every stored record, so that one person can read them all. */
export function formatReport(report: ProblemReport): string {
  const lines = report.problems.map(({ lastAt, count, version, kind, place, code }) => {
    const time = new Date(lastAt).toISOString().slice(0, 16).replace("T", " ");
    const times = count > 1 ? `, ${count} times` : "";
    const other = version === report.version ? "" : `, version ${version}`;
    return `${time}  ${kind}  ${place}  ${code}${times}${other}`;
  });

  return [
    `Kloster ${report.version} (${report.package}, ${report.architecture})`,
    report.system,
    report.webView ? `Web view ${report.webView}` : null,
    "",
    lines.length > 0
      ? "Problems in the last 30 days, UTC time:"
      : "No problems in the last 30 days.",
    ...lines,
  ]
    .filter((line) => line !== null)
    .join("\n");
}
