import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildProjectContext } from "@/services/agent-context";
import type { Project } from "@/types/project";

const mocks = vi.hoisted(() => ({
  getProjectInfo: vi.fn(),
  listDirectory: vi.fn(),
}));

vi.mock("@/services/agent", () => ({ getProjectInfo: mocks.getProjectInfo }));
vi.mock("@/services/files", () => ({ listDirectory: mocks.listDirectory }));

const project: Project = {
  id: "project-1",
  name: "Demo",
  rootPath: "D:/demo",
  createdAt: 1,
  updatedAt: 1,
  lastOpenedAt: null,
};

describe("agent context", () => {
  beforeEach(() => {
    mocks.getProjectInfo.mockReset();
    mocks.listDirectory.mockReset();
    mocks.getProjectInfo.mockResolvedValue({
      name: "Demo",
      rootPath: "D:/demo",
      topLevelEntries: [],
      hasReadme: true,
      hasGit: true,
      hasPackageJson: true,
      hasCargoToml: false,
      hasPyproject: false,
    });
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
        {
          name: ".env",
          relativePath: ".env",
          kind: "file",
          size: 10,
          isSymlink: false,
        },
      ],
    });
  });

  it("summarizes project context without reading file contents", async () => {
    const context = await buildProjectContext(project);

    expect(context).toContain("Project: Demo");
    expect(context).toContain("src/");
    expect(context).toContain("README");
    expect(context).toContain("package.json");
    expect(context).not.toContain(".env");
    expect(context).not.toContain("# Demo file contents");
    expect(context.length).toBeLessThanOrEqual(12_100);
  });
});
