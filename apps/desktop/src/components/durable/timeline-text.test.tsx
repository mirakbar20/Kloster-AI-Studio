import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { recordedProblem } from "@/components/durable/item-state";
import { RunSteps } from "@/components/durable/run-steps";
import { describeTimelineItem, readToolStep } from "@/components/durable/timeline-text";
import { resetUIStoreForTests, useUIStore } from "@/stores/ui-store";
import type { TimelineItem } from "@/types/durable-agent";

function tool(id: string, title: string, status: TimelineItem["status"] = "ok"): TimelineItem {
  return { id, kind: "tool", title, detail: null, status, timestamp: 1 };
}

const read = (path: string) => `read_file ${path} (start 1, count 200)`;

describe("task history", () => {
  beforeEach(() => resetUIStoreForTests());

  it("reads the lines that the host writes", () => {
    expect(readToolStep(read("src/a (copy).ts"))).toEqual({
      kind: "read",
      subject: "src/a (copy).ts",
    });
    expect(readToolStep('search_files "fn main" in src (glob *.rs, limit 50)')).toEqual({
      kind: "searched",
      subject: "fn main",
    });
    expect(readToolStep("a_tool_from_later 1")).toBeNull();
  });

  it("tells them in the chosen language and keeps what it does not know", () => {
    const line = { kind: "file_operation", title: "Modify src/main.ts", detail: null } as const;
    expect(describeTimelineItem(line).title).toBe("Change src/main.ts");
    const call = { kind: "command", title: "Call github: search {}", detail: null } as const;
    expect(describeTimelineItem(call).title).toBe("Action github: search {}");
    useUIStore.getState().setLanguage("ru");
    expect(describeTimelineItem(line).title).toBe("Изменить src/main.ts");
    expect(
      describeTimelineItem({ kind: "tool", title: "a_tool_from_later 1", detail: null }).title,
    ).toBe("a_tool_from_later 1");
  });

  it("tells how a command and a change ended in plain words", () => {
    const command = (detail: string) =>
      describeTimelineItem({ kind: "command", title: "Run pnpm test", detail }).detail;

    expect(command("Exit code 1; command_failed")).toBe("code 1");
    expect(command("command_rejected")).toBe("Rejected");
    expect(
      command(
        "User-attested — no observed exit code; Outcome unknown: App closed; Verified: completed; command_outcome_user_attested",
      ),
    ).toBe("Result recorded by you, Result unknown, It ran to the end");
    expect(
      describeTimelineItem({
        kind: "file_operation",
        title: "Create src/new.ts",
        detail: "operation_rejected: The proposed file operation was rejected by the user.",
      }),
    ).toEqual({ title: "Create src/new.ts", detail: "Rejected" });
  });

  it("joins neighbouring steps of one kind and marks failed ones", () => {
    render(
      <RunSteps
        activity={[
          tool("1", read("src/a.ts")),
          tool("2", read("src/b.ts")),
          tool("3", read("src/a.ts")),
          tool("4", read("src/gone.ts"), "error"),
        ]}
      />,
    );

    const steps = screen.getAllByRole("listitem");
    expect(steps).toHaveLength(2);
    expect(within(steps[0]).getByText("Read 2 files")).toBeInTheDocument();
    expect(within(steps[0]).getByText("src/a.ts, src/b.ts")).toBeInTheDocument();
    expect(steps[1]).toHaveTextContent("Read 1 file (error)");
  });

  it("does not present the user's own decision or an unknown result as an error", () => {
    const problem = (
      errorCode: string,
      executionState: Parameters<typeof recordedProblem>[0]["executionState"],
    ) => recordedProblem({ errorCode, errorMessage: "Saved in English.", executionState });

    expect(problem("command_rejected", "not_required")).toBeNull();
    expect(problem("operation_rejected", "not_required")).toBeNull();
    expect(problem("command_cancelled", "cancelled")).toBeNull();
    expect(problem("command_outcome_user_attested", "unknown")).toBeNull();
    expect(problem("command_failed", "failed")).toBe("The command ended with an error.");
    expect(problem("file_conflict", "failed")).toMatch(/Nothing was written/);
  });
});
