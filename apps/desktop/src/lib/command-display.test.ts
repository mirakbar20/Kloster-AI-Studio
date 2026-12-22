import { describe, expect, it } from "vitest";
import { formatCommandLine, toDisplayTokens, toVisibleText } from "@/lib/command-display";

describe("command display", () => {
  it("leaves ordinary text unchanged", () => {
    expect(toVisibleText("src/app one.ts --flag=1 тест 你好")).toBe(
      "src/app one.ts --flag=1 тест 你好",
    );
  });

  it("marks characters that could hide or reorder a payload", () => {
    expect(toVisibleText("a\nb\tc\rd")).toBe("a[\\n]b[\\t]c[\\r]d");
    expect(toVisibleText("x\u202Ey\u200Bz\u00A0\u3164")).toBe(
      "x[U+202E]y[U+200B]z[U+00A0][U+3164]",
    );
    expect(toVisibleText("\u{E0041}")).toBe("[U+E0041]");
  });

  it("collapses padding instead of letting it push text away", () => {
    expect(toVisibleText(`safe${" ".repeat(600)}evil`)).toBe("safe[600 spaces]evil");
    expect(toVisibleText(`safe${"\n".repeat(600)}evil`)).toBe("safe[600 line breaks]evil");
  });

  it("separates markers from literal text that looks the same", () => {
    expect(toDisplayTokens("[\\n]\n")).toEqual([
      { text: "[\\n]", marker: false },
      { text: "[\\n]", marker: true },
    ]);
  });

  it("quotes arguments so one cannot pass for several", () => {
    expect(formatCommandLine("git", ["status", "--short"])).toBe("git status --short");
    expect(formatCommandLine("tool", ['a" --safe "b', ""])).toBe('tool "a\\" --safe \\"b" ""');
  });
});
