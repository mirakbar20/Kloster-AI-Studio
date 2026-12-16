import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { DiffViewer } from "@/components/changes/diff-viewer";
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
