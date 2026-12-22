import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { DiffPreview, DiffViewer } from "@/components/changes/diff-viewer";
import type { StagedChangeDetail } from "@/types/staged-change";

const detail: StagedChangeDetail = {
  summary: {
    id: "change-1",
    projectId: "project-1",
    chatId: null,
    agentRunId: null,
    relativePath: "src/main.ts",
    changeKind: "modify",
    status: "pending",
    error: null,
    createdAt: 1,
    updatedAt: 1,
  },
  baseContent: "const a = 1;\nconst b = 2;\n",
  proposedContent: "const a = 1;\nconst b = 3;\n",
};

describe("DiffViewer", () => {
  it("renders added and removed lines and calls review actions", async () => {
    const user = userEvent.setup();
    const onAccept = vi.fn();
    const onReject = vi.fn();

    const { container } = render(
      <DiffViewer
        detail={detail}
        busy={false}
        error={null}
        onAccept={onAccept}
        onReject={onReject}
      />,
    );

    expect(screen.getByText("src/main.ts")).toBeInTheDocument();
    expect(container.textContent).toContain("const b = 2;");
    expect(container.textContent).toContain("const b = 3;");
    expect(container.textContent).toContain("+1");
    expect(container.textContent).toContain("−1");

    await user.click(screen.getByRole("button", { name: "Accept changes" }));
    await user.click(screen.getByRole("button", { name: "Reject" }));

    expect(onAccept).toHaveBeenCalledTimes(1);
    expect(onReject).toHaveBeenCalledTimes(1);
  });

  it("renders a deletion as a destructive review action", () => {
    render(
      <DiffViewer
        detail={{
          ...detail,
          summary: { ...detail.summary, changeKind: "delete" },
          proposedContent: "",
        }}
        busy={false}
        error={null}
        onAccept={() => {}}
        onReject={() => {}}
      />,
    );

    expect(screen.getAllByText("Delete file").length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Delete file" })).toBeInTheDocument();
    expect(screen.getByText("Delete")).toBeInTheDocument();
  });

  it("shows staged errors", () => {
    render(
      <DiffViewer
        detail={{ ...detail, summary: { ...detail.summary, error: "Conflict" } }}
        busy={false}
        error="File changed"
        onAccept={() => {}}
        onReject={() => {}}
      />,
    );

    expect(screen.getByText("Conflict")).toBeInTheDocument();
    expect(screen.getByText("File changed")).toBeInTheDocument();
  });
});

describe("DiffPreview", () => {
  it("renders a reusable modify preview without review actions", () => {
    const { container } = render(
      <DiffPreview
        relativePath="src/main.ts"
        changeKind="modify"
        baseContent={"const a = 1;\nconst b = 2;\n"}
        proposedContent={"const a = 1;\nconst b = 3;\n"}
      />,
    );

    const preview = screen.getByRole("group", { name: "Diff preview: src/main.ts" });
    expect(preview).toBeInTheDocument();
    expect(preview).toHaveTextContent("Modified file");
    expect(screen.getByText("Modify")).toBeInTheDocument();
    expect(container.textContent).toContain("+1");
    expect(container.textContent).toContain("−1");
    expect(container.textContent).toContain("const b = 2;");
    expect(container.textContent).toContain("const b = 3;");
    expect(screen.queryByRole("button", { name: "Accept changes" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Reject" })).not.toBeInTheDocument();
  });

  it("renders creation lines as additions from empty base", () => {
    const { container } = render(
      <DiffPreview
        relativePath="src/new.ts"
        changeKind="create"
        baseContent={null}
        proposedContent={"export const value = 1;\n"}
      />,
    );

    expect(screen.getByRole("group", { name: "Diff preview: src/new.ts" })).toHaveTextContent(
      "New file",
    );
    expect(screen.getByText("Create")).toBeInTheDocument();
    expect(container.textContent).toContain("+1");
    expect(container.textContent).toContain("−0");
    expect(container.textContent).toContain("export const value = 1;");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("renders deletion lines as removals when proposed content is missing", () => {
    const { container } = render(
      <DiffPreview
        relativePath="src/old.ts"
        changeKind="delete"
        baseContent={"export const value = 1;\n"}
        proposedContent={null}
      />,
    );

    expect(screen.getByRole("group", { name: "Diff preview: src/old.ts" })).toHaveTextContent(
      "Delete file",
    );
    expect(screen.getByText("Delete")).toBeInTheDocument();
    expect(container.textContent).toContain("−1");
    expect(container.textContent).toContain("export const value = 1;");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("numbers removed lines by the old file and other lines by the new file", () => {
    const { container } = render(
      <DiffPreview
        relativePath="src/main.ts"
        changeKind="modify"
        baseContent={"one\ntwo\nthree\n"}
        proposedContent={"one\n2a\n2b\nthree\n"}
      />,
    );

    const numbers = [...container.querySelectorAll("[data-line]")].map((node) => [
      node.getAttribute("data-line"),
      node.nextElementSibling?.nextElementSibling?.textContent,
    ]);
    expect(numbers).toEqual([
      ["1", "one"],
      ["2", "two"],
      ["2", "2a"],
      ["3", "2b"],
      ["4", "three"],
    ]);
  });

  it("folds unchanged stretches with their size in view and opens them in place", async () => {
    const user = userEvent.setup();
    const lines = Array.from({ length: 40 }, (_, index) => `line ${index + 1}`);
    const changed = lines.map((line, index) => (index === 4 || index === 34 ? `${line}!` : line));

    render(
      <DiffPreview
        relativePath="src/main.ts"
        changeKind="modify"
        baseContent={lines.join("\n")}
        proposedContent={changed.join("\n")}
      />,
    );

    expect(screen.getByText("line 5!")).toBeInTheDocument();
    expect(screen.getByText("line 35!")).toBeInTheDocument();
    expect(screen.getByText("line 8")).toBeInTheDocument();
    expect(screen.queryByText("line 9")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Show 23 unchanged lines" }));

    expect(screen.getByText("line 9")).toBeInTheDocument();
    expect(screen.getByText("line 31")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /unchanged lines/ })).not.toBeInTheDocument();
  });

  it("never folds a changed line", () => {
    const proposed = Array.from({ length: 200 }, (_, index) => `added ${index + 1}`).join("\n");

    render(
      <DiffPreview
        relativePath="src/new.ts"
        changeKind="create"
        baseContent={null}
        proposedContent={proposed}
      />,
    );

    expect(screen.getAllByText(/^added \d+$/)).toHaveLength(200);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("says so when the texts are the same", () => {
    render(
      <DiffPreview
        relativePath="src/main.ts"
        changeKind="modify"
        baseContent={"same\n"}
        proposedContent={"same\n"}
      />,
    );

    expect(screen.getByText("No textual difference.")).toBeInTheDocument();
  });

  it("truncates long diffs after 1,500 lines", () => {
    const proposed = Array.from({ length: 1_505 }, (_, index) => `line ${index + 1}`).join("\n");

    render(
      <DiffPreview
        relativePath="src/large.ts"
        changeKind="create"
        baseContent={null}
        proposedContent={proposed}
      />,
    );

    expect(screen.getByText("Diff display truncated after 1,500 lines.")).toBeInTheDocument();
    expect(screen.getByText("line 1500")).toBeInTheDocument();
    expect(screen.queryByText("line 1501")).not.toBeInTheDocument();
  });
});
