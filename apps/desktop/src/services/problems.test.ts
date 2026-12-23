import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { formatReport, noteScreenProblem, type ProblemReport } from "@/services/problems";
import { invokeDesktop } from "@/services/tauri";

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ invoke }));

function failWith(error: unknown) {
  invoke.mockImplementation(async (command: string) => {
    if (command !== "record_problem") {
      throw error;
    }
  });
}

function recorded() {
  return invoke.mock.calls
    .filter(([command]) => command === "record_problem")
    .map(([, args]) => args);
}

describe("problems", () => {
  beforeEach(() => {
    vi.stubGlobal("__TAURI_INTERNALS__", {});
    invoke.mockReset().mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("notes a failed request by its names and leaves its text and arguments out", async () => {
    const error = { code: "io_error", message: "C:\\Users\\Anna\\shop\\.env: sk-secret" };
    failWith(error);

    await expect(invokeDesktop("read_file_preview", { path: "secret.txt" })).rejects.toBe(error);

    expect(recorded()).toEqual([{ kind: "command", place: "read_file_preview", code: "io_error" }]);
  });

  it("does not take the person's own decision for a problem", async () => {
    failWith({ code: "approval_declined", message: "No." });
    await expect(invokeDesktop("approve_durable_command")).rejects.toBeDefined();
    expect(recorded()).toEqual([]);
  });

  it("goes on when the list cannot be written", async () => {
    invoke.mockRejectedValue({ code: "io_error", message: "The disk is full." });
    await expect(invokeDesktop("list_chats")).rejects.toMatchObject({ code: "io_error" });
    expect(recorded()).toHaveLength(1);
  });

  it("notes where the interface failed, not what the error says", () => {
    const error = new TypeError("Cannot read 'my secret'");
    error.stack = `TypeError: Cannot read 'my secret'
    at Xe (http://tauri.localhost/assets/index-DV0bR_eo.js:12:3456)`;
    noteScreenProblem(error);
    noteScreenProblem("my secret");

    expect(recorded()).toEqual([
      { kind: "screen", place: "index-DV0bR_eo.js:12:3456", code: "TypeError" },
      { kind: "screen", place: "unknown", code: "Error" },
    ]);
  });

  it("writes a report that a person can read", () => {
    const report: ProblemReport = {
      version: "0.2.0",
      system: "Windows 11 [64-bit]",
      architecture: "x86_64",
      package: "nsis",
      webView: null,
      problems: [
        {
          lastAt: Date.UTC(2026, 11, 23, 9, 5),
          count: 3,
          version: "0.1.0",
          kind: "command",
          place: "list_chats",
          code: "database_error",
        },
      ],
    };

    expect(formatReport(report)).toBe(
      [
        "Kloster 0.2.0 (nsis, x86_64)",
        "Windows 11 [64-bit]",
        "",
        "Problems in the last 30 days, UTC time:",
        "2026-12-23 09:05  command  list_chats  database_error, 3 times, version 0.1.0",
      ].join("\n"),
    );
    expect(formatReport({ ...report, problems: [] })).toContain("No problems in the last 30 days.");
  });
});
