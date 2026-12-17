import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runProjectAgent } from "@/services/agent-run";
import type { Project } from "@/types/project";

const mocks = vi.hoisted(() => ({
  createAgentRun: vi.fn(),
  updateAgentRun: vi.fn(),
  appendAgentStep: vi.fn(),
  buildProjectContext: vi.fn(),
  startCompletionStream: vi.fn(),
}));

vi.mock("@/services/agent", () => ({
  createAgentRun: mocks.createAgentRun,
  updateAgentRun: mocks.updateAgentRun,
  appendAgentStep: mocks.appendAgentStep,
}));

vi.mock("@/services/agent-context", () => ({
  buildProjectContext: mocks.buildProjectContext,
}));

vi.mock("@/services/ai", () => ({
  startCompletionStream: mocks.startCompletionStream,
}));

vi.mock("@/services/agent-tools", () => ({
  AGENT_TOOLS: [],
  executeAgentTool: vi.fn(),
  rejectPendingAgentOperation: vi.fn(),
}));

vi.mock("@/services/tauri", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/tauri")>();
  return { ...actual, toErrorMessage: (error: unknown) => String(error) };
});

const project: Project = {
  id: "project-1",
  name: "Timeout Fixture",
  rootPath: "D:\\fixture",
  createdAt: 1,
  updatedAt: 1,
  lastOpenedAt: null,
};

describe("runProjectAgent timeout", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mocks.createAgentRun.mockReset();
    mocks.updateAgentRun.mockReset();
    mocks.appendAgentStep.mockReset();
    mocks.buildProjectContext.mockReset();
    mocks.startCompletionStream.mockReset();

    mocks.createAgentRun.mockResolvedValue({
      id: "run-1",
      chatId: "chat-1",
      goal: "Wait forever",
      mode: "agent",
      provider: "openai",
      modelId: "mock-model",
      status: "running",
      summary: null,
      error: null,
      stepCount: 0,
      createdAt: 1,
      updatedAt: 1,
      finishedAt: null,
    });
    mocks.updateAgentRun.mockImplementation(async (id: string, input: Record<string, unknown>) => ({
      id,
      chatId: "chat-1",
      goal: "Wait forever",
      mode: "agent",
      provider: "openai",
      modelId: "mock-model",
      stepCount: 1,
      createdAt: 1,
      updatedAt: 2,
      finishedAt: 2,
      ...input,
    }));
    mocks.appendAgentStep.mockImplementation(
      async (runId: string, input: Record<string, unknown>) => ({
        id: `step-${Date.now()}`,
        runId,
        stepIndex: 1,
        ...input,
        createdAt: 1,
      }),
    );
    mocks.buildProjectContext.mockResolvedValue("Timeout fixture context");
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("marks the run failed at the 120-second limit when the provider never responds", async () => {
    const cancel = vi.fn(async () => true);
    mocks.startCompletionStream.mockReturnValue({
      requestId: "request-1",
      started: new Promise<void>(() => {}),
      cancel,
    });

    const pending = runProjectAgent({
      project,
      chatId: "chat-1",
      goal: "Wait forever",
      model: { provider: "openai", model: "mock-model", displayName: "Mock" },
      signal: new AbortController().signal,
    });

    await vi.advanceTimersByTimeAsync(120_000);
    const output = await pending;

    expect(output.result.status).toBe("failed");
    expect(output.result.error).toBe("The agent reached the 120-second time limit.");
    expect(cancel).toHaveBeenCalled();
    expect(mocks.updateAgentRun).toHaveBeenLastCalledWith(
      "run-1",
      expect.objectContaining({
        status: "error",
        error: "The agent reached the 120-second time limit.",
      }),
    );
  });
});
