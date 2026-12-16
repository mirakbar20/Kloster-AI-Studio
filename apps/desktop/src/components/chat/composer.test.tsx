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

  it("keeps home generation gated until a conversation is opened", () => {
    renderWithProviders(<Composer />);

    expect(screen.getByLabelText("Describe a task")).toBeEnabled();
    expect(screen.getByRole("button", { name: "Send message" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Attach a project file" })).toBeDisabled();
    expect(screen.getByText(/home composer activates/i)).toBeInTheDocument();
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
});
