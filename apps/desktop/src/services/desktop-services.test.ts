import { beforeEach, describe, expect, it, vi } from "vitest";
import { createChat, deleteChat, listChats, renameChat } from "@/services/chats";
import {
  listDirectory,
  pickProjectFile,
  readFilePreview,
  readProjectAttachment,
} from "@/services/files";
import { appendMessage, deleteMessage, listMessages, searchMessages } from "@/services/messages";
import {
  addProject,
  listProjects,
  markProjectOpened,
  removeProject,
  renameProject,
} from "@/services/projects";
import { setSystemDialogLanguage } from "@/services/system-dialogs";
import { DesktopOnlyError } from "@/services/tauri";

const mocks = vi.hoisted(() => ({
  invoke: vi.fn(),
  open: vi.fn(),
}));

vi.mock("@tauri-apps/api/core", () => ({ invoke: mocks.invoke }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: mocks.open }));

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

describe("desktop services", () => {
  beforeEach(() => {
    setDesktopRuntime(true);
    mocks.invoke.mockReset();
    mocks.invoke.mockResolvedValue(undefined);
    mocks.open.mockReset();
  });

  it("rejects commands outside the desktop runtime", async () => {
    setDesktopRuntime(false);

    await expect(listProjects()).rejects.toBeInstanceOf(DesktopOnlyError);
    await expect(addProject()).rejects.toBeInstanceOf(DesktopOnlyError);
    expect(mocks.invoke).not.toHaveBeenCalled();
    expect(mocks.open).not.toHaveBeenCalled();
  });

  it("invokes project commands with typed payloads", async () => {
    await listProjects();
    expect(mocks.invoke).toHaveBeenLastCalledWith("list_projects", undefined);

    await addProject();
    expect(mocks.invoke).toHaveBeenLastCalledWith("add_project", undefined);

    await renameProject("project-1", "Renamed");
    expect(mocks.invoke).toHaveBeenLastCalledWith("rename_project", {
      id: "project-1",
      name: "Renamed",
    });

    await removeProject("project-1");
    expect(mocks.invoke).toHaveBeenLastCalledWith("remove_project", { id: "project-1" });

    await markProjectOpened("project-1");
    expect(mocks.invoke).toHaveBeenLastCalledWith("mark_project_opened", { id: "project-1" });
  });

  it("invokes file commands with project-scoped paths", async () => {
    await listDirectory("project-1", "src");
    expect(mocks.invoke).toHaveBeenLastCalledWith("list_directory", {
      projectId: "project-1",
      relativePath: "src",
    });

    await readFilePreview("project-1", "src/main.ts");
    expect(mocks.invoke).toHaveBeenLastCalledWith("read_file_preview", {
      projectId: "project-1",
      relativePath: "src/main.ts",
    });

    await readProjectAttachment("project-1", "D:/work/demo/src/main.ts");
    expect(mocks.invoke).toHaveBeenLastCalledWith("read_project_attachment", {
      projectId: "project-1",
      path: "D:/work/demo/src/main.ts",
      maxBytes: 32 * 1024,
    });

    mocks.open.mockResolvedValueOnce("D:/work/demo/src/main.ts");
    await expect(pickProjectFile("Add a project file", "D:/work/demo")).resolves.toBe(
      "D:/work/demo/src/main.ts",
    );
    expect(mocks.open).toHaveBeenLastCalledWith({
      directory: false,
      multiple: false,
      title: "Add a project file",
      defaultPath: "D:/work/demo",
    });
  });

  it("invokes chat shell commands", async () => {
    await listChats("project-1");
    expect(mocks.invoke).toHaveBeenLastCalledWith("list_chats", { projectId: "project-1" });

    await createChat("project-1", "Fix login");
    expect(mocks.invoke).toHaveBeenLastCalledWith("create_chat", {
      projectId: "project-1",
      title: "Fix login",
    });

    await deleteChat("chat-1");
    expect(mocks.invoke).toHaveBeenLastCalledWith("delete_chat", { id: "chat-1" });

    await renameChat("chat-1", "Renamed");
    expect(mocks.invoke).toHaveBeenLastCalledWith("rename_chat", {
      id: "chat-1",
      title: "Renamed",
    });
  });

  it("invokes message commands with persisted attachments", async () => {
    const attachments = [
      {
        name: "main.ts",
        relativePath: "src/main.ts",
        content: "export {};",
        size: 10,
        truncated: false,
      },
    ];

    await listMessages("chat-1");
    expect(mocks.invoke).toHaveBeenLastCalledWith("list_messages", { chatId: "chat-1" });

    await appendMessage({
      chatId: "chat-1",
      role: "user",
      content: "Explain this file",
      status: "complete",
      attachments,
    });
    expect(mocks.invoke).toHaveBeenLastCalledWith("append_message", {
      chatId: "chat-1",
      role: "user",
      content: "Explain this file",
      provider: null,
      modelId: null,
      status: "complete",
      error: null,
      errorCode: null,
      attachments,
    });

    await deleteMessage("message-1");
    expect(mocks.invoke).toHaveBeenLastCalledWith("delete_message", { id: "message-1" });

    await searchMessages("project-1", "login");
    expect(mocks.invoke).toHaveBeenLastCalledWith("search_messages", {
      projectId: "project-1",
      query: "login",
    });
  });

  it("tells the host the language of its dialogs and goes on when that fails", async () => {
    await setSystemDialogLanguage("uz");
    expect(mocks.invoke).toHaveBeenLastCalledWith("set_interface_language", { language: "uz" });

    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    mocks.invoke.mockRejectedValueOnce(new Error("unknown command"));
    await expect(setSystemDialogLanguage("ru")).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });
});
