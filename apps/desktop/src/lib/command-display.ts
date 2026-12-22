export interface DisplayToken {
  text: string;
  /** True when the text stands for characters that would otherwise be invisible. */
  marker: boolean;
}

const MIN_COLLAPSED_RUN = 4;
const HIDDEN_CHARACTER = /[\p{C}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}\u2800]|(?! )\p{Zs}/u;
const RUNS = / {4,}|\n{4,}|[^\n ]+| +|\n+/gu;

function describe(character: string): string {
  switch (character) {
    case "\n":
      return "\\n";
    case "\r":
      return "\\r";
    case "\t":
      return "\\t";
    default:
      return `U+${(character.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, "0")}`;
  }
}

/**
 * Splits text so that nothing in it can hide on screen: line breaks, long padding, control
 * characters, zero-width characters, and direction overrides all become visible markers.
 */
export function toDisplayTokens(value: string): DisplayToken[] {
  const tokens: DisplayToken[] = [];
  const push = (text: string, marker: boolean) => {
    const last = tokens.at(-1);

    if (last && !marker && !last.marker) {
      last.text += text;
    } else {
      tokens.push({ text, marker });
    }
  };

  for (const run of value.match(RUNS) ?? []) {
    if (run.length >= MIN_COLLAPSED_RUN && run.startsWith(" ")) {
      push(`[${run.length} spaces]`, true);
    } else if (run.length >= MIN_COLLAPSED_RUN && run.startsWith("\n")) {
      push(`[${run.length} line breaks]`, true);
    } else {
      for (const character of run) {
        if (HIDDEN_CHARACTER.test(character)) {
          push(`[${describe(character)}]`, true);
        } else {
          push(character, false);
        }
      }
    }
  }

  return tokens;
}

export function toVisibleText(value: string): string {
  return toDisplayTokens(value)
    .map((token) => token.text)
    .join("");
}

/** One-line form with quoting that cannot be confused with separate arguments. */
export function formatCommandLine(program: string, commandArguments: readonly string[]): string {
  return [program, ...commandArguments]
    .map((argument) => {
      if (argument.length > 0 && !/[\s"]/.test(argument)) {
        return toVisibleText(argument);
      }

      const escaped = argument.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\+)$/, "$1$1");
      return `"${toVisibleText(escaped)}"`;
    })
    .join(" ");
}
