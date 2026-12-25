import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAutoPilot } from "@/hooks/use-auto-pilot";
import { resetUIStoreForTests, useUIStore } from "@/stores/ui-store";
import type {
  DurableAgentRun,
  DurableCommandSummary,
  DurableOperationSummary,
} from "@/types/durable-agent";

const mocks = vi.hoisted(() => ({
  approveDurableOperation: vi.fn(),
  executeDurableOperation: vi.fn(),
  approveDurableCommand: vi.fn(),
  executeDurableCommand: vi.fn(),
  invalidateDurableWorkflow: vi.fn(),
}));

vi.mock("@/services/durable-agent", () => ({
  approveDurableOperation: mocks.approveDurableOperation,
  executeDurableOperation: mocks.executeDurableOperation,
  approveDurableCommand: mocks.approveDurableCommand,
  executeDurableCommand: mocks.executeDurableCommand,
}));

vi.mock("@/hooks/use-durable-workflow", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/hooks/use-durable-workflow")>()),
  invalidateDurableWorkflow: mocks.invalidateDurableWorkflow,
}));

const run = (status: DurableAgentRun["status"]): DurableAgentRun =>
  ({
    id: "run-1",
    chatId: "chat-1",
    projectId: "project-1",
    status,
    runVersion: 3,
  }) as DurableAgentRun;

const operation = (
  decisionState: string,
  executionState: string,
  runVersion = 3,
): DurableOperationSummary =>
  ({
    id: "op-1",
    decisionState,
    executionState,
    runVersion,
  }) as DurableOperationSummary;

const command = (
  decisionState: string,
  executionState: string,
  runVersion = 3,
): DurableCommandSummary =>
  ({
    id: "cmd-1",
    decisionState,
    executionState,
    runVersion,
    acknowledgedAt: null,
    verificationOutcome: null,
  }) as DurableCommandSummary;

function wrapper({ children }: { children: ReactNode }) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}

describe("useAutoPilot", () => {
  beforeEach(() => {
    mocks.approveDurableOperation.mockReset().mockResolvedValue({ summary: { runVersion: 4 } });
    mocks.executeDurableOperation.mockReset().mockResolvedValue({ outcome: "applied" });
    mocks.approveDurableCommand.mockReset().mockResolvedValue({ summary: { runVersion: 4 } });
    mocks.executeDurableCommand.mockReset().mockResolvedValue({ summary: { runVersion: 5 } });
    mocks.invalidateDurableWorkflow.mockReset().mockResolvedValue(undefined);
    resetUIStoreForTests();
  });

  it("does nothing while Autopilot is off", async () => {
    renderHook(
      () =>
        useAutoPilot({
          run: run("awaiting_approval"),
          operations: [operation("pending", "not_started")],
          commands: [],
          loading: false,
          workError: null,
          continuing: false,
        }),
      { wrapper },
    );
    await act(async () => Promise.resolve());
    expect(mocks.approveDurableOperation).not.toHaveBeenCalled();
  });

  it("approves and executes a pending file change, then invalidates", async () => {
    useUIStore.getState().enableAutoPilot();
    renderHook(
      () =>
        useAutoPilot({
          run: run("awaiting_approval"),
          operations: [operation("pending", "not_started")],
          commands: [],
          loading: false,
          workError: null,
          continuing: false,
        }),
      { wrapper },
    );

    await waitFor(() => expect(mocks.executeDurableOperation).toHaveBeenCalledWith("op-1", 4));
    expect(mocks.approveDurableOperation).toHaveBeenCalledWith("op-1", 3);
    expect(mocks.invalidateDurableWorkflow).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ runId: "run-1", operationId: "op-1" }),
    );
  });

  it("approves a command without the system dialog, then runs it", async () => {
    useUIStore.getState().enableAutoPilot();
    renderHook(
      () =>
        useAutoPilot({
          run: run("awaiting_approval"),
          operations: [],
          commands: [command("pending", "not_started")],
          loading: false,
          workError: null,
          continuing: false,
        }),
      { wrapper },
    );

    await waitFor(() => expect(mocks.executeDurableCommand).toHaveBeenCalledWith("cmd-1", 4));
    expect(mocks.approveDurableCommand).toHaveBeenCalledWith("cmd-1", 3, true);
  });

  it("resumes a settled run once and never touches unknown outcomes", async () => {
    useUIStore.getState().enableAutoPilot();
    const onContinue = vi.fn();
    const settled = run("awaiting_operation_results");

    const { rerender } = renderHook(
      ({ operations, commands }) =>
        useAutoPilot({
          run: settled,
          operations,
          commands,
          loading: false,
          workError: null,
          continuing: false,
          onContinue,
        }),
      {
        wrapper,
        initialProps: {
          operations: [operation("approved", "unknown")],
          commands: [],
        },
      },
    );

    await act(async () => Promise.resolve());
    expect(onContinue).not.toHaveBeenCalled();
    expect(mocks.approveDurableOperation).not.toHaveBeenCalled();

    rerender({ operations: [operation("approved", "applied")], commands: [] });
    await waitFor(() => expect(onContinue).toHaveBeenCalledWith(settled));
    expect(onContinue).toHaveBeenCalledTimes(1);
  });

  it("stops Autopilot and reports an error when an automatic action fails", async () => {
    useUIStore.getState().enableAutoPilot();
    mocks.approveDurableOperation.mockRejectedValue(new Error("stale"));

    const { result } = renderHook(
      () =>
        useAutoPilot({
          run: run("awaiting_approval"),
          operations: [operation("pending", "not_started")],
          commands: [],
          loading: false,
          workError: null,
          continuing: false,
        }),
      { wrapper },
    );

    await waitFor(() => expect(result.current.error).toBeTruthy());
    expect(useUIStore.getState().autoPilot).toBe(false);
  });
});
