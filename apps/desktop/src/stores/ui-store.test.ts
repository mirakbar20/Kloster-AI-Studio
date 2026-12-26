import { beforeEach, describe, expect, it } from "vitest";
import { resetUIStoreForTests, useUIStore } from "@/stores/ui-store";

describe("ui store", () => {
  beforeEach(() => {
    localStorage.clear();
    resetUIStoreForTests();
  });

  it("toggles layout panels", () => {
    expect(useUIStore.getState().sidebarCollapsed).toBe(false);

    useUIStore.getState().toggleSidebar();
    expect(useUIStore.getState().sidebarCollapsed).toBe(true);

    useUIStore.getState().toggleRightPanel();
    expect(useUIStore.getState().rightPanelOpen).toBe(true);
  });

  it("persists preferences without persisting the active view", () => {
    useUIStore.getState().setComposerMode("edit");

    const stored = JSON.parse(localStorage.getItem("kloster.ui.v1") ?? "{}") as {
      state?: Record<string, unknown>;
    };

    expect(stored.state?.composerMode).toBe("edit");
    expect(stored.state).not.toHaveProperty("view");
  });

  it("enables Autopilot for this session only", () => {
    useUIStore.getState().enableAutoPilot(null);
    expect(useUIStore.getState().autoPilot?.chatId).toBeNull();
    useUIStore.getState().bindAutoPilot("chat-1");
    expect(useUIStore.getState().autoPilot?.chatId).toBe("chat-1");
    useUIStore.getState().bindAutoPilot("chat-2");
    expect(useUIStore.getState().autoPilot?.chatId).toBe("chat-1");

    const stored = JSON.parse(localStorage.getItem("kloster.ui.v1") ?? "{}") as {
      state?: Record<string, unknown>;
    };
    expect(stored.state).not.toHaveProperty("autoPilot");
    expect(stored.state).not.toHaveProperty("autoPilotStop");

    useUIStore.getState().disableAutoPilot();
    expect(useUIStore.getState().autoPilot).toBeNull();
  });

  it("navigates and closes the mobile sidebar", () => {
    useUIStore.getState().setMobileSidebarOpen(true);
    useUIStore.getState().setView("projects");

    expect(useUIStore.getState().view).toBe("projects");
    expect(useUIStore.getState().mobileSidebarOpen).toBe(false);
  });

  it("opens settings on the requested tab and keeps the tab in memory", () => {
    useUIStore.getState().setMobileSidebarOpen(true);
    useUIStore.getState().openSettings("models");

    expect(useUIStore.getState().view).toBe("settings");
    expect(useUIStore.getState().settingsSection).toBe("models");
    expect(useUIStore.getState().mobileSidebarOpen).toBe(false);
    const stored = JSON.parse(localStorage.getItem("kloster.ui.v1") ?? "{}") as {
      state?: Record<string, unknown>;
    };
    expect(stored.state).not.toHaveProperty("settingsSection");

    useUIStore.getState().openSettings();
    expect(useUIStore.getState().settingsSection).toBe("general");

    useUIStore.getState().setView("projects");
    expect(useUIStore.getState().settingsSection).toBeNull();
  });

  it("clears the active chat when the active project changes", () => {
    useUIStore.getState().setActiveProjectId("project-1");
    useUIStore.getState().setActiveChatId("chat-1");

    useUIStore.getState().setActiveProjectId("project-1");
    expect(useUIStore.getState().activeChatId).toBe("chat-1");

    useUIStore.getState().setActiveProjectId("project-2");
    expect(useUIStore.getState().activeProjectId).toBe("project-2");
    expect(useUIStore.getState().activeChatId).toBeNull();
  });

  it("persists the active project and chat selection", () => {
    useUIStore.getState().setActiveProjectId("project-1");
    useUIStore.getState().setActiveChatId("chat-1");

    const stored = JSON.parse(localStorage.getItem("kloster.ui.v1") ?? "{}") as {
      state?: Record<string, unknown>;
    };

    expect(stored.state?.activeProjectId).toBe("project-1");
    expect(stored.state?.activeChatId).toBe("chat-1");
  });

  it("persists the selected model", () => {
    useUIStore.getState().setSelectedModel({
      provider: "openai",
      model: "gpt-test",
      displayName: "GPT Test",
    });

    expect(useUIStore.getState().selectedModel?.model).toBe("gpt-test");

    const stored = JSON.parse(localStorage.getItem("kloster.ui.v1") ?? "{}") as {
      state?: Record<string, unknown>;
    };

    expect(stored.state?.selectedModel).toEqual({
      provider: "openai",
      model: "gpt-test",
      displayName: "GPT Test",
    });
  });

  it("starts a new task in Chat and preserves the project and composer mode", () => {
    useUIStore.getState().setActiveProjectId("project-1");
    useUIStore.getState().setActiveChatId("chat-1");
    useUIStore.getState().setComposerMode("edit");
    useUIStore.getState().setView("projects");
    useUIStore.getState().setMobileSidebarOpen(true);

    useUIStore.getState().startNewTask();

    const state = useUIStore.getState();
    expect(state.view).toBe("chat");
    expect(state.activeChatId).toBeNull();
    expect(state.mobileSidebarOpen).toBe(false);
    expect(state.activeProjectId).toBe("project-1");
    expect(state.composerMode).toBe("edit");

    const stored = JSON.parse(localStorage.getItem("kloster.ui.v1") ?? "{}") as {
      state?: Record<string, unknown>;
    };
    expect(stored.state?.composerMode).toBe("edit");
  });
});
