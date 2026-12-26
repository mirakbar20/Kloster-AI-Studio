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
          waiting: false,
        }),
      { wrapper },
    );
    await act(async () => Promise.resolve());
    expect(mocks.approveDurableOperation).not.toHaveBeenCalled();
  });

  it("approves and executes a pending file change, then invalidates", async () => {
    useUIStore.getState().enableAutoPilot("chat-1");
    renderHook(
      () =>
        useAutoPilot({
          run: run("awaiting_approval"),
          operations: [operation("pending", "not_started")],
          commands: [],
          loading: false,
          workError: null,
          waiting: false,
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
    useUIStore.getState().enableAutoPilot("chat-1");
    renderHook(
      () =>
        useAutoPilot({
          run: run("awaiting_approval"),
          operations: [],
          commands: [command("pending", "not_started")],
          loading: false,
          workError: null,
          waiting: false,
        }),
      { wrapper },
    );

    await waitFor(() => expect(mocks.executeDurableCommand).toHaveBeenCalledWith("cmd-1", 4));
    expect(mocks.approveDurableCommand).toHaveBeenCalledWith("cmd-1", 3, true);
  });

  it("resumes a settled run once", async () => {
    useUIStore.getState().enableAutoPilot("chat-1");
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
          waiting: false,
          onContinue,
        }),
      {
        wrapper,
        initialProps: {
          operations: [operation("approved", "running")],
          commands: [],
        },
      },
    );

    await act(async () => Promise.resolve());
    expect(onContinue).not.toHaveBeenCalled();
    expect(mocks.approveDurableOperation).not.toHaveBeenCalled();

    rerender({ operations: [operation("approved", "succeeded")], commands: [] });
    await waitFor(() => expect(onContinue).toHaveBeenCalledWith(settled));
    expect(onContinue).toHaveBeenCalledTimes(1);
  });

  it("stops Autopilot and reports an error when an automatic action fails", async () => {
    useUIStore.getState().enableAutoPilot("chat-1");
    mocks.approveDurableOperation.mockRejectedValue(new Error("stale"));

    const { result } = renderHook(
      () =>
        useAutoPilot({
          run: run("awaiting_approval"),
          operations: [operation("pending", "not_started")],
          commands: [],
          loading: false,
          workError: null,
          waiting: false,
        }),
      { wrapper },
    );

    await waitFor(() => expect(result.current.error).toBeTruthy());
    expect(useUIStore.getState().autoPilot).toBeNull();
  });

  function watch(initial: Partial<Parameters<typeof useAutoPilot>[0]>) {
    const props = {
      run: run("awaiting_approval"),
      operations: [] as DurableOperationSummary[],
      commands: [] as DurableCommandSummary[],
      loading: false,
      workError: null,
      waiting: false,
      onContinue: vi.fn(),
      ...initial,
    };
    // The same objects on every render, as the query cache gives them.
    const view = renderHook((current: typeof props) => useAutoPilot(current), {
      wrapper,
      initialProps: props,
    });
    return { ...view, props };
  }

  const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 0))));

  it.each([
    ["failed", "failed"],
    ["timed out", "timed_out"],
    ["was stopped by the person", "cancelled"],
    ["has an unknown outcome", "unknown"],
  ])("runs nothing more and turns off after a command that %s", async (_, state) => {
    useUIStore.getState().enableAutoPilot("chat-1");
    const finished = { ...command("approved", state), id: "cmd-0", finishedAt: Date.now() + 1 };
    const { result, props } = watch({ commands: [finished, command("pending", "not_started")] });
    await settle();

    expect(mocks.approveDurableCommand).not.toHaveBeenCalled();
    expect(props.onContinue).not.toHaveBeenCalled();
    expect(useUIStore.getState().autoPilot).toBeNull();
    expect(result.current.error).toBeTruthy();
  });

  it("goes on after a failure that the person already knew when they turned it on", async () => {
    const failed = { ...command("approved", "failed"), id: "cmd-0", finishedAt: Date.now() - 1000 };
    useUIStore.getState().enableAutoPilot("chat-1");
    watch({ commands: [failed, command("pending", "not_started")] });

    await waitFor(() => expect(mocks.executeDurableCommand).toHaveBeenCalledWith("cmd-1", 4));
  });

  it("turns off when a file could not be written, although the host answers without an error", async () => {
    mocks.executeDurableOperation.mockResolvedValue({
      outcome: "failed",
      errorCode: "file_conflict",
      error: "changed",
    });
    useUIStore.getState().enableAutoPilot("chat-1");
    const { result } = watch({ operations: [operation("pending", "not_started")] });

    await waitFor(() => expect(result.current.error).toMatch(/changed in the meantime/));
    expect(useUIStore.getState().autoPilot).toBeNull();
  });

  it.each([
    ["steps", { stepsUsed: 25, toolCallsUsed: 3 }],
    ["tool calls", { stepsUsed: 3, toolCallsUsed: 100 }],
  ])("leaves the decision to go past the limit of %s to the person", async (_, used) => {
    useUIStore.getState().enableAutoPilot("chat-1");
    const { props } = watch({
      run: {
        ...run("awaiting_operation_results"),
        ...used,
        loopLimits: { maxSteps: 25, maxToolCalls: 100 },
      } as DurableAgentRun,
      operations: [operation("approved", "succeeded")],
    });
    await settle();

    expect(props.onContinue).not.toHaveBeenCalled();
    expect(useUIStore.getState().autoPilot).not.toBeNull();
  });

  it("does nothing in a task that it was not turned on for", async () => {
    useUIStore.getState().enableAutoPilot("chat-2");
    const { result } = watch({ commands: [command("pending", "not_started")] });
    await settle();

    expect(result.current.active).toBe(false);
    expect(mocks.approveDurableCommand).not.toHaveBeenCalled();
  });

  it("waits while another task is at work and goes on afterwards", async () => {
    useUIStore.getState().enableAutoPilot("chat-1");
    const { props, rerender } = watch({
      run: run("awaiting_operation_results"),
      operations: [operation("approved", "succeeded")],
      waiting: true,
    });
    await settle();
    expect(props.onContinue).not.toHaveBeenCalled();

    rerender({ ...props, waiting: false });
    expect(props.onContinue).toHaveBeenCalledTimes(1);
  });

  it("takes the next change that arrived while the first one was still being refreshed", async () => {
    let refreshed: () => void = () => undefined;
    mocks.invalidateDurableWorkflow.mockReturnValue(
      new Promise<void>((done) => {
        refreshed = done;
      }),
    );
    useUIStore.getState().enableAutoPilot("chat-1");
    const { props, rerender } = watch({ operations: [operation("pending", "not_started")] });
    await waitFor(() => expect(mocks.invalidateDurableWorkflow).toHaveBeenCalled());

    rerender({
      ...props,
      operations: [
        operation("approved", "succeeded"),
        { ...operation("pending", "not_started"), id: "op-2" },
      ],
    });
    expect(mocks.approveDurableOperation).toHaveBeenCalledTimes(1);

    refreshed();
    await waitFor(() => expect(mocks.approveDurableOperation).toHaveBeenCalledWith("op-2", 3));
  });
});
