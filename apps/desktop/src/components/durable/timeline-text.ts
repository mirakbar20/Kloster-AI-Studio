import { getMessages } from "@/i18n";
import { describeRecordedError } from "@/i18n/errors";
import { labelFor } from "@/i18n/label";
import type { TimelineItem } from "@/types/durable-agent";

export type ToolStep =
  | { kind: "read"; subject: string }
  | { kind: "looked"; subject: string }
  | { kind: "searched"; subject: string }
  | { kind: "project"; subject: null };

/** The host writes tool calls as one English line, such as `read_file src/a.ts (start 1, count 40)`. */
export function readToolStep(title: string): ToolStep | null {
  const read = /^read_file (.+) \(start \d+, count \d+\)$/s.exec(title);

  if (read) {
    return { kind: "read", subject: read[1] };
  }

  const looked = /^list_files (.+) \(depth \d+\)$/s.exec(title);

  if (looked) {
    return { kind: "looked", subject: looked[1] };
  }

  const searched = /^search_files "(.*)" in .+ \(glob .*, limit \d+\)$/s.exec(title);

  if (searched) {
    return { kind: "searched", subject: searched[1] };
  }

  return title === "project_info" ? { kind: "project", subject: null } : null;
}

function describeTool(title: string): string {
  const { step } = getMessages().run;
  const tool = readToolStep(title);

  switch (tool?.kind) {
    case "read":
      return step.readFile(tool.subject);
    case "looked":
      return step.listFiles(tool.subject);
    case "searched":
      return step.searchFiles(tool.subject);
    case "project":
      return step.projectInfo;
    default:
      return title;
  }
}

function describeFileChange(title: string): string {
  const { step } = getMessages().run;
  const match = /^(Create|Modify|Delete) (.+)$/s.exec(title);

  switch (match?.[1]) {
    case "Create":
      return step.create(match[2]);
    case "Modify":
      return step.modify(match[2]);
    case "Delete":
      return step.delete(match[2]);
    default:
      return title;
  }
}

/** The host records a refusal like an error. It is what the user decided. */
function describeDecision(code: string): string | null {
  const { state } = getMessages().run;

  switch (code) {
    case "command_rejected":
    case "operation_rejected":
      return state.rejected;
    case "command_cancelled":
    case "operation_cancelled":
      return state.cancelled;
    default:
      return null;
  }
}

function describeCommandPart(part: string): string {
  const { run, workflow } = getMessages();
  const exit = /^Exit code (-?\d+)$/.exec(part);

  if (exit) {
    return run.exitCode(Number(exit[1]));
  }

  if (part.startsWith("Outcome unknown")) {
    return run.state.outcomeUnknown;
  }

  if (part.startsWith("User-attested")) {
    return run.state.recordedByYou;
  }

  if (part === "Verification required") {
    return workflow.unknown.stillNeeded;
  }

  const outcome = /^(?:Verified|Verification): (\w+)$/.exec(part);

  return outcome
    ? labelFor(workflow.unknown.outcomes, outcome[1])
    : (describeDecision(part) ?? describeRecordedError(part, null) ?? part);
}

/** Codes that repeat what the other parts of the line already say. */
const REPEATED_CODES = new Set([
  "command_failed",
  "command_outcome_unknown",
  "command_outcome_user_attested",
]);

function describeCommandLine(detail: string): string {
  const parts = detail.split("; ");

  return parts
    .filter((part) => parts.length === 1 || !REPEATED_CODES.has(part))
    .map(describeCommandPart)
    .join(", ");
}

function describeRecordedLine(detail: string): string {
  const [code, ...message] = detail.split(": ");

  return (
    describeDecision(code) ??
    describeRecordedError(code, message.join(": ") || code) ??
    detail
  );
}

/**
 * One line of a task's history in the interface language. The host stores these lines in English,
 * so a line this version does not know is shown as it was saved.
 */
export function describeTimelineItem(item: Pick<TimelineItem, "kind" | "title" | "detail">): {
  title: string;
  detail: string | null;
} {
  const t = getMessages().run;
  const detail = item.detail?.trim() || null;

  switch (item.kind) {
    case "plan":
      return {
        title: item.title.startsWith("Plan revised") ? t.step.planChanged : t.step.planned,
        detail,
      };
    case "checkpoint": {
      const checkpoint = /^Checkpoint (\d+)/.exec(item.title);
      return checkpoint
        ? { title: t.step.saved(Number(checkpoint[1])), detail: null }
        : { title: item.title, detail };
    }
    case "tool":
      return {
        title: describeTool(item.title),
        detail: detail ? describeRecordedLine(detail) : null,
      };
    case "file_operation":
      return {
        title: describeFileChange(item.title),
        detail: detail ? describeRecordedLine(detail) : null,
      };
    case "command":
      return {
        title: item.title.startsWith("Run ")
          ? t.step.runCommand(item.title.slice("Run ".length))
          : item.title,
        detail: detail ? describeCommandLine(detail) : null,
      };
    default:
      if (Object.hasOwn(t.timeline, item.title)) {
        return {
          title: t.timeline[item.title],
          detail: detail === "Nothing in it was run" ? t.step.nothingRun : null,
        };
      }

      return { title: item.title, detail };
  }
}
