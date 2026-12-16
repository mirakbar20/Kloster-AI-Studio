import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  appendAgentStep,
  createAgentRun,
  getProjectInfo,
  listAgentRuns,
  listAgentSteps,
  searchProjectFiles,
  updateAgentRun,
} from "@/services/agent";

const mocks = vi.hoisted(() => ({ invoke: vi.fn() }));

vi.mock("@tauri-apps/api/core", () => ({ invoke: mocks.invoke }));

function setDesktopRuntime(enabled: boolean) {
  if (enabled) {
    Object.defineProperty(window, "__TAURI_INTERNALS__", {
      configurable: true,
      value: {},
    });
  } else {
    Reflect.deleteProperty(window, "__TAURI_INTERNALS__");
  }
}

describe("agent services", () => {
  beforeEach(() => {
    setDesktopRuntime(true);
    mocks.invoke.mockReset();
    mocks.invoke.mockResolvedValue(undefined);
  });

  it("invokes agent run lifecycle commands", async () => {
    await createAgentRun({
      chatId: "chat-1",
      goal: "Inspect auth",
      provider: "openai",
      modelId: "model-1",
    });
    expect(mocks.invoke).toHaveBeenLastCalledWith("create_agent_run", {
      chatId: "chat-1",
      goal: "Inspect auth",
      mode: "agent",
      provider: "openai",
      modelId: "model-1",
    });

    await updateAgentRun("run-1", {
      status: "completed",
      summary: "Done.",
    });
    expect(mocks.invoke).toHaveBeenLastCalledWith("update_agent_run", {
      id: "run-1",
      status: "completed",
      summary: "Done.",
      error: null,
    });

    await appendAgentStep("run-1", {
      kind: "tool",
      title: "read_file",
      detail: "src/auth.ts",
      status: "ok",
    });
    expect(mocks.invoke).toHaveBeenLastCalledWith("append_agent_step", {
      runId: "run-1",
      kind: "tool",
      title: "read_file",
      detail: "src/auth.ts",
      status: "ok",
    });

    await listAgentRuns("chat-1");
    expect(mocks.invoke).toHaveBeenLastCalledWith("list_agent_runs", { chatId: "chat-1" });

    await listAgentSteps("run-1");
    expect(mocks.invoke).toHaveBeenLastCalledWith("list_agent_steps", { runId: "run-1" });
  });

  it("invokes read-only agent tool commands", async () => {
    await searchProjectFiles("project-1", "auth", 20);
    expect(mocks.invoke).toHaveBeenLastCalledWith("search_project_files", {
      projectId: "project-1",
      query: "auth",
      limit: 20,
    });

    await getProjectInfo("project-1");
    expect(mocks.invoke).toHaveBeenLastCalledWith("get_project_info", {
      projectId: "project-1",
    });
  });
});
