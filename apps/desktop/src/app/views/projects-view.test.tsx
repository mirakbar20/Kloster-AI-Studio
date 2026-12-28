import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ProjectsView } from "@/app/views/projects-view";
import { WorkPlacesContext } from "@/hooks/use-running-work";
import type { DirectoryListing, FilePreview, Project } from "@/types/project";
import { resetUIStoreForTests } from "@/stores/ui-store";
import { renderWithProviders } from "@/test/utils";

const mocks = vi.hoisted(() => ({
  runtime: { desktop: true },
  listProjects: vi.fn(),
  addProject: vi.fn(),
  renameProject: vi.fn(),
  removeProject: vi.fn(),
  markProjectOpened: vi.fn(),
  listDirectory: vi.fn(),
  readFilePreview: vi.fn(),
}));

vi.mock("@/services/tauri", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/tauri")>();

  return {
    ...actual,
    isDesktopRuntime: () => mocks.runtime.desktop,
  };
});

vi.mock("@/services/projects", () => ({
  listProjects: mocks.listProjects,
  addProject: mocks.addProject,
  renameProject: mocks.renameProject,
  removeProject: mocks.removeProject,
  markProjectOpened: mocks.markProjectOpened,
}));

vi.mock("@/services/files", () => ({
  listDirectory: mocks.listDirectory,
  readFilePreview: mocks.readFilePreview,
}));

const project: Project = {
  id: "project-1",
  name: "Demo",
  rootPath: "D:\\work\\demo",
  createdAt: 1,
  updatedAt: 2,
  lastOpenedAt: null,
};

const README_PREVIEW: FilePreview = {
  relativePath: "README.md",
  content: "hello world",
  isBinary: false,
  isTruncated: false,
  size: 11,
};

describe("ProjectsView", () => {
  beforeEach(() => {
    localStorage.clear();
    resetUIStoreForTests();
    mocks.runtime.desktop = true;
    mocks.listProjects.mockReset();
    mocks.addProject.mockReset();
    mocks.renameProject.mockReset();
    mocks.removeProject.mockReset();
    mocks.markProjectOpened.mockReset();
    mocks.listDirectory.mockReset();
    mocks.readFilePreview.mockReset();

    mocks.listProjects.mockResolvedValue([project]);
    mocks.markProjectOpened.mockResolvedValue(project);
    mocks.listDirectory.mockImplementation(
      async (_projectId: string, relativePath: string): Promise<DirectoryListing> =>
        relativePath === ""
          ? {
              relativePath: "",
              entries: [
                {
                  name: "src",
                  relativePath: "src",
                  kind: "directory",
                  size: null,
                  isSymlink: false,
                },
                {
                  name: "README.md",
                  relativePath: "README.md",
                  kind: "file",
                  size: 11,
                  isSymlink: false,
                },
              ],
              truncated: false,
            }
          : {
              relativePath,
              entries: [
                {
                  name: "main.ts",
                  relativePath: "src/main.ts",
                  kind: "file",
                  size: 10,
                  isSymlink: false,
                },
              ],
              truncated: false,
            },
    );
    mocks.readFilePreview.mockResolvedValue(README_PREVIEW);
  });

  it("lists registered projects and previews files read-only", async () => {
    const user = userEvent.setup();
    renderWithProviders(<ProjectsView />);

    expect(
      await screen.findByRole("button", { name: /^Demo/ }, { timeout: 3_000 }),
    ).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "README.md" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "README.md" }));

    expect(await screen.findByText("hello world")).toBeInTheDocument();
    expect(mocks.readFilePreview).toHaveBeenCalledWith("project-1", "README.md");
    expect(screen.getByText("view only")).toBeInTheDocument();
  });

  it("registers a project chosen in the folder picker", async () => {
    const user = userEvent.setup();
    const created: Project = {
      ...project,
      id: "project-2",
      name: "New project",
      rootPath: "D:/work/new",
      createdAt: 3,
      updatedAt: 3,
    };

    mocks.addProject.mockResolvedValue(created);
    mocks.listProjects.mockResolvedValueOnce([project]).mockResolvedValue([project, created]);

    renderWithProviders(<ProjectsView />);

    await user.click(await screen.findByRole("button", { name: "Open a folder" }));

    await waitFor(() => {
      expect(mocks.addProject).toHaveBeenCalledTimes(1);
    });
    expect(
      await screen.findByRole("button", { name: /^New project/ }, { timeout: 3_000 }),
    ).toBeInTheDocument();
  });

  it("does not remove a project while a task works in it", async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <WorkPlacesContext value={[{ chatId: "chat-1", projectId: project.id }]}>
        <ProjectsView />
      </WorkPlacesContext>,
    );

    await user.click(await screen.findByRole("button", { name: "Remove project Demo" }));
    await user.click(screen.getByRole("button", { name: "Remove project" }));

    expect(await screen.findByText(/Stop the task first/)).toBeVisible();
    expect(mocks.removeProject).not.toHaveBeenCalled();
  });

  it("does nothing when the folder picker is cancelled", async () => {
    const user = userEvent.setup();
    mocks.addProject.mockResolvedValue(null);

    renderWithProviders(<ProjectsView />);

    await user.click(await screen.findByRole("button", { name: "Open a folder" }));

    await waitFor(() => {
      expect(mocks.addProject).toHaveBeenCalledTimes(1);
    });
    expect(mocks.listProjects).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("requires the desktop runtime for folder grants", async () => {
    mocks.runtime.desktop = false;
    renderWithProviders(<ProjectsView />);

    expect(await screen.findByText("Projects open in the desktop app")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Open a folder" })).toBeDisabled();
  });

  it("renders the empty project state for a fresh workspace", async () => {
    mocks.listProjects.mockResolvedValue([]);
    renderWithProviders(<ProjectsView />);

    expect(await screen.findByText("No projects yet")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Open a folder" })).toBeEnabled();
    expect(screen.queryByRole("list", { name: "Your projects" })).not.toBeInTheDocument();
  });

  it("renders a retryable registry error", async () => {
    mocks.listProjects.mockRejectedValue(new Error("Project registry unavailable"));
    renderWithProviders(<ProjectsView />);

    expect(await screen.findByRole("alert")).toHaveTextContent("Project registry unavailable");
    await userEvent.setup().click(screen.getByRole("button", { name: "Try again" }));

    await waitFor(() => {
      expect(mocks.listProjects).toHaveBeenCalledTimes(2);
    });
  });
});
