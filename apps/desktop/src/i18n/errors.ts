import { getMessages } from "@/i18n";
import { INVALID_ANSWER, REFUSED_ANSWER } from "@/lib/answer-end";
import { DesktopOnlyError, toErrorMessage } from "@/services/tauri";

function localizedText(code: unknown): string | null {
  const known: Record<string, string> = getMessages().errors.known;
  return typeof code === "string" && Object.hasOwn(known, code) ? known[code] : null;
}

/**
 * An error for people to read. Services keep `toErrorMessage`: what they save or send to a model
 * must not depend on the interface language.
 */
export function describeError(error: unknown): string {
  if (error instanceof DesktopOnlyError) {
    return getMessages().common.desktopOnly;
  }

  const code = error && typeof error === "object" ? (error as { code?: unknown }).code : null;
  return localizedText(code) ?? toErrorMessage(error);
}

/** Answers that ended badly are saved in English, so that the saved text has one form. */
function localizedAnswerEnd(message: string | undefined): string | null {
  const { problems } = getMessages().chat;

  switch (message) {
    case REFUSED_ANSWER:
      return problems.refused;
    case INVALID_ANSWER:
      return problems.invalidAnswer;
    default:
      return null;
  }
}

/** The same for an error that was saved with a run or a message: its code, and its text. */
export function describeRecordedError(
  code: string | null | undefined,
  message: string | null | undefined,
): string | null {
  const text = message?.trim();
  return localizedText(code) ?? localizedAnswerEnd(text) ?? (text || code?.trim() || null);
}
