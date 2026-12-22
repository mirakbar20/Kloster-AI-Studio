import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CommandPanel } from "@/components/commands/command-panel";
import type { CommandRunDetail, CommandRunSummary } from "@/types/command";
import { renderWithProviders } from "@/test/utils";

const mocks = vi.hoisted(() => ({
  proposeCommand: vi.fn(),
  listCommands: vi.fn(),
  getCommand: vi.fn(),
}));

vi.mock("@/services/commands", () => ({
  proposeCommand: mocks.proposeCommand,
  listCommands: mocks.listCommands,
  getCommand: mocks.getCommand,
  approveCommand: vi.fn(),
  cancelCommand: vi.fn(),
  rejectCommand: vi.fn(),
}));

vi.mock("@/services/tauri", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/tauri")>();

  return {
    ...actual,
    isDesktopRuntime: () => true,
  };
});

function command(id: string, status: CommandRunSummary["status"]): CommandRunSummary {
  return {
    id,
    projectId: "project-1",
    chatId: null,
    agentRunId: null,
    program: "git",
    arguments: ["status", "--short"],
    cwdRelative: ".",
    reason: "Check tree",
    riskLevel: "low",
    status,
    exitCode: null,
    error: null,
    outputTruncated: false,
    timeoutSeconds: 120,
    createdAt: Date.now(),
    startedAt: null,
    finishedAt: null,
  };
}

function detail(summary: CommandRunSummary): CommandRunDetail {
  return { summary, stdout: null, stderr: null };
}

describe("CommandPanel", () => {
  beforeEach(() => {
    localStorage.clear();
    mocks.proposeCommand.mockReset();
    mocks.listCommands.mockReset();
    mocks.getCommand.mockReset();
  });

  it("selects a newly proposed command instead of a stale list entry", async () => {
    const user = userEvent.setup();
    const pending = command("new-command", "pending");
    let commands: CommandRunSummary[] = [];

    mocks.listCommands.mockImplementation(async () => commands);
    mocks.getCommand.mockImplementation(async (id: string) => detail(command(id, "pending")));
    mocks.proposeCommand.mockImplementation(async () => {
      const proposed = detail(pending);
      commands = [pending];
      return proposed;
    });

    renderWithProviders(<CommandPanel projectId="project-1" />);

    await screen.findByText(/No commands yet/);
    await user.click(screen.getByText("New command"));
    await user.type(screen.getByLabelText("Command program"), "git");
    await user.type(screen.getByLabelText("Command arguments"), "status\n--short");
    await user.click(screen.getByRole("button", { name: "Propose command" }));

    expect(await screen.findByRole("button", { name: "Approve & run" })).toBeInTheDocument();
    expect(screen.getAllByText("git status --short").length).toBeGreaterThan(0);

    await waitFor(() => {
      expect(mocks.proposeCommand).toHaveBeenCalledWith(
        expect.objectContaining({
          program: "git",
          arguments: ["status", "--short"],
        }),
      );
    });
  });

  it("shows every argument separately while a command awaits approval", async () => {
    const pending = {
      ...command("cmd-1", "pending"),
      program: "tool",
      arguments: ['a" --safe "b', `x${" ".repeat(400)}y`],
    };
    mocks.listCommands.mockResolvedValue([pending]);
    mocks.getCommand.mockResolvedValue(detail(pending));

    renderWithProviders(<CommandPanel projectId="project-1" />);

    const review = await screen.findByRole("group", { name: "Exact command to review" });
    expect(
      within(review)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(['1a" --safe "b', "2x[400 spaces]y"]);
  });
});
