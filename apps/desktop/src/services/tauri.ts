import { invoke } from "@tauri-apps/api/core";

export class DesktopOnlyError extends Error {
  constructor() {
    super("Local project access requires the Kloster desktop app.");
    this.name = "DesktopOnlyError";
  }
}

export function isDesktopRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export async function invokeDesktop<T>(
  command: string,
  args?: Record<string, unknown>,
): Promise<T> {
  if (!isDesktopRuntime()) {
    throw new DesktopOnlyError();
  }

  try {
    return await invoke<T>(command, args);
  } catch (error) {
    noteCommandProblem(command, error);
    throw error;
  }
}

/** Answers to the person's own decision, not problems. */
const DECISIONS = new Set([
  "approval_declined",
  "chat_run_active",
  "command_cancelled",
  "dialog_already_open",
  "operation_cancelled",
  "run_cancelled",
]);

/**
 * Adds an entry to the list on this computer that the person can copy into a report. Only names from
 * our own code go in. The text of an error can hold a path or a part of a file, so it never does.
 */
export function noteProblem(kind: "command" | "screen", place: string, code: string): void {
  if (isDesktopRuntime()) {
    void invoke("record_problem", { kind, place, code }).catch(() => undefined);
  }
}

export function noteCommandProblem(command: string, error: unknown): void {
  const code = errorCode(error) ?? "unknown";

  if (!DECISIONS.has(code)) {
    noteProblem("command", command, code);
  }
}

export function toErrorMessage(error: unknown): string {
  if (typeof error === "string") {
    return error;
  }

  if (error && typeof error === "object" && "message" in error) {
    const message = (error as { message?: unknown }).message;

    if (typeof message === "string" && message.length > 0) {
      return message;
    }
  }

  if (error instanceof Error && error.message.length > 0) {
    return error.message;
  }

  return "Something went wrong.";
}

/** The native host's code for an error, when it has one. */
export function errorCode(error: unknown): string | null {
  const code = error && typeof error === "object" ? (error as { code?: unknown }).code : null;
  return typeof code === "string" && /^[a-z_]{1,64}$/.test(code) ? code : null;
}
