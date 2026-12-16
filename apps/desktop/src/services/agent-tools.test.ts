import { beforeEach, describe, expect, it, vi } from "vitest";
import { executeAgentTool, AGENT_TOOLS } from "@/services/agent-tools";

const mocks = vi.hoisted(() => ({
  listDirectory: vi.fn(),
  readFilePreview: vi.fn(),
  searchProjectFiles: vi.fn(),
  getProjectInfo: vi.fn(),
  stageFileChange: vi.fn(),
  proposeCommand: vi.fn(),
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
}));

vi.mock("@/services/commands", () => ({
  proposeCommand: mocks.proposeCommand,
}));

describe("agent tools", () => {
  beforeEach(() => {
    mocks.listDirectory.mockReset();
    mocks.readFilePreview.mockReset();
    mocks.searchProjectFiles.mockReset();
    mocks.getProjectInfo.mockReset();
    mocks.stageFileChange.mockReset();
    mocks.proposeCommand.mockReset();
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

  it("exposes only read-only tools", () => {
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
