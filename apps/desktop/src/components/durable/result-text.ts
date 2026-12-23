/** The recorded result of an action as text. */
export function resultText(result: unknown): string | null {
  if (result === null || result === undefined) {
    return null;
  }

  if (typeof result === "string") {
    return result;
  }

  try {
    return JSON.stringify(result, null, 2) ?? String(result);
  } catch {
    return String(result);
  }
}
