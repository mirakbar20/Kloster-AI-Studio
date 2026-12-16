import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  applyStagedChange,
  getStagedChange,
  listStagedChanges,
  rejectStagedChange,
  stageFileChange,
} from "@/services/staged-changes";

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

describe("staged change services", () => {
  beforeEach(() => {
    setDesktopRuntime(true);
    mocks.invoke.mockReset();
    mocks.invoke.mockResolvedValue(undefined);
  });

  it("invokes the staged change review commands", async () => {
    await listStagedChanges("project-1");
    expect(mocks.invoke).toHaveBeenLastCalledWith("list_staged_changes", {
      projectId: "project-1",
    });

    await getStagedChange("change-1");
    expect(mocks.invoke).toHaveBeenLastCalledWith("get_staged_change", {
      id: "change-1",
    });

    await applyStagedChange("change-1");
    expect(mocks.invoke).toHaveBeenLastCalledWith("apply_staged_change", {
      id: "change-1",
    });

    await rejectStagedChange("change-1");
    expect(mocks.invoke).toHaveBeenLastCalledWith("reject_staged_change", {
      id: "change-1",
    });
  });

  it("stages a file change with chat and agent run metadata", async () => {
    await stageFileChange({
      projectId: "project-1",
      chatId: "chat-1",
      agentRunId: "run-1",
      relativePath: "src/main.ts",
      changeKind: "modify",
      content: "export {};",
    });

    expect(mocks.invoke).toHaveBeenLastCalledWith("stage_file_change", {
      projectId: "project-1",
      chatId: "chat-1",
      agentRunId: "run-1",
      relativePath: "src/main.ts",
      changeKind: "modify",
      content: "export {};",
    });
  });
});
