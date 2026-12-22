import { beforeEach, describe, expect, it, vi } from "vitest";
import { executeAgentTool, AGENT_TOOLS } from "@/services/agent-tools";

const mocks = vi.hoisted(() => ({
  listDirectory: vi.fn(),
  readFilePreview: vi.fn(),
  searchProjectFiles: vi.fn(),
  getProjectInfo: vi.fn(),
  stageFileChange: vi.fn(),
  rejectStagedChange: vi.fn(),
  proposeCommand: vi.fn(),
  rejectCommand: vi.fn(),
}));

vi.mock("@/services/files", () => ({
  listDirectory: mocks.listDirectory,
  readFilePreview: mocks.readFilePreview,
}));

vi.mock("@/services/agent", () => ({
  searchProjectFiles: mocks.searchProjectFiles,
  getProjectInfo: mocks.getProjectInfo,
}));

vi.mock("@/services/staged-changes", () => ({
  stageFileChange: mocks.stageFileChange,
  rejectStagedChange: mocks.rejectStagedChange,
}));

vi.mock("@/services/commands", () => ({
  proposeCommand: mocks.proposeCommand,
  rejectCommand: mocks.rejectCommand,
}));

describe("agent tools", () => {
  beforeEach(() => {
    mocks.listDirectory.mockReset();
    mocks.readFilePreview.mockReset();
    mocks.searchProjectFiles.mockReset();
    mocks.getProjectInfo.mockReset();
    mocks.stageFileChange.mockReset();
    mocks.rejectStagedChange.mockReset();
    mocks.proposeCommand.mockReset();
    mocks.rejectCommand.mockReset();
    mocks.listDirectory.mockResolvedValue({
      relativePath: "",
      truncated: false,
      entries: [
        { name: "src", relativePath: "src", kind: "directory", size: null, isSymlink: false },
        {
          name: "README.md",
          relativePath: "README.md",
          kind: "file",
          size: 10,
          isSymlink: false,
        },
      ],
    });
    mocks.readFilePreview.mockResolvedValue({
      relativePath: "README.md",
      content: "# Demo",
      isBinary: false,
      isTruncated: false,
      size: 6,
    });
    mocks.searchProjectFiles.mockResolvedValue([
      {
        relativePath: "src/auth.ts",
        kind: "content",
        snippet: "bearer token",
      },
    ]);
    mocks.proposeCommand.mockResolvedValue({
      summary: {
        id: "command-1",
        projectId: "project-1",
        chatId: null,
        agentRunId: null,
        program: "pnpm",
        arguments: ["test"],
        cwdRelative: "",
        reason: null,
        riskLevel: "medium",
        status: "pending",
        exitCode: null,
        error: null,
        outputTruncated: false,
        timeoutSeconds: 120,
        createdAt: 1,
        startedAt: null,
        finishedAt: null,
      },
      stdout: null,
      stderr: null,
    });
    mocks.stageFileChange.mockResolvedValue({
      summary: {
        id: "change-1",
        projectId: "project-1",
        chatId: null,
        agentRunId: null,
        relativePath: "src/new.ts",
        changeKind: "create",
        status: "pending",
        error: null,
        createdAt: 1,
        updatedAt: 1,
      },
      baseContent: null,
      proposedContent: "export {};",
    });
    mocks.getProjectInfo.mockResolvedValue({
      name: "Demo",
      rootPath: "D:/demo",
      topLevelEntries: ["src/"],
      hasReadme: true,
      hasGit: false,
      hasPackageJson: true,
      hasCargoToml: false,
      hasPyproject: false,
    });
  });

  it("exposes only allowlisted agent tools", () => {
    expect(AGENT_TOOLS.map((tool) => tool.name)).toEqual([
      "list_files",
      "read_file",
      "search_files",
      "project_info",
      "create_file",
      "edit_file",
      "apply_patch",
      "delete_file",
      "propose_command",
    ]);
  });

  it("lists files and reads text within the project", async () => {
    const listing = await executeAgentTool({ projectId: "project-1" }, "list_files", { path: "" });
    expect(listing.ok).toBe(true);
    expect(listing.content).toContain("src/");
    expect(listing.content).toContain("README.md");

    const file = await executeAgentTool({ projectId: "project-1" }, "read_file", {
      path: "README.md",
    });
    expect(file.ok).toBe(true);
    expect(file.content).toContain("# Demo");
    expect(mocks.readFilePreview).toHaveBeenCalledWith("project-1", "README.md");
  });

  it("slices read_file ranges and rejects invalid or truncated-before-range requests", async () => {
    mocks.readFilePreview.mockResolvedValueOnce({
      relativePath: "src/lines.ts",
      content: "one\ntwo\nthree\nfour\nfive\n",
      isBinary: false,
      isTruncated: false,
      size: 24,
    });

    const range = await executeAgentTool({ projectId: "project-1" }, "read_file", {
      path: "src/lines.ts",
      start_line: 2,
      line_count: 2,
    });
    expect(range.ok).toBe(true);
    expect(range.content).toContain("two\nthree");
    expect(range.content).not.toContain("one");
    expect(range.content).not.toContain("four");
    expect(mocks.readFilePreview).toHaveBeenCalledTimes(1);

    const invalidStart = await executeAgentTool({ projectId: "project-1" }, "read_file", {
      path: "src/lines.ts",
      start_line: 0,
    });
    expect(invalidStart.ok).toBe(false);
    expect(invalidStart.error).toMatch(/start_line/i);

    const invalidCount = await executeAgentTool({ projectId: "project-1" }, "read_file", {
      path: "src/lines.ts",
      line_count: 2001,
    });
    expect(invalidCount.ok).toBe(false);
    expect(invalidCount.error).toMatch(/line_count/i);
    expect(mocks.readFilePreview).toHaveBeenCalledTimes(1);

    mocks.readFilePreview.mockResolvedValueOnce({
      relativePath: "src/lines.ts",
      content: "one\ntwo\n",
      isBinary: false,
      isTruncated: true,
      size: 8,
    });

    const truncated = await executeAgentTool({ projectId: "project-1" }, "read_file", {
      path: "src/lines.ts",
      start_line: 5,
    });
    expect(truncated.ok).toBe(false);
    expect(truncated.error).toMatch(/truncated/i);
  });

  it("excludes sensitive files from listing and reads", async () => {
    mocks.listDirectory.mockResolvedValueOnce({
      relativePath: "",
      truncated: false,
      entries: [
        {
          name: ".env",
          relativePath: ".env",
          kind: "file",
          size: 10,
          isSymlink: false,
        },
      ],
    });

    const listing = await executeAgentTool({ projectId: "project-1" }, "list_files", {});
    expect(listing.ok).toBe(true);
    expect(listing.content).not.toContain(".env");

    const secret = await executeAgentTool({ projectId: "project-1" }, "read_file", {
      path: ".env",
    });
    expect(secret.ok).toBe(false);
    expect(secret.error).toMatch(/sensitive/i);
  });

  it("rejects binary files, invalid searches, and unknown tools", async () => {
    mocks.readFilePreview.mockResolvedValueOnce({
      relativePath: "image.bin",
      content: null,
      isBinary: true,
      isTruncated: false,
      size: 4,
    });
    const binary = await executeAgentTool({ projectId: "project-1" }, "read_file", {
      path: "image.bin",
    });
    expect(binary.ok).toBe(false);

    const invalidSearch = await executeAgentTool({ projectId: "project-1" }, "search_files", {
      query: "",
    });
    expect(invalidSearch.ok).toBe(false);

    const unknown = await executeAgentTool({ projectId: "project-1" }, "write_file", {
      path: "x",
    });
    expect(unknown.ok).toBe(false);
    expect(unknown.error).toMatch(/not allowed/i);
  });

  it("formats search and project info results", async () => {
    const search = await executeAgentTool({ projectId: "project-1" }, "search_files", {
      query: "token",
    });
    expect(search.ok).toBe(true);
    expect(search.content).toContain("src/auth.ts");

    const info = await executeAgentTool({ projectId: "project-1" }, "project_info", {});
    expect(info.ok).toBe(true);
    expect(info.content).toContain("Demo");
  });

  it("does not execute a tool when the signal is already aborted", async () => {
    const controller = new AbortController();
    controller.abort();

    const result = await executeAgentTool(
      { projectId: "project-1" },
      "read_file",
      { path: "README.md" },
      controller.signal,
    );

    expect(result.ok).toBe(false);
    expect(result.errorCode).toBe("cancelled");
    expect(mocks.readFilePreview).not.toHaveBeenCalled();
  });

  it("rejects a staged change when abort arrives immediately after stage resolution", async () => {
    const controller = new AbortController();
    let resolveStage!: (value: { summary: { id: string } }) => void;
    mocks.stageFileChange.mockReturnValueOnce(
      new Promise<{ summary: { id: string } }>((resolve) => {
        resolveStage = resolve;
      }),
    );

    const pending = executeAgentTool(
      { projectId: "project-1", chatId: "chat-1", runId: "run-1" },
      "create_file",
      { path: "src/new.ts", content: "export {};" },
      controller.signal,
    );
    resolveStage({ summary: { id: "change-race" } });
    controller.abort();
    const result = await pending;

    expect(result.ok).toBe(false);
    expect(result.errorCode).toBe("cancelled");
    expect(result.pending).toBeUndefined();
    expect(mocks.rejectStagedChange).toHaveBeenCalledTimes(1);
    expect(mocks.rejectStagedChange).toHaveBeenCalledWith("change-race");
  });

  it("rejects a command when abort arrives immediately after proposal resolution", async () => {
    const controller = new AbortController();
    let resolveCommand!: (value: {
      summary: { id: string; program: string; arguments: string[]; riskLevel: string };
    }) => void;
    mocks.proposeCommand.mockReturnValueOnce(
      new Promise<{
        summary: { id: string; program: string; arguments: string[]; riskLevel: string };
      }>((resolve) => {
        resolveCommand = resolve;
      }),
    );

    const pending = executeAgentTool(
      { projectId: "project-1", chatId: "chat-1", runId: "run-1" },
      "propose_command",
      { program: "pnpm", arguments: ["test"], cwd: "", reason: "Run tests" },
      controller.signal,
    );
    resolveCommand({
      summary: { id: "command-race", program: "pnpm", arguments: ["test"], riskLevel: "low" },
    });
    controller.abort();
    const result = await pending;

    expect(result.ok).toBe(false);
    expect(result.errorCode).toBe("cancelled");
    expect(result.pending).toBeUndefined();
    expect(mocks.rejectCommand).toHaveBeenCalledTimes(1);
    expect(mocks.rejectCommand).toHaveBeenCalledWith("command-race");
  });

  it("returns pending metadata for normal staged changes and commands without rejecting", async () => {
    const staged = await executeAgentTool(
      { projectId: "project-1", chatId: "chat-1", runId: "run-1" },
      "create_file",
      { path: "src/new.ts", content: "export {};" },
    );
    expect(staged.ok).toBe(true);
    expect(staged.pending).toEqual({ kind: "staged_change", id: "change-1" });
    expect(mocks.rejectStagedChange).not.toHaveBeenCalled();

    const command = await executeAgentTool(
      { projectId: "project-1", chatId: "chat-1", runId: "run-1" },
      "propose_command",
      { program: "pnpm", arguments: ["test"], cwd: "", reason: "Run tests" },
    );
    expect(command.ok).toBe(true);
    expect(command.pending).toEqual({ kind: "command", id: "command-1" });
    expect(mocks.rejectCommand).not.toHaveBeenCalled();
  });

  it("caps oversized tool output with the intended truncation marker", async () => {
    const content = "x".repeat(13_000);
    mocks.readFilePreview.mockResolvedValueOnce({
      relativePath: "long.txt",
      content,
      isBinary: false,
      isTruncated: false,
      size: content.length,
    });

    const result = await executeAgentTool({ projectId: "project-1" }, "read_file", {
      path: "long.txt",
    });

    expect(result.ok).toBe(true);
    expect(result.content).toContain("…(tool output truncated)");
  });

  it("checks cancellation after an awaited file operation", async () => {
    const controller = new AbortController();
    mocks.readFilePreview.mockImplementationOnce(async () => {
      controller.abort();
      return {
        relativePath: "README.md",
        content: "# Demo",
        isBinary: false,
        isTruncated: false,
        size: 6,
      };
    });

    const result = await executeAgentTool(
      { projectId: "project-1" },
      "read_file",
      { path: "README.md" },
      controller.signal,
    );

    expect(result.ok).toBe(false);
    expect(result.errorCode).toBe("cancelled");
  });

  it("rejects an in-flight staged change when cancellation occurs during staging", async () => {
    const controller = new AbortController();
    mocks.stageFileChange.mockImplementationOnce(async () => {
      controller.abort();
      return {
        summary: {
          id: "change-cancel",
          projectId: "project-1",
          chatId: null,
          agentRunId: null,
          relativePath: "src/new.ts",
          changeKind: "create",
          status: "pending",
          error: null,
          createdAt: 1,
          updatedAt: 1,
        },
        baseContent: null,
        proposedContent: "export {};",
      };
    });

    const result = await executeAgentTool(
      { projectId: "project-1", chatId: "chat-1", runId: "run-1" },
      "create_file",
      { path: "src/new.ts", content: "export {};" },
      controller.signal,
    );

    expect(result.ok).toBe(false);
    expect(result.errorCode).toBe("cancelled");
    expect(result.pending).toBeUndefined();
    expect(mocks.rejectStagedChange).toHaveBeenCalledTimes(1);
    expect(mocks.rejectStagedChange).toHaveBeenCalledWith("change-cancel");
  });

  it("stages create and edit tools for approval", async () => {
    const created = await executeAgentTool(
      { projectId: "project-1", chatId: "chat-1", runId: "run-1" },
      "create_file",
      { path: "src/new.ts", content: "export {};" },
    );

    expect(created.ok).toBe(true);
    expect(created.content).toContain("Awaiting explicit user approval");
    expect(mocks.stageFileChange).toHaveBeenCalledWith({
      projectId: "project-1",
      chatId: "chat-1",
      agentRunId: "run-1",
      relativePath: "src/new.ts",
      changeKind: "create",
      content: "export {};",
    });

    const sensitive = await executeAgentTool({ projectId: "project-1" }, "edit_file", {
      path: ".env",
      content: "SECRET=1",
    });
    expect(sensitive.ok).toBe(false);

    const deleted = await executeAgentTool(
      { projectId: "project-1", chatId: "chat-1", runId: "run-1" },
      "delete_file",
      { path: "src/old.ts" },
    );
    expect(deleted.ok).toBe(true);
    expect(mocks.stageFileChange).toHaveBeenCalledWith({
      projectId: "project-1",
      chatId: "chat-1",
      agentRunId: "run-1",
      relativePath: "src/old.ts",
      changeKind: "delete",
      content: "",
    });
  });

  it("stages a unified patch against the current file content", async () => {
    mocks.readFilePreview.mockResolvedValueOnce({
      relativePath: "src/main.ts",
      content: "export const value = 1;\n",
      isBinary: false,
      isTruncated: false,
      size: 24,
    });

    const result = await executeAgentTool(
      { projectId: "project-1", chatId: "chat-1", runId: "run-1" },
      "apply_patch",
      {
        path: "src/main.ts",
        patch:
          "--- a/src/main.ts\n+++ b/src/main.ts\n@@ -1 +1 @@\n-export const value = 1;\n+export const value = 2;\n",
      },
    );

    expect(result.ok).toBe(true);
    expect(result.content).toContain("Awaiting explicit user approval");
    expect(mocks.stageFileChange).toHaveBeenCalledWith({
      projectId: "project-1",
      chatId: "chat-1",
      agentRunId: "run-1",
      relativePath: "src/main.ts",
      changeKind: "modify",
      content: "export const value = 2;\n",
    });

    mocks.readFilePreview.mockResolvedValueOnce({
      relativePath: "src/main.ts",
      content: "export const value = 2;\n",
      isBinary: false,
      isTruncated: false,
      size: 24,
    });
    const invalid = await executeAgentTool({ projectId: "project-1" }, "apply_patch", {
      path: "src/main.ts",
      patch: "not a diff",
    });
    expect(invalid.ok).toBe(false);
    expect(invalid.error).toMatch(/did not apply|patch/i);
  });

  it("stages terminal commands for explicit approval", async () => {
    const result = await executeAgentTool(
      { projectId: "project-1", chatId: "chat-1", runId: "run-1" },
      "propose_command",
      { program: "pnpm", arguments: ["test"], cwd: "", reason: "Run tests" },
    );

    expect(result.ok).toBe(true);
    expect(result.content).toContain("Awaiting explicit user approval");
    expect(mocks.proposeCommand).toHaveBeenCalledWith({
      projectId: "project-1",
      chatId: "chat-1",
      agentRunId: "run-1",
      program: "pnpm",
      arguments: ["test"],
      cwdRelative: "",
      reason: "Run tests",
    });
  });
});
