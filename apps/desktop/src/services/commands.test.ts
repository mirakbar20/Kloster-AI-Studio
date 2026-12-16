import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  approveCommand,
  cancelCommand,
  getCommand,
  listCommands,
  proposeCommand,
  rejectCommand,
} from "@/services/commands";

const mocks = vi.hoisted(() => ({ invoke: vi.fn() }));

vi.mock("@tauri-apps/api/core", () => {
  class Channel {
    onmessage: ((event: unknown) => void) | null = null;
  }

  return { invoke: mocks.invoke, Channel };
});

describe("command services", () => {
  beforeEach(() => {
    Object.defineProperty(window, "__TAURI_INTERNALS__", {
      configurable: true,
      value: {},
    });
    mocks.invoke.mockReset();
    mocks.invoke.mockResolvedValue(undefined);
  });

  it("invokes terminal command commands with explicit payloads", async () => {
    await proposeCommand({
      projectId: "project-1",
      chatId: "chat-1",
      agentRunId: "run-1",
      program: "pnpm",
      arguments: ["test", "--runInBand"],
      cwdRelative: ".",
      reason: "Run tests",
    });
    expect(mocks.invoke).toHaveBeenLastCalledWith("propose_terminal_command", {
      projectId: "project-1",
      chatId: "chat-1",
      agentRunId: "run-1",
      program: "pnpm",
      arguments: ["test", "--runInBand"],
      cwdRelative: ".",
      reason: "Run tests",
      timeoutSeconds: 120,
    });

    await listCommands("project-1");
    expect(mocks.invoke).toHaveBeenLastCalledWith("list_terminal_commands", {
      projectId: "project-1",
    });

    await getCommand("command-1");
    expect(mocks.invoke).toHaveBeenLastCalledWith("get_terminal_command", {
      id: "command-1",
    });

    await approveCommand("command-1");
    expect(mocks.invoke).toHaveBeenLastCalledWith("approve_terminal_command", {
      id: "command-1",
    });

    await cancelCommand("command-1");
    expect(mocks.invoke).toHaveBeenLastCalledWith("cancel_terminal_command", {
      id: "command-1",
    });

    await rejectCommand("command-1");
    expect(mocks.invoke).toHaveBeenLastCalledWith("reject_terminal_command", {
      id: "command-1",
    });

    const onEvent = vi.fn();
    await approveCommand("command-2", onEvent);
    const [command, payload] = mocks.invoke.mock.calls.at(-1) ?? [];
    expect(command).toBe("approve_terminal_command");
    expect(payload.id).toBe("command-2");
    expect((payload.onEvent as { onmessage?: unknown }).onmessage).toBe(onEvent);
  });
});
