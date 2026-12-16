import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ProjectFileTree } from "@/components/projects/project-file-tree";
import type { DirectoryListing } from "@/types/project";

const mocks = vi.hoisted(() => ({
  listing: {
    data: {
      relativePath: "",
      truncated: false,
      entries: [
        { name: ".env", relativePath: ".env", kind: "file", size: 12, isSymlink: false },
        {
          name: ".ENV.LOCAL",
          relativePath: ".ENV.LOCAL",
          kind: "file",
          size: 12,
          isSymlink: false,
        },
        { name: "id_rsa", relativePath: "id_rsa", kind: "file", size: 12, isSymlink: false },
        {
          name: ".env.example",
          relativePath: ".env.example",
          kind: "file",
          size: 12,
          isSymlink: false,
        },
        { name: "src", relativePath: "src", kind: "directory", size: null, isSymlink: false },
      ],
    } as DirectoryListing,
    isPending: false,
    isError: false,
    error: null,
  },
}));

vi.mock("@/hooks/use-project-files", () => ({
  useDirectoryListing: () => mocks.listing,
}));

describe("ProjectFileTree", () => {
  it("hides sensitive entries while keeping ordinary and example files visible", () => {
    render(<ProjectFileTree projectId="project-1" selectedPath={null} onSelectFile={() => {}} />);

    expect(screen.getByText(".env.example")).toBeInTheDocument();
    expect(screen.getByText("src")).toBeInTheDocument();
    expect(screen.queryByText(".env")).not.toBeInTheDocument();
    expect(screen.queryByText(".ENV.LOCAL")).not.toBeInTheDocument();
    expect(screen.queryByText("id_rsa")).not.toBeInTheDocument();
  });
});
