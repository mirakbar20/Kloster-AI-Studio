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

  return invoke<T>(command, args);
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
