import type { AnswerEnd } from "@kloster/ai-protocol";

/** How much one answer may write. The host lowers this for models that allow less. */
export const ANSWER_TOKENS = 32_000;

/** Why an answer that ended cannot be used, or null when it can. */
export function unusableAnswer(end: AnswerEnd): string | null {
  switch (end) {
    case "refused":
      return "The model declined to answer this request. Change the request or choose another model.";
    case "invalid":
      return "The provider ended this answer because it was not valid. Try again.";
    default:
      return null;
  }
}
