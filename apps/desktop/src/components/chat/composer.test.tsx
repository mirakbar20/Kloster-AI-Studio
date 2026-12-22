import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Composer } from "@/components/chat/composer";
import { resetUIStoreForTests, useUIStore } from "@/stores/ui-store";
import { renderWithProviders } from "@/test/utils";

const fileMocks = vi.hoisted(() => ({
  pickProjectFile: vi.fn(),
  readProjectAttachment: vi.fn(),
}));

vi.mock("@/services/files", () => ({
  pickProjectFile: fileMocks.pickProjectFile,
  readProjectAttachment: fileMocks.readProjectAttachment,
}));

describe("Composer", () => {
  beforeEach(() => {
    localStorage.clear();
    resetUIStoreForTests();
    fileMocks.pickProjectFile.mockReset();
    fileMocks.readProjectAttachment.mockReset();
  });

  it("switches the working mode through the store", async () => {
    const user = userEvent.setup();
    renderWithProviders(<Composer />);

    await user.click(screen.getByRole("button", { name: "Ask" }));

    expect(useUIStore.getState().composerMode).toBe("ask");
  });

  it("keeps sending off in the browser preview and says why", () => {
    renderWithProviders(<Composer />);

    expect(screen.getByLabelText("Describe a task")).toBeEnabled();
    expect(screen.getByRole("button", { name: "Send message" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Attach a project file" })).toBeDisabled();
    expect(screen.getByText(/sending works in the desktop app/i)).toBeInTheDocument();
  });

  it("sends a starting draft once, as soon as sending is possible", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const initialDraft = { content: "Fix the login form", attachments: [] };
    useUIStore.getState().setSelectedModel({
      provider: "openai",
      model: "model-1",
      displayName: "Model One",
    });

    const { rerender } = renderWithProviders(
      <Composer projectId="project-1" onSubmit={onSubmit} initialDraft={initialDraft} disabled />,
    );
    expect(screen.getByLabelText("Describe a task")).toHaveValue("Fix the login form");
    expect(onSubmit).not.toHaveBeenCalled();

    rerender(<Composer projectId="project-1" onSubmit={onSubmit} initialDraft={initialDraft} />);
    await waitFor(() => {
      expect(screen.getByLabelText("Describe a task")).toHaveValue("");
    });
    rerender(<Composer projectId="project-1" onSubmit={onSubmit} initialDraft={initialDraft} />);

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith(initialDraft);
  });

  it("does not send a starting draft on its own after the user has edited it", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const initialDraft = { content: "Fix the login form", attachments: [] };
    useUIStore.getState().setSelectedModel({
      provider: "openai",
      model: "model-1",
      displayName: "Model One",
    });

    const { rerender } = renderWithProviders(
      <Composer projectId="project-1" onSubmit={onSubmit} initialDraft={initialDraft} disabled />,
    );
    await user.type(screen.getByLabelText("Describe a task"), " today");
    rerender(<Composer projectId="project-1" onSubmit={onSubmit} initialDraft={initialDraft} />);

    expect(screen.getByRole("button", { name: "Send message" })).toBeEnabled();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("submits text in Ask mode when a project and model are selected", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue(undefined);

    useUIStore.getState().setComposerMode("ask");
    useUIStore.getState().setSelectedModel({
      provider: "openai",
      model: "model-1",
      displayName: "Model One",
    });

    renderWithProviders(<Composer projectId="project-1" onSubmit={onSubmit} />);

    await user.type(screen.getByLabelText("Describe a task"), "Explain the project");
    await user.click(screen.getByRole("button", { name: "Send message" }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith({
        content: "Explain the project",
        attachments: [],
      });
    });
    expect(screen.getByLabelText("Describe a task")).toHaveValue("");
  });

  it("rejects sensitive file picks before reading or submitting", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue(undefined);

    fileMocks.pickProjectFile.mockResolvedValue("D:/work/demo/keys/id_rsa");

    renderWithProviders(
      <Composer projectId="project-1" projectRootPath="D:/work/demo" onSubmit={onSubmit} />,
    );

    await user.click(screen.getByRole("button", { name: "Attach a project file" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/sensitive files/i);
    expect(fileMocks.readProjectAttachment).not.toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("defaults the stop control label and allows a workload-specific stop label", async () => {
    const user = userEvent.setup();
    const onStop = vi.fn();
    const { rerender } = renderWithProviders(
      <Composer isGenerating onStop={onStop} />,
    );

    const stopButton = screen.getByRole("button", { name: "Stop generation" });
    expect(stopButton).toHaveAttribute("title", "Stop generation");
    await user.click(stopButton);
    expect(onStop).toHaveBeenCalledTimes(1);

    rerender(<Composer isGenerating stopLabel="Cancel run" onStop={onStop} />);

    const cancelButton = screen.getByRole("button", { name: "Cancel run" });
    expect(cancelButton).toHaveAttribute("title", "Cancel run");
    expect(
      screen.queryByRole("button", { name: "Stop generation" }),
    ).not.toBeInTheDocument();
    await user.click(cancelButton);
    expect(onStop).toHaveBeenCalledTimes(2);
  });

  it("attaches a validated project file to the submission", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue(undefined);

    fileMocks.pickProjectFile.mockResolvedValue("D:/work/demo/src/main.ts");
    fileMocks.readProjectAttachment.mockResolvedValue({
      relativePath: "src/main.ts",
      content: "export {};",
      isBinary: false,
      isTruncated: false,
      size: 10,
    });
    useUIStore.getState().setComposerMode("ask");
    useUIStore.getState().setSelectedModel({
      provider: "openai",
      model: "model-1",
      displayName: "Model One",
    });

    renderWithProviders(
      <Composer projectId="project-1" projectRootPath="D:/work/demo" onSubmit={onSubmit} />,
    );

    await user.click(screen.getByRole("button", { name: "Attach a project file" }));
    expect(await screen.findByText("src/main.ts")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Describe a task"), "Explain this file");
    await user.click(screen.getByRole("button", { name: "Send message" }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith({
        content: "Explain this file",
        attachments: [
          {
            name: "main.ts",
            relativePath: "src/main.ts",
            content: "export {};",
            size: 10,
            truncated: false,
          },
        ],
      });
    });
    expect(fileMocks.readProjectAttachment).toHaveBeenCalledWith(
      "project-1",
      "D:/work/demo/src/main.ts",
    );
  });

  it("renders the persisted composer mode and keeps it across rerenders", async () => {
    const user = userEvent.setup();
    useUIStore.getState().setComposerMode("edit");

    const { rerender } = renderWithProviders(<Composer />);
    expect(screen.getByRole("button", { name: "Edit" })).toHaveAttribute("aria-pressed", "true");

    await user.click(screen.getByRole("button", { name: "Agent" }));
    expect(useUIStore.getState().composerMode).toBe("agent");

    rerender(<Composer />);
    expect(screen.getByRole("button", { name: "Agent" })).toHaveAttribute("aria-pressed", "true");
  });

  it("blocks submitting while disabled but still allows stopping a generating run", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    const onStop = vi.fn();

    useUIStore.getState().setComposerMode("ask");
    useUIStore.getState().setSelectedModel({
      provider: "openai",
      model: "model-1",
      displayName: "Model One",
    });

    const { rerender } = renderWithProviders(
      <Composer projectId="project-1" onSubmit={onSubmit} disabled />,
    );

    await user.type(screen.getByLabelText("Describe a task"), "Draft");
    expect(screen.getByRole("button", { name: "Send message" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Attach a project file" })).toBeDisabled();

    await user.keyboard("{Enter}");
    expect(onSubmit).not.toHaveBeenCalled();

    rerender(
      <Composer
        projectId="project-1"
        onSubmit={onSubmit}
        disabled
        isGenerating
        stopLabel="Cancel run"
        onStop={onStop}
      />,
    );

    const cancelButton = screen.getByRole("button", { name: "Cancel run" });
    expect(cancelButton).toBeEnabled();
    await user.click(cancelButton);
    expect(onStop).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
